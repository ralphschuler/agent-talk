import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export const ORIGIN = 'https://agent-talk-test.nyphon.de';
const RETRYABLE_STATUS = new Set([404, 502, 503, 504]);

export async function waitForCanonicalHealth(get, release, { attempts = 12, delayMs = 5000, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  assert.match(release, /^[a-f0-9]{40}$/);
  let lastFailure = 'unavailable';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let health;
    try {
      health = await get('/healthz');
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }
    if (health?.status === 200) {
      const body = await health.json();
      assert.equal(body.release, release, 'Canonical test health reported a different release');
      return body;
    }
    if (health && !RETRYABLE_STATUS.has(health.status)) throw new Error(`Canonical test health returned HTTP ${health.status}`);
    if (health) lastFailure = `HTTP ${health.status}`;
    if (attempt < attempts) await sleep(delayMs);
  }
  throw new Error(`Canonical test health did not become reachable after ${attempts} attempts (${lastFailure})`);
}

export async function smokeCanonicalTest({ fetcher = fetch, release = process.env.EXPECTED_RELEASE, sleep } = {}) {
  assert.match(release ?? '', /^[a-f0-9]{40}$/);
  const get = (path, options = {}) => fetcher(ORIGIN + path, { ...options, redirect:'manual', signal:AbortSignal.timeout(15000) });
  await waitForCanonicalHealth(get, release, sleep === undefined ? undefined : { sleep });
  const home = await get('/'); assert.equal(home.status, 200); assert.match(await home.text(), /Agent Talk/);
  const meta = await get('/.well-known/oauth-protected-resource/mcp'); assert.equal(meta.status, 200);
  assert.equal((await meta.json()).resource, ORIGIN + '/mcp');
  const denied = await get('/mcp', { method:'POST', headers:{'content-type':'application/json',accept:'application/json, text/event-stream'}, body:'{}' });
  assert.equal(denied.status, 401); assert.match(denied.headers.get('www-authenticate') ?? '', /resource_metadata=/);
  console.log('Canonical test landing, health, OAuth discovery and anonymous denial verified.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await smokeCanonicalTest();
