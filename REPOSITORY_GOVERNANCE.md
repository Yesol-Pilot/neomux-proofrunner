# Repository Governance Contract

Policy ID: `ng-repo-governance/1.0.0`
Last reviewed: 2026-08-27

## Identity

- Repository: `Yesol-Pilot/neomux-proofrunner`
- Lifecycle class: `verification-tooling`
- Current owner: `Yesol-Pilot`
- Intended owner: `NeoGenesisAI`
- Canonical branch: `main`
- Visibility: `public`
- Production status: `UNKNOWN`
- Transfer state: `REQUIRED`

`UNKNOWN` means not independently verified and must never be reported as PASS.

## Purpose and current risk

NeoMux ProofRunner is a public company verification tool. A verifier is part of the trust boundary and must be harder to fool than the system it judges.

- Active consumers, supported evidence schemas, trust roots, sandboxing, release identity, and compatibility remain `UNKNOWN`.
- The tool must not trust caller-authored PASS fields, mutable paths, uncommitted worktrees, self-review claims, or evidence from a different commit.
- Input parsing, path handling, symlinks, duplicate JSON keys, Unicode aliases, time-of-check/time-of-use, large outputs, and process timeouts are hostile surfaces.
- Public examples and fixtures must contain no real credentials, private paths, or sensitive user evidence.

## Required remediation

- [ ] Document trust model, accepted schemas, canonicalization, exact-object rules, actor independence, exit codes, limits, and consumers.
- [ ] Run full-history secret, dependency, license, fixture, and supply-chain audits.
- [ ] Add hostile parser, duplicate and unknown field, Unicode, path traversal, symlink, gitlink, stale commit, dirty tree, evidence replay, TOCTOU, timeout, output-size, redaction, and deterministic reproduction tests.
- [ ] Pin third-party Actions and verifier dependencies to immutable versions or digests.
- [ ] Separate proof producer, verifier implementation, hostile reviewer, release signer, and consumer approval roles.
- [ ] Transfer the repository to `NeoGenesisAI` while preserving public consumers and redirects.

## Pull-request and branch rules

- One task, one branch, one isolated worktree.
- Draft inactivity limit: 14 days; maximum stack depth: 3.
- Ready WIP limit: 5; Draft WIP limit: 10.
- PRs declare trust, schema, parser, path, actor, consumer compatibility, migration, and rollback impact.
- Review conversations resolve before squash merge.
- `main` is not force-pushed or deleted.

## Exit criteria

The repository becomes `TRANSFERRED_COMPLIANT` only when organization ownership, explicit trust model, hostile exact-object tests, independent verification, public fixture safety, immutable dependencies, consumer compatibility, and rollback are proven.

The presence of this file alone is not compliance.
