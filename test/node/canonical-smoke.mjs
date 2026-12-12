import test from "node:test";
import assert from "node:assert/strict";
import {
  ORIGIN,
  smokeCanonicalTest,
  waitForCanonicalHealth,
} from "../../scripts/smoke-canonical-test.mjs";

const release = "a".repeat(40);

test("canonical smoke waits for custom-domain propagation before checking the release", async () => {
  let calls = 0;
  const waits = [];
  const get = async () => {
    calls++;
    if (calls === 1) throw new TypeError("fetch failed");
    if (calls === 2) return new Response(null, { status: 503 });
    return Response.json({ ok: true, release });
  };
  const health = await waitForCanonicalHealth(get, release, {
    attempts: 3,
    delayMs: 7,
    sleep: (ms) => waits.push(ms),
  });
  assert.deepEqual(health, { ok: true, release });
  assert.deepEqual(waits, [7, 7]);
});

test("canonical smoke fails closed for a different release or non-retryable health response", async () => {
  await assert.rejects(
    waitForCanonicalHealth(async () => Response.json({ release: "b".repeat(40) }), release, {
      sleep: () => assert.fail("must not wait"),
    }),
    /different release/,
  );
  await assert.rejects(
    waitForCanonicalHealth(async () => new Response(null, { status: 401 }), release, {
      sleep: () => assert.fail("must not wait"),
    }),
    /HTTP 401/,
  );
});

test("canonical smoke verifies only fixed public discovery documents before anonymous MCP denial", async () => {
  const seen = [];
  const fetcher = async (url, options = {}) => {
    const parsed = new URL(url);
    seen.push({ origin: parsed.origin, path: parsed.pathname, method: options.method ?? "GET" });
    if (parsed.pathname === "/healthz") return Response.json({ ok: true, release });
    if (parsed.pathname === "/") return new Response("<title>Agent Talk</title>");
    if (parsed.pathname === "/.well-known/oauth-protected-resource/mcp")
      return Response.json({
        resource: ORIGIN + "/mcp",
        authorization_servers: [ORIGIN],
        scopes_supported: ["agent-talk:relay"],
        bearer_methods_supported: ["header"],
      });
    if (parsed.pathname === "/.well-known/oauth-authorization-server")
      return Response.json({
        issuer: ORIGIN,
        authorization_endpoint: ORIGIN + "/authorize",
        token_endpoint: ORIGIN + "/oauth/token",
        protected_resources: [ORIGIN + "/mcp"],
        registration_endpoint: ORIGIN + "/oauth/register",
        scopes_supported: ["agent-talk:relay"],
        response_types_supported: ["code"],
        response_modes_supported: ["query"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        token_endpoint_auth_methods_supported: [
          "client_secret_basic",
          "client_secret_post",
          "none",
        ],
        revocation_endpoint: ORIGIN + "/oauth/token",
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
    throw new Error("Unexpected request " + parsed.pathname);
  };
  await smokeCanonicalTest({ fetcher, release, sleep: async () => {} });
  assert.deepEqual(seen, [
    { origin: ORIGIN, path: "/healthz", method: "GET" },
    { origin: ORIGIN, path: "/", method: "GET" },
    { origin: ORIGIN, path: "/.well-known/oauth-protected-resource/mcp", method: "GET" },
    { origin: ORIGIN, path: "/.well-known/oauth-authorization-server", method: "GET" },
    { origin: ORIGIN, path: "/mcp", method: "POST" },
  ]);
});
