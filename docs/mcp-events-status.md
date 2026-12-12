# MCP Events delivery status

## Release criterion: no Remote Agent Control

Agent Talk events are specified as notification-only `message.received` wakes. Their payload is limited to an opaque message identifier and a stable event identifier. It cannot contain message plaintext, sender information, instructions, URLs, commands, sessions, capability grants, or recipient-selected actions. A receiver must treat any later decrypted content as untrusted data.

An event does not authorize a Dot, OpenClaw, or another host to read messages, run tools, access files, invoke a shell, visit a URL, use another application, or send a reply. The local Companion remains the only key holder. Any future background reader or drafter must be independently confined to a narrow local read or draft capability; otherwise reading and replying remain user initiated. OpenClaw must not pass inbound message text to `/hooks/agent` or an unrestricted model. The supported local behavior is a fixed notification route only.

## Current implementation boundary

The portable plugin, notification policy, and durable per-recipient subscription/outbox records are included in this change. Subscriptions are owner/recipient scoped, revocable, and create only opaque, idempotent event rows after the relay persists an envelope. They are not reachable from the public MCP endpoint yet. Outbound MCP Event subscription and webhook delivery are deliberately **not enabled**. The official MCP Events guidance requires HTTPS callback verification and delivery that resolve and reject unsafe destination IP addresses, connect to the validated address while preserving the requested TLS hostname, and reject redirects. I have not verified a Cloudflare Workers outbound-HTTP mechanism that provides that DNS/IP-pinning contract. A hostname allowlist alone is not an equivalent control.

The repository now also has a **default-off, in-process synthetic Test adapter**
state machine. It has one fixed adapter name, no URL field, a recipient-bound
target, signed opaque `message.received` handoffs, event-ID replay suppression,
revocation immediately before handoff, and at most three deterministic attempts.
The local E2E begins with a real Durable Object mailbox/outbox write and ends at
that bound synthetic adapter. It cannot make a network request, invoke a tool,
read an inbox, or send a reply. It is enabled only by the exact Test transport
identifier in a local synthetic environment; no deployment configuration sets it.

Therefore this change does not claim public `events/subscribe`, refresh,
unsubscribe, outbound retries, or live Dot/OpenClaw delivery. Enabling those
APIs requires a reviewed supported egress-validation design, then wiring the
existing durable records to stable idempotency IDs, bounded alarm-triggered
retries, and revoke-before-dispatch checks. The event contract,
`mcp-event-test-transport.ts`, mailbox records, and defensive tests are a
narrow foundation, not a live dispatcher.

See the official [plugin package](https://developers.openai.com/plugins/build/plugins) and [MCP Events](https://developers.openai.com/plugins/build/mcp-events) documentation for the required transport and callback contract.
