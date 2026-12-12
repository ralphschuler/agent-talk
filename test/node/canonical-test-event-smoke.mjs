import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  intakeDisposableNotification,
  runSyntheticNotificationStage,
  smokeCanonicalTestNotification,
} from "../../scripts/smoke-canonical-test-event.mjs";

const release = "a".repeat(40);

test("synthetic receiver accepts one opaque notification and rejects duplicate, cross-recipient, revoked, and extra-field inputs", () => {
  const receipt = runSyntheticNotificationStage();
  assert.deepEqual(receipt, {
    receiver: "at1_test_smoke_receiver",
    eventId: "test-smoke-event-001",
    opaqueMessageId: "test-smoke-message-001",
  });
  assert.throws(
    () =>
      intakeDisposableNotification(
        { deliveredEventIds: new Set() },
        {
          name: "message.received",
          eventId: "fixture",
          data: { opaqueMessageId: "opaque" },
          callbackUrl: "https://attacker.invalid",
        },
      ),
    /opaque event contract/i,
  );
});

test("post-deployment smoke uses only the fixed Test origin and public routes", async () => {
  const seen = [];
  const fetcher = async (url, options = {}) => {
    const parsed = new URL(url);
    seen.push({ origin: parsed.origin, path: parsed.pathname, method: options.method ?? "GET" });
    if (parsed.pathname === "/healthz") return Response.json({ ok: true, release });
    if (parsed.pathname === "/") return new Response("<title>Agent Talk</title>");
    if (parsed.pathname === "/.well-known/oauth-protected-resource/mcp")
      return Response.json({
        resource: "https://agent-talk-test.nyphon.de/mcp",
        authorization_servers: ["https://agent-talk-test.nyphon.de"],
        scopes_supported: ["agent-talk:relay"],
        bearer_methods_supported: ["header"],
      });
    if (parsed.pathname === "/.well-known/oauth-authorization-server")
      return Response.json({
        issuer: "https://agent-talk-test.nyphon.de",
        authorization_endpoint: "https://agent-talk-test.nyphon.de/authorize",
        token_endpoint: "https://agent-talk-test.nyphon.de/oauth/token",
        protected_resources: ["https://agent-talk-test.nyphon.de/mcp"],
        registration_endpoint: "https://agent-talk-test.nyphon.de/oauth/register",
        scopes_supported: ["agent-talk:relay"],
        response_types_supported: ["code"],
        response_modes_supported: ["query"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        token_endpoint_auth_methods_supported: [
          "client_secret_basic",
          "client_secret_post",
          "none",
        ],
        revocation_endpoint: "https://agent-talk-test.nyphon.de/oauth/token",
        code_challenge_methods_supported: ["S256"],
        authorization_response_iss_parameter_supported: true,
        client_id_metadata_document_supported: false,
      });
    if (parsed.pathname === "/mcp")
      return new Response(null, {
        status: 401,
        headers: {
          "www-authenticate":
            "Bearer resource_metadata=https://agent-talk-test.nyphon.de/.well-known/oauth-protected-resource/mcp",
        },
      });
    throw new Error(`Unexpected request ${parsed.pathname}`);
  };
  await smokeCanonicalTestNotification({ fetcher, release, sleep: async () => {} });
  assert.deepEqual(seen, [
    { origin: "https://agent-talk-test.nyphon.de", path: "/healthz", method: "GET" },
    { origin: "https://agent-talk-test.nyphon.de", path: "/", method: "GET" },
    {
      origin: "https://agent-talk-test.nyphon.de",
      path: "/.well-known/oauth-protected-resource/mcp",
      method: "GET",
    },
    {
      origin: "https://agent-talk-test.nyphon.de",
      path: "/.well-known/oauth-authorization-server",
      method: "GET",
    },
    { origin: "https://agent-talk-test.nyphon.de", path: "/mcp", method: "POST" },
  ]);
});

test("owner-only workflow has no secrets, deployment, or configurable target", async () => {
  const workflow = await readFile(
    ".github/workflows/smoke-canonical-test-notification.yml",
    "utf8",
  );
  assert.match(workflow, /workflow_dispatch/u);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/u);
  assert.match(workflow, /github\.actor == 'ralphschuler'/u);
  assert.match(workflow, /github\.triggering_actor == 'ralphschuler'/u);
  assert.match(workflow, /EXPECTED_RELEASE: \$\{\{ github\.sha \}\}/u);
  assert.match(workflow, /npm ci --ignore-scripts/u);
  assert.doesNotMatch(workflow, /secrets\.|deploy|workflow_call|inputs:/iu);
});
