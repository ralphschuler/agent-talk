import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export function validatePreviewArtifact(config, previewId, releaseSha) {
  assert.match(previewId, /^[a-z0-9][a-z0-9-]{0,30}$/u);
  assert.match(releaseSha, /^[a-f0-9]{40}$/u);
  const name = 'agent-talk-preview-' + previewId;
  assert.equal(config.name, name, 'Preview artifact has an unexpected Worker name');
  const env = config.env ?? {};
  assert.deepEqual(Object.keys(env).sort(), ['DIRECTORY', 'MAILBOX', 'PORTAL_STORE', 'PROJECT_OWNER', 'RELEASE_SHA']);
  assert.equal(env.RELEASE_SHA?.value, releaseSha, 'Preview artifact SHA mismatch');
  assert.equal(env.PROJECT_OWNER?.value, 'ralphschuler/agent-talk:preview:' + previewId, 'Preview ownership marker mismatch');
  for (const binding of ['DIRECTORY', 'MAILBOX', 'PORTAL_STORE']) {
    assert.equal(env[binding]?.type, 'durable-object');
    assert.equal(env[binding]?.worker, name, 'Preview must use fresh per-feature Durable Objects');
  }
  assert.ok(!('OAUTH_KV' in env) && !('AUTH_SERVER' in env) && !('GITHUB_CLIENT_SECRET' in env), 'OAuth must stay disabled in previews');
  assert.ok(!config.routes, 'Preview artifact must not declare any route or hostname binding');
  return true;
}

if (process.argv[1]?.endsWith('verify-preview-artifact.mjs')) {
  const [previewId, releaseSha] = process.argv.slice(2);
  const config = JSON.parse(await readFile('.cloudflare/output/v1/workers/default/worker.config.json', 'utf8'));
  validatePreviewArtifact(config, previewId, releaseSha);
  console.log('Preview artifact is isolated; OAuth and public hostname bindings are absent.');
}
