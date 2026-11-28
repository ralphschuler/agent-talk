# Delivery and promotion policy

## Current state

The legacy workflows deploy only reviewed `main` to the protected canonical Test and Production targets. This remains unchanged. No Dev environment, release branch, isolated feature Worker, or additional credential is assumed to exist.

## Target flow (requires later platform setup)

1. Develop each feature on `feature/*` and run CI without protected environment secrets.
2. Deploy a feature preview only after a maintainer provisions isolated Dev Worker, Durable Object/KV data, hostname, and least-privilege Dev credential. A preview must not share canonical Test or Production data, OAuth client, secrets, hostname, or bindings.
3. Promote selected commits with `git cherry-pick -x <source-sha>` onto a protected Dev release ref through a promotion PR. Record the source SHA, resolve conflicts explicitly, and run CI on the resulting SHA.
4. Promote the reviewed Dev release with another `git cherry-pick -x` onto a protected Production release ref through a promotion PR. Run CI and required environment checks on that resulting SHA before any release workflow is manually dispatched.

Never bulk-merge unrelated feature branches to a release ref. Do not expose protected OAuth or production secrets to pull-request code. Canonical Test remains owner-only and main-only; Production retains its existing explicit confirmation and Test-success requirement until a separately reviewed migration changes those protections.
