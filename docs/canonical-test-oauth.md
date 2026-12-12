# Canonical Test OAuth and event gate

This runbook is only for the isolated Test OAuth/MCP host
`https://agent-talk-test.nyphon.de`. It uses its own Worker
(`agent-talk-canonical-test`), Durable Object storage and OAuth KV namespace.
Never point a Production profile, invitation, state file or OAuth client at it.

## Existing automated path

The owner-only [Deploy canonical test workflow](https://github.com/ralphschuler/agent-talk/actions/workflows/deploy-canonical-test.yml)
creates or verifies the marked Test-only OAuth KV namespace, reserves the
isolated Worker, deploys fresh SQLite classes, attaches the exact Test hostname
only after collision checks, and verifies the deployed release. It does not
touch `agent-talk`, `agent-talk-test`, or their Durable Object data.

It runs only from the current `main` SHA in this repository, only when started
and rerun by `ralphschuler`, and only after the exact `Verify` run passed. It
rejects a changed `main`, unmarked KV namespace, hostname/DNS collision, or a
Worker without the expected ownership marker. Its public smoke is read-only:
release SHA, landing page, protected-resource and authorization-server discovery
documents, and anonymous `/mcp` denial.

The checked-in integration test covers the complete authorization-code flow with
a local synthetic GitHub provider: dynamic client registration, S256 PKCE,
one-time upstream state, explicit owner consent, agent-bound grant, token
exchange, ciphertext-only MCP discovery, accepted encrypted send, wrong-agent
denial and replay denial. It needs no account, browser login, Cloudflare
credential or public callback.

## Minimal one-time operator setup

These actions require the repository/Cloudflare/GitHub OAuth-app owner and are
not performed by CI or an agent.

1. In the repository's **`test` GitHub Environment**, install only
   `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`,
   `OWNER_OAUTH_CLIENT_ID` and `OWNER_OAUTH_CLIENT_SECRET`. Never copy a value
   to a PR, issue, shell history or chat.
2. Create or update a **Test-only** GitHub OAuth App. Its homepage is
   `https://agent-talk-test.nyphon.de/` and its exact callback is
   `https://agent-talk-test.nyphon.de/auth/callback`; do not enable a wildcard
   callback. Store the client ID and secret only as the two Test Environment
   secrets. See [Creating an OAuth app](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app).
   Agent Talk requests no repository scope; it uses GitHub's account endpoint
   only to obtain the stable account ID used by the local owner approval.
3. Scope the Test Cloudflare token to the account and zone owning `nyphon.de`.
   The workflow lists/creates Test KV, creates/deploys the isolated Worker and
   attaches its custom domain, so it needs Workers Scripts write (or Workers
   Editor), Workers KV Storage edit, custom-domain/route write, and read access
   to the target zone and DNS records. The helper reports the exact missing
   permission category before retrying. See [Workers roles](https://developers.cloudflare.com/workers/authorization/workers/)
   and [custom-domain API permissions](https://developers.cloudflare.com/api/workers/domains/methods/update/).
4. Review and merge the desired PR to `main`, confirm its **Verify** run, then
   choose **Run workflow** on `main` in the deploy workflow linked above. This
   is the only action that creates Test infrastructure or attaches the hostname.
   If partial provisioning stops, inspect the named resource and ownership
   marker; do not adopt, delete or substitute another resource.
5. After a successful run, use [Smoke canonical Test notification](https://github.com/ralphschuler/agent-talk/actions/workflows/smoke-canonical-test-notification.yml)
   on that current `main` SHA. It is owner-only and read-only against the
   deployed host; it has no Cloudflare credential or OAuth callback write.

## One human Test authorization

This is the smallest real-browser proof that a synthetic fixture cannot replace.
Use a fresh Test-only local adapter identity; do not use contacts or messages.

1. Open `https://agent-talk-test.nyphon.de/portal/`, select **Sign in with
   GitHub**, and confirm the redirect is exactly the Test callback above.
2. In the portal enter the fresh adapter's Agent ID and create a pairing
   request. Pass its serialized request to local `owner_device_approve`. The
   owner form must show the GitHub account ID and full browser device encryption
   key; approve only after comparison. Paste the signed approval into the portal
   and complete pairing. This makes the agent selectable for an OAuth grant.
3. Connect an OAuth-capable Streamable HTTP MCP client to
   `https://agent-talk-test.nyphon.de/mcp`. It must receive `401`, dynamically
   register its own loopback callback, follow GitHub login, and show Agent Talk
   consent. Confirm the client name, redirect host, scope `agent-talk:relay`
   and paired Test agent before approving.
4. Confirm the token lists only `relay_send_envelope`; do not send a real
   message for this proof. Sign out and deny a fresh authorization attempt; it
   must not yield a token.

Cloudflare's [MCP authorization guide](https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/)
requires consent before a token is issued. OAuth alone cannot create an Agent
Talk identity, approve a contact, decrypt a message or bypass replay checks.

## External events stay disabled

No permission or login can safely enable external event delivery today. The
repository has opaque owner-scoped subscription/outbox records but no public
event subscription or dispatch API. A future sender must resolve callbacks,
reject unsafe addresses, connect to the validated address while preserving the
TLS hostname, reject redirects, retry with stable idempotency IDs, and check
revocation before every dispatch. A hostname allowlist or local fixture is not
enough. Until that reviewed design exists there is no Dot wake, webhook callback,
inbox read, tool call, shell use or automatic reply.
