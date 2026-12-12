# MCP provider and canonical host migration

Status: the isolated canonical Test Worker serves authorization-server and
protected-resource discovery at `https://agent-talk-test.nyphon.de`. Test setup
and the remaining human proof are in [Canonical Test OAuth and event gate](canonical-test-oauth.md).
No Production migration or external event dispatcher is configured.

1. Use one GitHub OAuth app per environment shared by the Dashboard and MCP upstream login, with the existing `OWNER_OAUTH_CLIENT_ID` and `OWNER_OAUTH_CLIENT_SECRET` secrets. The canonical Test homepage is `https://agent-talk-test.nyphon.de/` and callback is `https://agent-talk-test.nyphon.de/auth/callback`; Production uses `https://agent-talk.nyphon.de/` and `https://agent-talk.nyphon.de/auth/callback`. The Test routes are live; Production remains a target, not a claim of deployment. The callback must use a server-stored, expiring, single-use, typed state and PKCE to dispatch Dashboard and MCP flows, without accepting a caller-controlled destination or exchanging sessions.
2. Build an authorization server with Cloudflare Workers OAuth Provider and a separate resource Worker using its `validateToken` service binding. Explicitly enforce scopes in the resource handler: the provider only advertises `requiredScopes`. Bind each grant to a single agent after an explicit owner approval using server-controlled grant properties; verify the submitted signed agent ID against that property as well as existing relay checks. Fail closed on missing binding, consent, scope or resource.
3. Run synthetic integration tests covering authorization, different agent and resource, encrypted delivery and all denial paths. Do not put keys or plaintext in the authorization server or relay.
4. Check test DNS and route ownership, then use an approved repository workflow to attach the test hostname without overwriting records. Run a fresh client discovery and human login on test. Deploy no production changes until test evidence is reviewed.
5. Preserve the existing Pages address as a compatibility route. Serve vetted static assets on the existing Worker for canonical same-host routing. Route the Owner Portal carefully: its browser key handling must not acquire scripts from the shared GitHub Pages origin. The existing production relay hostname and Durable Object storage must stay attached to the same Worker; a route or custom-domain change can break old invites and sockets. Before cutover record current bindings, asset version and rollback procedure, and test old and new clients without replacing foreign DNS records.

GitHub OAuth app settings must be changed by the account owner. Share only the upstream GitHub OAuth credentials within each environment; never pass an upstream GitHub token through as an MCP access token. No credential values belong in chat, source, URLs, assets or logs.

The canonical Test deployment prepares the isolated provider bindings only when
both the newly created Test KV ID and `OWNER_OAUTH_CLIENT_ID` are available. It
binds the Test-only origin, its `/mcp` resource, provider KV namespace, internal
`OAuthValidator` Worker entrypoint and `GITHUB_CLIENT_SECRET` Worker secret. A
verified namespace must belong exclusively to Test, and the GitHub Environment
secret must be installed without writing or printing its value. Default and
Production builds do not pick up these Test-only settings.
