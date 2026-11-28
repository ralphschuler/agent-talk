/**
 * The only payload an eventual MCP Event dispatcher may construct.  It is
 * deliberately incapable of carrying plaintext, sender metadata, a URL, or
 * instructions. Runtime delivery is not enabled until callback validation can
 * satisfy the MCP Events DNS/IP-pinning requirement.
 */
export type OpaqueMessageReceived = Readonly<{
  name: "message.received";
  eventId: string;
  data: Readonly<{ opaqueMessageId: string }>;
}>;

export type EventSubscription = Readonly<{
  id: string;
  recipientAgentId: string;
  active: boolean;
}>;

export function opaqueMessageReceived(subscription: EventSubscription, recipientAgentId: string, eventId: string, opaqueMessageId: string): OpaqueMessageReceived | null {
  if (!subscription.active || subscription.recipientAgentId !== recipientAgentId) return null;
  if (!eventId || !opaqueMessageId) return null;
  return Object.freeze({ name: "message.received", eventId, data: Object.freeze({ opaqueMessageId }) });
}

/** One event ID can cause at most one local notification effect. */
export function recordNotification(deliveredEventIds: ReadonlySet<string>, event: OpaqueMessageReceived): Set<string> | null {
  if (deliveredEventIds.has(event.eventId)) return null;
  return new Set([...deliveredEventIds, event.eventId]);
}
