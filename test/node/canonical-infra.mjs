import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTarget, NAME, HOST, endpointCategory } from '../../scripts/canonical-test-infra.mjs';
const zone = {id:'a'.repeat(32),name:'nyphon.de',status:'active'};
test('canonical test preflight rejects DNS, Worker domain and zone collisions', () => {
  assert.equal(validateTarget({zone,domains:[],records:[],workers:[]}), zone.id);
  assert.throws(() => validateTarget({zone,domains:[{hostname:HOST,service:'other',zone_id:zone.id}],records:[],workers:[]}));
  assert.throws(() => validateTarget({zone,domains:[],records:[{name:HOST,type:'CNAME'}],workers:[]}));
  assert.throws(() => validateTarget({zone:{...zone,status:'pending'},domains:[],records:[],workers:[]}));
  assert.doesNotThrow(() => validateTarget({zone,domains:[{hostname:HOST,service:NAME,zone_id:zone.id}],records:[],workers:[{id:NAME}]}));
});


test('canonical test preflight reports a missing KV permission without credential material', async () => {
  const { run } = await import('../../scripts/canonical-test-infra.mjs');
  const env = { CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32), CLOUDFLARE_API_TOKEN:'do-not-print', GITHUB_ENV:'/tmp/unused', AGENT_TALK_GITHUB_ENVIRONMENT:'test' };
  assert.equal(endpointCategory('/accounts/x/storage/kv/namespaces'), 'Workers KV Storage');
  assert.equal(endpointCategory('/accounts/x/workers/workers'), 'Workers Scripts');
  const zone = { id:'b'.repeat(32), name:'nyphon.de', status:'active', account:{id:env.CLOUDFLARE_ACCOUNT_ID} };
  const ok = result => Response.json({success:true,result,result_info:{total_pages:1}});
  const denied = async input => {
    const path = new URL(input).pathname;
    if (path === '/client/v4/zones') return ok([zone]);
    if (path.endsWith('/workers/domains') || path.endsWith('/dns_records') || path.endsWith('/workers/scripts')) return ok([]);
    return Response.json({success:false,errors:[{code:10000,message:'hidden'}]}, {status:401});
  };
  await assert.rejects(run('prepare', env, denied), error => /Workers KV Storage/.test(error.message) && /GitHub environment test/.test(error.message) && /10000/.test(error.message) && !error.message.includes(env.CLOUDFLARE_API_TOKEN));
});

test('test resource preparation refuses unmarked namespaces and reserves a fresh Worker only after checks', async () => {
  const { run, KV_TITLE } = await import('../../scripts/canonical-test-infra.mjs');
  const { mkdtemp, readFile, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const directory = await mkdtemp(join(tmpdir(), 'agent-talk-infra-'));
  const env = { CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32), CLOUDFLARE_API_TOKEN:'synthetic', GITHUB_ENV:join(directory,'env') };
  const zone = { id:'b'.repeat(32), name:'nyphon.de', status:'active', account:{id:env.CLOUDFLARE_ACCOUNT_ID} };
  const calls=[];
  let existingNamespace=false, marked=false;
  const workers=[];
  const envelope = result => Response.json({success:true,result,result_info:{total_pages:1}});
  const fake=async (input, options={}) => {
    const u=new URL(input), method=options.method ?? 'GET'; calls.push([method,u.pathname]);
    if (u.pathname === '/client/v4/zones') return envelope([zone]);
    if (u.pathname.endsWith('/workers/domains')) return envelope([]);
    if (u.pathname.endsWith('/dns_records')) return envelope([]);
    if (u.pathname.endsWith('/workers/scripts')) return envelope(workers);
    if (u.pathname.endsWith('/storage/kv/namespaces') && method === 'GET') return envelope(existingNamespace ? [{id:'c'.repeat(32),title:KV_TITLE}] : []);
    if (u.pathname.endsWith('/storage/kv/namespaces') && method === 'POST') return envelope({id:'c'.repeat(32)});
    if (u.pathname.endsWith('/values/__agent_talk_owner') && method === 'PUT') return envelope(null);
    if (u.pathname.endsWith('/values/__agent_talk_owner') && method === 'GET') return new Response(marked ? 'ralphschuler/agent-talk:canonical-test:v1' : 'wrong marker');
    if (u.pathname.endsWith('/workers/workers') && method === 'POST') { workers.push({id:NAME}); return envelope({name:NAME}); }
    if (u.pathname.endsWith('/workers/scripts/'+NAME+'/settings')) return envelope({bindings:[{name:'PROJECT_OWNER',type:'plain_text',text:'ralphschuler/agent-talk:canonical-test'}]});
    throw new Error('Unexpected synthetic request: '+method+' '+u.pathname);
  };
  try {
    await run('prepare',env,fake);
    assert.match(await readFile(env.GITHUB_ENV,'utf8'), /^AGENT_TALK_TEST_OAUTH_KV_ID=c{32}\n$/);
    assert.ok(calls.some(([method,path]) => method === 'POST' && path.endsWith('/workers/workers')));
    calls.length=0; existingNamespace=true;
    await assert.rejects(run('prepare',env,fake), /unmarked namespace/);
    assert.ok(!calls.some(([method]) => method === 'POST' || method === 'PUT'));
    calls.length=0; marked=true;
    await run('prepare',env,fake);
    assert.ok(!calls.some(([method,path]) => method === 'POST' && path.endsWith('/workers/workers')));
    assert.ok(calls.some(([method,path]) => method === 'GET' && path.endsWith('/workers/scripts/'+NAME+'/settings')));
  } finally { await rm(directory,{recursive:true,force:true}); }
});
