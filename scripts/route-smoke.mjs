import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const mode = process.argv[2];
assert.ok(['preview', 'canonical-test'].includes(mode), 'Specify preview or canonical-test');
for (const file of ['public/index.html', 'public/portal/index.html', 'public/docs/index.html']) await access(file);
const config = JSON.parse(await readFile('.cloudflare/output/v1/workers/default/worker.config.json', 'utf8'));
assert.ok(config.assets?.runWorkerFirst?.includes('/healthz'));
assert.ok(config.assets?.runWorkerFirst?.includes('/mcp'));
if (mode === 'preview') {
  assert.match(config.name, /^agent-talk-preview-[a-z0-9][a-z0-9-]{0,30}$/u);
  assert.ok(!('OAUTH_KV' in config.env));
} else {
  assert.equal(config.name, 'agent-talk-canonical-test');
}
console.log(`Static route smoke passed for ${mode}.`);
