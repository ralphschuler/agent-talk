# Canonical Test notification smoke

After an owner-led canonical Test deployment has completed, Ralph may manually run **Smoke canonical Test notification** from `main`. It has no environment, secrets, deployment step, cloud credential, callback registration, or write to Agent Talk data. It is restricted to the repository owner as both the original dispatcher and any rerun initiator, and fails if `main` has moved from the workflow SHA.

The smoke has two explicit stages:

1. It makes read-only HTTPS requests only to `https://agent-talk-test.nyphon.de`. It requires `/healthz` to report the exact `main` SHA, then checks the landing page, protected-resource metadata, complete authorization-server discovery metadata, and anonymous MCP denial.
2. It runs an in-process fixture with one disposable sender label and one disposable receiver label. The receiver accepts exactly one opaque `message.received` event, deduplicates the same event ID, rejects another recipient, rejects a revoked subscription, and rejects unexpected event fields. The fixture has no transport, callback URL, inbox read, sender data, payload text, reply, tool invocation, or outbound action.

The workflow output labels each stage `PASS` or `FAIL` and prints its scope. A passing run does **not** prove a live mailbox enqueue, real external event delivery, callback safety, contact approval, decryption, local Companion inbox access, or a Dot wake. Native event delivery remains disabled unless a separately reviewed transport is configured; this smoke must not be used to claim otherwise.

For a reproducible local check after a deployed Test release, use the exact deployed SHA:

```sh
npm ci --ignore-scripts
EXPECTED_RELEASE=<40-character-Test-release-SHA> node --import tsx scripts/smoke-canonical-test-event.mjs
```

This command makes the same public Test reads and uses only the local synthetic fixture. Do not substitute a Production host, a user-supplied URL, a real contact, or a message body.
