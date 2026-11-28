import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePreviewArtifact } from '../../scripts/verify-preview-artifact.mjs';

const id = 'feature-42';
const sha = 'a'.repeat(40);
const config = { name:'agent-talk-preview-'+id, env:{ RELEASE_SHA:{value:sha}, PROJECT_OWNER:{value:'ralphschuler/agent-talk:preview:'+id}, DIRECTORY:{type:'durable-object',worker:'agent-talk-preview-'+id}, MAILBOX:{type:'durable-object',worker:'agent-talk-preview-'+id}, PORTAL_STORE:{type:'durable-object',worker:'agent-talk-preview-'+id} } };
test('preview artifact is feature-isolated and OAuth-free', () => assert.equal(validatePreviewArtifact(config,id,sha), true));
test('preview artifact rejects canonical names, shared storage, and OAuth', () => {
  assert.throws(() => validatePreviewArtifact({...config,name:'agent-talk-test'},id,sha));
  assert.throws(() => validatePreviewArtifact({...config,env:{...config.env,DIRECTORY:{...config.env.DIRECTORY,worker:'agent-talk-test'}}},id,sha));
  assert.throws(() => validatePreviewArtifact({...config,env:{...config.env,OAUTH_KV:{type:'kv',id:'a'.repeat(32)}}},id,sha));
});
