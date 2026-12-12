import { env, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vite-plus/test";
import { createLocalIdentity, sealEnvelope } from "../src/crypto.ts";
import { base64url } from "../src/protocol.ts";
import { opaqueMessageReceived } from "../src/mcp-events-policy.ts";
import { mcpEventsEnabled } from "../src/index.ts";
import { acceptSyntheticTestWake, bindSyntheticTestAdapter, prepareSyntheticTestWake, startSyntheticTestWake, syntheticTestWakeEnabled } from "../src/mcp-event-test-transport.ts";

const secret = "s".repeat(24);
async function post(stub: DurableObjectStub, path: string, body: unknown) {
  return stub.fetch("https://internal" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

it("persists opaque recipient-scoped event rows only after a durable mailbox write", async () => {
  const [sender, recipient] = await Promise.all([createLocalIdentity(), createLocalIdentity()]);
  const box = env.MAILBOX.getByName(recipient.agentId);
  const denied = await post(box, "/event/subscribe", { actor: sender.agentId, recipientId: recipient.agentId, subscriptionId: "sub-denied", callbackUrl: "https://events.example/receive", secret });
  expect(denied.status).toBe(403);
  for (const callbackUrl of ["http://events.example/receive", "https://127.0.0.1/", "https://user:pass@events.example/"]) {
    expect((await post(box, "/event/subscribe", { actor: recipient.agentId, recipientId: recipient.agentId, subscriptionId: "sub-opaque", callbackUrl, secret })).status).toBe(400);
  }
  expect((await post(box, "/event/subscribe", { actor: recipient.agentId, recipientId: recipient.agentId, subscriptionId: "sub-opaque", callbackUrl: "https://events.example/receive", secret })).status).toBe(201);
  const envelope = await sealEnvelope(sender, recipient, "msg-opaque", "untrusted body must never enter an event");
  expect((await post(box, "/enqueue", { envelope })).status).toBe(201);
  const rows = await runInDurableObject(box, (_, state) => state.storage.sql.exec("SELECT event_id, subscription_id, message_id, dispatched FROM event_outbox").toArray());
  expect(rows).toEqual([{ event_id: "sub-opaque:msg-opaque", subscription_id: "sub-opaque", message_id: "msg-opaque", dispatched: 0 }]);
  expect(JSON.stringify(rows)).not.toContain("untrusted body");
  // Local E2E: the actual durable outbox becomes a signed opaque handoff to
  // exactly one fixed synthetic Test adapter. No URL is read or fetched.
  const binding = bindSyntheticTestAdapter(recipient.agentId, "outbox-test-key");
  const active = { id: "sub-opaque", recipientAgentId: recipient.agentId, active: true } as const;
  const event = opaqueMessageReceived(active, recipient.agentId, String(rows[0].event_id), String(rows[0].message_id));
  const delivery = startSyntheticTestWake(active, binding, event!, 100);
  const wakeKey = base64url(new Uint8Array(32).fill(3));
  const wake = await prepareSyntheticTestWake(delivery!, active, binding, wakeKey, 100);
  const receipt = await acceptSyntheticTestWake(binding, wakeKey, new Set(), wake);
  expect(receipt).toMatchObject({ state: "accepted", notification: { eventId: "sub-opaque:msg-opaque", opaqueMessageId: "msg-opaque" } });
  expect((await post(box, "/enqueue", { envelope })).status).toBe(200);
  expect(await runInDurableObject(box, (_, state) => state.storage.sql.exec("SELECT * FROM event_outbox").toArray())).toHaveLength(1);
});

it("revocation suppresses queued dispatches and rejects cross-recipient lifecycle access", async () => {
  const [recipient, other] = await Promise.all([createLocalIdentity(), createLocalIdentity()]);
  const box = env.MAILBOX.getByName(recipient.agentId);
  expect((await post(box, "/event/subscribe", { actor: recipient.agentId, recipientId: recipient.agentId, subscriptionId: "sub-revoke", callbackUrl: "https://events.example/receive", secret })).status).toBe(201);
  expect((await post(box, "/event/list", { actor: other.agentId, recipientId: recipient.agentId })).status).toBe(403);
  expect((await post(box, "/event/unsubscribe", { actor: recipient.agentId, recipientId: recipient.agentId, subscriptionId: "sub-revoke" })).status).toBe(204);
  const rows = await runInDurableObject(box, (_, state) => state.storage.sql.exec("SELECT active FROM event_subscriptions WHERE id='sub-revoke'").toArray());
  expect(rows).toEqual([{ active: 0 }]);
});

it("fails closed unless a separately reviewed pinned sender is explicitly configured", () => {
  expect(mcpEventsEnabled({ MCP_EVENTS_ENABLED: "true", MCP_EVENTS_TRANSPORT: "anything-else" } as never)).toBe(false);
  expect(mcpEventsEnabled({ MCP_EVENTS_ENABLED: "false", MCP_EVENTS_TRANSPORT: "verified-pinned-https-v1" } as never)).toBe(false);
  expect(mcpEventsEnabled({ MCP_EVENTS_ENABLED: "true", MCP_EVENTS_TRANSPORT: "verified-pinned-https-v1" } as never)).toBe(true);
  expect(syntheticTestWakeEnabled({ MCP_EVENTS_ENABLED: "true", MCP_EVENTS_TRANSPORT: "verified-pinned-https-v1" })).toBe(false);
  expect(syntheticTestWakeEnabled({ MCP_EVENTS_ENABLED: "true", MCP_EVENTS_TRANSPORT: "synthetic-bound-test-adapter-v1" })).toBe(true);
});
