import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const mode = process.argv[2];
assert.ok(['preview', 'canonical-test', 'test', 'production'].includes(mode), 'Specify preview, canonical-test, test, or production');
const publicRoutes = ['index.html', 'portal/index.html', 'docs/index.html', 'skill/SKILL.md', 'releases/0.2.1-preview2/agent-talk-companion.tar', 'releases/0.2.1-preview2/SHA256SUMS'];
for (const route of publicRoutes) {
  await access(`public/${route}`);
  await access(`.cloudflare/output/v1/workers/default/assets/${route}`);
}
const config = JSON.parse(await readFile('.cloudflare/output/v1/workers/default/worker.config.json', 'utf8'));
assert.ok(config.assets?.runWorkerFirst?.includes('/healthz'));
assert.ok(config.assets?.runWorkerFirst?.includes('/mcp'));
if (mode === 'preview') {
  assert.match(config.name, /^agent-talk-preview-[a-z0-9][a-z0-9-]{0,30}$/u);
  assert.ok(!('OAUTH_KV' in config.env));
} else if (mode === 'canonical-test') {
  assert.equal(config.name, 'agent-talk-canonical-test');
} else if (mode === 'test') {
  assert.equal(config.name, 'agent-talk-test');
} else {
  assert.equal(config.name, 'agent-talk');
}
console.log(`Static route smoke passed for ${mode}.`);
