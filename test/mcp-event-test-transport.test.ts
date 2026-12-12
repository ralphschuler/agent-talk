import { expect, it } from "vite-plus/test";
import { base64url } from "../src/protocol.ts";
import { opaqueMessageReceived } from "../src/mcp-events-policy.ts";
import {
  MAX_TEST_WAKE_ATTEMPTS,
  acceptSyntheticTestWake,
  bindSyntheticTestAdapter,
  prepareSyntheticTestWake,
  settleSyntheticTestWake,
  startSyntheticTestWake,
  syntheticTestWakeEnabled,
} from "../src/mcp-event-test-transport.ts";
import { createLocalIdentity } from "../src/crypto.ts";

const key = base64url(new Uint8Array(32).fill(7));

it("hands an opaque signed wake to exactly one bound synthetic Test adapter and deduplicates it", async () => {
  const recipient = await createLocalIdentity();
  const binding = bindSyntheticTestAdapter(recipient.agentId, "test-key-1");
  const subscription = {
    id: "synthetic-subscription",
    recipientAgentId: recipient.agentId,
    active: true,
  } as const;
  const event = opaqueMessageReceived(subscription, recipient.agentId, "event-1", "message-1");
  const delivery = startSyntheticTestWake(subscription, binding, event!, 100);
  expect(delivery).not.toBeNull();
  const wake = await prepareSyntheticTestWake(delivery!, subscription, binding, key, 100);
  expect(wake).toMatchObject({
    recipientAgentId: recipient.agentId,
    subscriptionId: subscription.id,
    attempt: 1,
  });
  expect(JSON.stringify(wake)).not.toMatch(
    /plaintext|sender|text|url|command|instruction|capabilit/i,
  );
  const accepted = await acceptSyntheticTestWake(binding, key, new Set(), wake);
  expect(accepted).toMatchObject({
    state: "accepted",
    notification: { eventId: "event-1", opaqueMessageId: "message-1" },
  });
  await expect(
    acceptSyntheticTestWake(binding, key, accepted.deliveredEventIds, wake),
  ).resolves.toMatchObject({ state: "duplicate" });
  await expect(
    acceptSyntheticTestWake(binding, key, new Set(), {
      ...wake,
      recipientAgentId: "at1_" + "A".repeat(43),
    }),
  ).resolves.toMatchObject({ state: "rejected" });
  await expect(
    acceptSyntheticTestWake(binding, key, new Set(), { ...wake, signature: key }),
  ).resolves.toMatchObject({ state: "rejected" });
});

it("checks revocation immediately before each handoff and bounds deterministic retries", async () => {
  const recipient = await createLocalIdentity();
  const binding = bindSyntheticTestAdapter(recipient.agentId, "test-key-2");
  const active = {
    id: "retry-subscription",
    recipientAgentId: recipient.agentId,
    active: true,
  } as const;
  const event = opaqueMessageReceived(active, recipient.agentId, "event-2", "message-2");
  let delivery = startSyntheticTestWake(active, binding, event!, 1_000)!;
  expect(
    await prepareSyntheticTestWake(delivery, { ...active, active: false }, binding, key, 1_000),
  ).toBeNull();
  delivery = settleSyntheticTestWake(delivery, "retryable", 1_000);
  expect(delivery).toMatchObject({ state: "retry", attempts: 1, notBefore: 2_000 });
  expect(await prepareSyntheticTestWake(delivery, active, binding, key, 1_999)).toBeNull();
  expect(await prepareSyntheticTestWake(delivery, active, binding, key, 2_000)).toMatchObject({
    attempt: 2,
  });
  delivery = settleSyntheticTestWake(delivery, "retryable", 2_000);
  expect(delivery).toMatchObject({ state: "retry", attempts: 2, notBefore: 4_000 });
  delivery = settleSyntheticTestWake(delivery, "retryable", 4_000);
  expect(delivery).toMatchObject({ state: "failed", attempts: MAX_TEST_WAKE_ATTEMPTS });
  expect(await prepareSyntheticTestWake(delivery, active, binding, key, 10_000)).toBeNull();
  expect(
    settleSyntheticTestWake(
      startSyntheticTestWake(active, binding, event!, 1_000)!,
      "revoked",
      1_001,
    ).state,
  ).toBe("revoked");
});

it("is default-off and never treats the synthetic adapter as a general callback transport", () => {
  expect(
    syntheticTestWakeEnabled({
      MCP_EVENTS_ENABLED: "false",
      MCP_EVENTS_TRANSPORT: "synthetic-bound-test-adapter-v1",
    }),
  ).toBe(false);
  expect(
    syntheticTestWakeEnabled({
      MCP_EVENTS_ENABLED: "true",
      MCP_EVENTS_TRANSPORT: "verified-pinned-https-v1",
    }),
  ).toBe(false);
  expect(
    syntheticTestWakeEnabled({
      MCP_EVENTS_ENABLED: "true",
      MCP_EVENTS_TRANSPORT: "synthetic-bound-test-adapter-v1",
    }),
  ).toBe(true);
  expect(() => bindSyntheticTestAdapter("not-an-agent", "test-key-3")).toThrow("binding");
});
