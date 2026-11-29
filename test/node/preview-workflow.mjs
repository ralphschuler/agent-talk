import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('owner preview workflow verifies a nonprivileged PR artifact and never checks out feature code', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/deploy-dev-preview.yml', import.meta.url), 'utf8');
  assert.ok(!workflow.includes('build-untrusted:'));
  assert.match(workflow, /\.event == "pull_request" and \.conclusion == "success" and \.head_sha == \$sha/u);
  assert.match(workflow, /\.head_repository\.full_name == \$repo/u);
  assert.match(workflow, /run-id: \$\{\{ inputs\.source_run_id \}\}/u);
  const deploy = workflow.slice(workflow.indexOf('  deploy-isolated:'));
  assert.ok(!deploy.includes("inputs.feature_sha }}', persist-credentials"));
  assert.match(deploy, /with: \{ ref: main, persist-credentials: false \}/u);
  assert.match(deploy, /scripts\/verify-preview-artifact\.mjs/u);
});
