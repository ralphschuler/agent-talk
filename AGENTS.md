# Delivery and promotion policy

## Current state

`main` is Production. The legacy workflows deploy reviewed `main` to the protected canonical Test and Production targets; Production is a manual workflow dispatch with the explicit `DEPLOY_PRODUCTION` input, not a GitHub Release. This remains unchanged. No shared Dev environment, isolated feature Worker, or additional credential is assumed to exist.

## Target flow (requires later platform setup)

1. Develop each feature on `feature/*` and run CI without protected environment secrets. A feature preview requires an isolated Dev Worker, Durable Object/KV data, hostname, and least-privilege Dev credential; it must not share canonical Test or Production data, OAuth client, secrets, hostname, or bindings.
2. Select commits explicitly with `git cherry-pick -x <source-sha>` into a shared Dev test integration. Record source SHAs, required dependencies, conflicts, and run CI on the resulting SHA. Do not wholesale merge a Dev branch.
3. Build a release candidate from the verified running Production baseline, not from Dev. Cherry-pick the selected, shared-Dev-verified features and their required dependencies; account for divergence and deployed hotfixes. Retest that exact combination.
4. Open a PR from the reviewed release candidate into `main`. After merge and required checks, use the existing explicit manual Production workflow. Do not create or imply a separate production branch or a GitHub Release.

Never bulk-merge unrelated feature branches to a release candidate or `main`. Do not expose protected OAuth or production secrets to pull-request code. Canonical Test remains owner-only and runs from exact current `main`; Production retains its existing explicit confirmation and Test-success requirement until a separately reviewed migration changes those protections. The canonical KV preflight can read an existing namespace and marker, but a successful read cannot prove first-time namespace creation/write authority.
