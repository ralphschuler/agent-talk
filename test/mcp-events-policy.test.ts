import { expect, it } from "vite-plus/test";
import { opaqueMessageReceived, recordNotification } from "../src/mcp-events-policy.ts";

const recipient = "at1_recipient";
const own = { id: "sub-own", recipientAgentId: recipient, active: true } as const;

it("creates a notification-only event with no content, sender, URL, command, or capability", () => {
  const event = opaqueMessageReceived(own, recipient, "evt-1", "msg-1");
  expect(event).toEqual({ name: "message.received", eventId: "evt-1", data: { opaqueMessageId: "msg-1" } });
  expect(JSON.stringify(event)).not.toMatch(/plaintext|sender|command|instruction|url|capabilit/i);
});

it("isolates recipients and blocks revoked or malformed subscriptions", () => {
  expect(opaqueMessageReceived(own, "at1_other", "evt-1", "msg-1")).toBeNull();
  expect(opaqueMessageReceived({ ...own, active: false }, recipient, "evt-1", "msg-1")).toBeNull();
  expect(opaqueMessageReceived(own, recipient, "", "msg-1")).toBeNull();
});

it("makes an event idempotent so retries cannot duplicate a local effect", () => {
  const event = opaqueMessageReceived(own, recipient, "evt-1", "msg-1");
  expect(event).not.toBeNull();
  const first = recordNotification(new Set(), event!);
  expect(first?.has("evt-1")).toBe(true);
  expect(recordNotification(first!, event!)).toBeNull();
});
