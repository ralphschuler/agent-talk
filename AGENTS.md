# Delivery and promotion policy

## Current state

`main` is Production. The legacy workflows deploy reviewed `main` to the protected canonical Test and Production targets; Production is a manual workflow dispatch with the explicit `DEPLOY_PRODUCTION` input, not a GitHub Release. This remains unchanged. No shared Dev environment, isolated feature Worker, or additional credential is assumed to exist.

## Target flow (requires later platform setup)

1. Develop each feature on `feature/*` and run CI without protected environment secrets. A feature preview requires an isolated Dev Worker, Durable Object/KV data, hostname, and least-privilege Dev credential; it must not share canonical Test or Production data, OAuth client, secrets, hostname, or bindings.
2. Select commits explicitly with `git cherry-pick -x <source-sha>` into a shared Dev test integration. Record source SHAs, required dependencies, conflicts, and run CI on the resulting SHA. Do not wholesale merge a Dev branch.
3. Build a release candidate from the verified running Production baseline, not from Dev. Cherry-pick the selected, shared-Dev-verified features and their required dependencies; account for divergence and deployed hotfixes. Retest that exact combination.
4. Open a PR from the reviewed release candidate into `main`. After merge and required checks, use the existing explicit manual Production workflow. Do not create or imply a separate production branch or a GitHub Release.

Never bulk-merge unrelated feature branches to a release candidate or `main`. Do not expose protected OAuth or production secrets to pull-request code. Canonical Test remains owner-only and runs from exact current `main`; Production retains its existing explicit confirmation and Test-success requirement until a separately reviewed migration changes those protections. The canonical KV preflight can read an existing namespace and marker, but a successful read cannot prove first-time namespace creation/write authority.


## Preview lane one-time setup

The owner-manual `Deploy isolated Dev preview` workflow is inert until GitHub environment `dev-preview` exists. It requires `CLOUDFLARE_PREVIEW_ACCOUNT_ID` and `CLOUDFLARE_PREVIEW_API_TOKEN` from a **separate Cloudflare account dedicated to previews**, never the account containing Test or Production. The token needs only the preview account's Workers deployment permissions; do not add KV, OAuth, DNS, custom-domain, Test, or Production access. Optional OAuth is intentionally disabled in preview artifacts.

Ordinary unprivileged pull-request CI builds the feature artifact with no environment, Cloudflare credential, or shared npm cache. The owner workflow accepts only the ID of a successful same-repository pull-request Verify run whose head SHA matches the requested feature SHA. Its trusted deployment job checks out `main`, validates the downloaded artifact's Worker name, fresh Durable Object bindings, release SHA, and absence of OAuth/routes, then uploads the prebuilt artifact. It never executes feature scripts or imports feature configuration with the preview credential. The preview gets no canonical hostname; any workers.dev address is a preview-only endpoint. Provisioning the separate account/environment is a future operator action, not part of this PR.
