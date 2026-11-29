import test from 'node:test';
import assert from 'node:assert/strict';
import { waitForCanonicalHealth } from '../../scripts/smoke-canonical-test.mjs';

const release = 'a'.repeat(40);

test('canonical smoke waits for custom-domain propagation before checking the release', async () => {
  let calls = 0;
  const waits = [];
  const get = async () => {
    calls++;
    if (calls === 1) throw new TypeError('fetch failed');
    if (calls === 2) return new Response(null, { status: 503 });
    return Response.json({ ok:true, release });
  };
  const health = await waitForCanonicalHealth(get, release, { attempts:3, delayMs:7, sleep:ms => waits.push(ms) });
  assert.deepEqual(health, { ok:true, release });
  assert.deepEqual(waits, [7, 7]);
});

test('canonical smoke fails closed for a different release or non-retryable health response', async () => {
  await assert.rejects(waitForCanonicalHealth(async () => Response.json({ release:'b'.repeat(40) }), release, { sleep:() => assert.fail('must not wait') }), /different release/);
  await assert.rejects(waitForCanonicalHealth(async () => new Response(null, { status:401 }), release, { sleep:() => assert.fail('must not wait') }), /HTTP 401/);
});
