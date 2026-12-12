import { base64url, fromBase64url, stableJson } from "./protocol.ts";
import { agentId, canonicalBytes, identifier } from "./validation.ts";
import type { EventSubscription, OpaqueMessageReceived } from "./mcp-events-policy.ts";

/**
 * This is a deterministic local Test adapter, not an outbound HTTP transport.
 * Its fixed name prevents a caller from turning a callback URL into egress.
 */
export const SYNTHETIC_TEST_WAKE_TRANSPORT = "synthetic-bound-test-adapter-v1";
export const SYNTHETIC_TEST_WAKE_ADAPTER = "agent-talk-test-adapter-v1";
export const MAX_TEST_WAKE_ATTEMPTS = 3;

export type BoundTestWakeAdapter = Readonly<{
  transport: typeof SYNTHETIC_TEST_WAKE_TRANSPORT;
  adapterId: typeof SYNTHETIC_TEST_WAKE_ADAPTER;
  recipientAgentId: string;
  keyId: string;
}>;

export type TestWakeDelivery = Readonly<{
  subscriptionId: string;
  recipientAgentId: string;
  event: OpaqueMessageReceived;
  attempts: number;
  state: "pending" | "retry" | "delivered" | "failed" | "revoked";
  notBefore: number;
}>;

export type SignedTestWake = Readonly<{
  version: 1;
  transport: typeof SYNTHETIC_TEST_WAKE_TRANSPORT;
  adapterId: typeof SYNTHETIC_TEST_WAKE_ADAPTER;
  keyId: string;
  recipientAgentId: string;
  subscriptionId: string;
  attempt: number;
  event: OpaqueMessageReceived;
  signature: string;
}>;

export type TestWakeReceipt = Readonly<{
  state: "accepted" | "duplicate" | "rejected";
  deliveredEventIds: ReadonlySet<string>;
  notification?: Readonly<{ eventId: string; opaqueMessageId: string }>;
}>;

export function syntheticTestWakeEnabled(env: {
  MCP_EVENTS_ENABLED?: string;
  MCP_EVENTS_TRANSPORT?: string;
}): boolean {
  return (
    env.MCP_EVENTS_ENABLED === "true" && env.MCP_EVENTS_TRANSPORT === SYNTHETIC_TEST_WAKE_TRANSPORT
  );
}

export function bindSyntheticTestAdapter(
  recipientAgentId: string,
  keyId: string,
): BoundTestWakeAdapter {
  if (!agentId(recipientAgentId) || !identifier(keyId))
    throw new Error("Invalid synthetic Test wake binding");
  return Object.freeze({
    transport: SYNTHETIC_TEST_WAKE_TRANSPORT,
    adapterId: SYNTHETIC_TEST_WAKE_ADAPTER,
    recipientAgentId,
    keyId,
  });
}

function subscriptionMatches(
  subscription: EventSubscription,
  binding: BoundTestWakeAdapter,
): boolean {
  return (
    subscription.active &&
    subscription.recipientAgentId === binding.recipientAgentId &&
    identifier(subscription.id)
  );
}

// Mailbox outbox IDs are exactly `subscriptionId:opaqueMessageId`.
function eventId(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 257) return false;
  const [subscriptionId, messageId, extra] = value.split(":");
  return extra === undefined && messageId !== undefined
    ? identifier(subscriptionId) && identifier(messageId)
    : identifier(value);
}

export function startSyntheticTestWake(
  subscription: EventSubscription,
  binding: BoundTestWakeAdapter,
  event: OpaqueMessageReceived,
  now = Date.now(),
): TestWakeDelivery | null {
  if (
    !subscriptionMatches(subscription, binding) ||
    event.name !== "message.received" ||
    !eventId(event.eventId) ||
    !identifier(event.data.opaqueMessageId)
  )
    return null;
  return Object.freeze({
    subscriptionId: subscription.id,
    recipientAgentId: binding.recipientAgentId,
    event,
    attempts: 0,
    state: "pending",
    notBefore: now,
  });
}

function signable(delivery: TestWakeDelivery, binding: BoundTestWakeAdapter, attempt: number) {
  return {
    version: 1,
    transport: binding.transport,
    adapterId: binding.adapterId,
    keyId: binding.keyId,
    recipientAgentId: binding.recipientAgentId,
    subscriptionId: delivery.subscriptionId,
    attempt,
    event: delivery.event,
  } as const;
}

async function hmac(key: string, value: unknown): Promise<string> {
  if (!canonicalBytes(key, 32)) throw new Error("Invalid synthetic Test wake key");
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    fromBase64url(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new TextEncoder().encode(stableJson(value));
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, bytes)));
}

/**
 * A caller must supply the current subscription immediately before each handoff.
 * A stopped/revoked subscription produces no signed wake and no network action.
 */
export async function prepareSyntheticTestWake(
  delivery: TestWakeDelivery,
  subscription: EventSubscription,
  binding: BoundTestWakeAdapter,
  key: string,
  now = Date.now(),
): Promise<SignedTestWake | null> {
  if (
    !subscriptionMatches(subscription, binding) ||
    subscription.id !== delivery.subscriptionId ||
    delivery.recipientAgentId !== binding.recipientAgentId ||
    !["pending", "retry"].includes(delivery.state) ||
    delivery.attempts >= MAX_TEST_WAKE_ATTEMPTS ||
    delivery.notBefore > now
  )
    return null;
  const unsigned = signable(delivery, binding, delivery.attempts + 1);
  return Object.freeze({ ...unsigned, signature: await hmac(key, unsigned) });
}

export function settleSyntheticTestWake(
  delivery: TestWakeDelivery,
  outcome: "delivered" | "retryable" | "permanent" | "revoked",
  now = Date.now(),
): TestWakeDelivery {
  if (!["pending", "retry"].includes(delivery.state)) return delivery;
  if (outcome === "delivered")
    return Object.freeze({
      ...delivery,
      attempts: delivery.attempts + 1,
      state: "delivered",
      notBefore: now,
    });
  if (outcome === "revoked")
    return Object.freeze({ ...delivery, state: "revoked", notBefore: now });
  const attempts = delivery.attempts + 1;
  if (outcome === "permanent" || attempts >= MAX_TEST_WAKE_ATTEMPTS)
    return Object.freeze({ ...delivery, attempts, state: "failed", notBefore: now });
  // Deterministic bounded exponential backoff: one then two seconds.
  return Object.freeze({
    ...delivery,
    attempts,
    state: "retry",
    notBefore: now + 1_000 * 2 ** (attempts - 1),
  });
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let different = 0;
  for (let i = 0; i < a.byteLength; i++) different |= a[i] ^ b[i];
  return different === 0;
}

export async function acceptSyntheticTestWake(
  binding: BoundTestWakeAdapter,
  key: string,
  deliveredEventIds: ReadonlySet<string>,
  wake: unknown,
): Promise<TestWakeReceipt> {
  if (!wake || typeof wake !== "object" || Array.isArray(wake))
    return { state: "rejected", deliveredEventIds };
  const value = wake as Record<string, unknown>;
  if (
    Object.keys(value).sort().join(",") !==
      "adapterId,attempt,event,keyId,recipientAgentId,signature,subscriptionId,transport,version" ||
    value.version !== 1 ||
    value.transport !== binding.transport ||
    value.adapterId !== binding.adapterId ||
    value.keyId !== binding.keyId ||
    value.recipientAgentId !== binding.recipientAgentId ||
    !identifier(value.subscriptionId) ||
    !Number.isInteger(value.attempt) ||
    Number(value.attempt) < 1 ||
    Number(value.attempt) > MAX_TEST_WAKE_ATTEMPTS ||
    !canonicalBytes(value.signature, 32) ||
    !value.event ||
    typeof value.event !== "object"
  )
    return { state: "rejected", deliveredEventIds };
  const event = value.event as OpaqueMessageReceived;
  if (
    Object.keys(event).sort().join(",") !== "data,eventId,name" ||
    event.name !== "message.received" ||
    !eventId(event.eventId) ||
    !event.data ||
    typeof event.data !== "object" ||
    Object.keys(event.data).join(",") !== "opaqueMessageId" ||
    !identifier(event.data.opaqueMessageId)
  )
    return { state: "rejected", deliveredEventIds };
  const { signature, ...unsigned } = value;
  const expected = await hmac(key, unsigned);
  if (!same(fromBase64url(signature as string), fromBase64url(expected)))
    return { state: "rejected", deliveredEventIds };
  if (deliveredEventIds.has(event.eventId)) return { state: "duplicate", deliveredEventIds };
  const next = new Set([...deliveredEventIds, event.eventId]);
  return {
    state: "accepted",
    deliveredEventIds: next,
    notification: { eventId: event.eventId, opaqueMessageId: event.data.opaqueMessageId },
  };
}
