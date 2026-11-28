# MCP Events delivery status

## Release criterion: no Remote Agent Control

Agent Talk events are specified as notification-only `message.received` wakes. Their payload is limited to an opaque message identifier and a stable event identifier. It cannot contain message plaintext, sender information, instructions, URLs, commands, sessions, capability grants, or recipient-selected actions. A receiver must treat any later decrypted content as untrusted data.

An event does not authorize a Dot, OpenClaw, or another host to read messages, run tools, access files, invoke a shell, visit a URL, use another application, or send a reply. The local Companion remains the only key holder. Any future background reader or drafter must be independently confined to a narrow local read or draft capability; otherwise reading and replying remain user initiated. OpenClaw must not pass inbound message text to `/hooks/agent` or an unrestricted model. The supported local behavior is a fixed notification route only.

## Current implementation boundary

The portable plugin and the pure notification policy are included in this change. Outbound MCP Event subscription and webhook delivery are deliberately **not enabled**. The official MCP Events guidance requires HTTPS callback verification and delivery that resolve and reject unsafe destination IP addresses, connect to the validated address while preserving the requested TLS hostname, and reject redirects. I have not verified a Cloudflare Workers outbound-HTTP mechanism that provides that DNS/IP-pinning contract. A hostname allowlist alone is not an equivalent control.

Therefore this change does not claim `events/subscribe`, refresh, unsubscribe, durable subscription/outbox storage, alarm retries, or live Dot/OpenClaw delivery. Enabling those APIs requires a reviewed supported egress-validation design, then durable per-recipient subscriptions, persisted outbox records, stable idempotency IDs, bounded alarm-triggered retries, and revoke-before-dispatch checks. The event contract in `src/mcp-events-policy.ts` and its defensive tests are the intentionally narrow foundation, not a live dispatcher.

See the official [plugin package](https://developers.openai.com/plugins/build/plugins) and [MCP Events](https://developers.openai.com/plugins/build/mcp-events) documentation for the required transport and callback contract.
