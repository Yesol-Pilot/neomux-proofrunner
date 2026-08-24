# Devpost submission draft

## ProofRunner — the agent that audits other agents

Track: **Taskmaster**

Coding agents say “tests passed.” ProofRunner turns that claim into a commit status backed by
execution evidence. A signed GitHub or GitLab event starts an unattended release audit: Gemini plans
it, deterministic policy constrains it, a leased host checks out the exact SHA, and READY or BLOCKED
returns to the originating commit.

Live app: **https://proofrunner-u4sdedturq-uc.a.run.app/**

Source: **https://github.com/Yesol-Pilot/neomux-proofrunner**

## Why I built it — my friction

While building NeoMux with coding agents across worktrees and terminal sessions, I kept repeating the
same release chore after an agent said it was done: find the exact SHA, determine which checks were
actually run, rerun them, interpret failures, and leave a result for the next session. ProofRunner
automates that personal handoff problem. Its twist is that one agent does not write more code—it
audits the claims made by other agents.

## The problem

An AI coding session can produce code quickly, but its final prose is not release evidence. A
reviewer still has to identify the tested commit, rerun the right commands, interpret failures, and
leave a durable result where the team works. That repeated verification is slow and easy to lose
across terminals, chat sessions, and handoffs.

ProofRunner makes one high-value decision reproducible: **is this exact commit ready under the
repository owner's approved checks?**

## What it does

1. Verifies a GitHub HMAC or GitLab webhook token and maps the delivery ID to an idempotent mission.
2. Uses Gemini 3.5 Flash to create an evidence-aware, dependency-ordered audit plan.
3. Applies deterministic policy to reject cycles, unknown roles, unsupported capabilities, and
   unsafe model risk labels.
4. Persists the lifecycle in Firestore and continues planning through Cloud Tasks.
5. Lets a background host atomically lease approved work, heartbeat it, and recover expired leases.
6. Rejects dirty checkouts and revalidates the clean tree and exact event SHA around every command.
7. Runs only host-allowlisted executable/argument arrays without a shell.
8. Produces READY only when every approved command has matching zero-exit evidence; otherwise it
   produces BLOCKED.
9. Writes pending/success/failure to the source GitHub or GitLab commit using host-only credentials.
10. Publishes a sanitized proof URL without requester data or command output previews.

After repository policy and the host daemon are configured, the release event requires **zero human
steps** unless deterministic policy identifies a high-risk action.

## Verified live evidence — August 23, 2026

- Cloud Build: `78be5f71-7c87-4665-83fc-c6ff19b1ba5f` (standalone package context).
- Cloud Run revision: `proofrunner-00025-ltv`, serving 100% of traffic in `us-central1`.
- Deployed image tag matches public source commit `4db93fb42ce6a8421c62bbb33ba47450a1e0de55`.
- [Real GitHub-event READY receipt](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=2b58c300-48aa-5887-8727-11e1918d83b2):
  one lease attempt, exit code 0, SHA-256 evidence, GitHub `success`.
- [Real GitHub-event BLOCKED receipt](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=4323dd14-9e33-56cc-90e3-d315b53a76a1):
  one lease attempt, exit code 1, SHA-256 evidence, GitHub `failure`.
- [Full release-check READY receipt](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=3aa4a1c5-3297-5417-8bcc-49ce091f131e):
  23 tests, TypeScript build, and lint all pass with three distinct output hashes.
- [Full release-check BLOCKED receipt](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=d9b3c974-1d99-5d9e-81f8-92e1629e1e70):
  23 tests pass, the approved blocker fixture exits 1, and GitHub receives `failure`.
- Both target commit `bba064fafd204956fa4a7f7b2f52033c887525b0`.
- GitHub contexts `proofrunner/live-ready` and `proofrunner/live-blocked` link back to those receipts.
- Eight test files / 25 tests, TypeScript build, Oxlint, and Oxfmt pass locally.
- Mission creation to recorded GitHub writeback took 12.36 seconds for READY and 14.52 seconds for
  BLOCKED. These are transparent live-run measurements, not a customer time-saving benchmark.

## How we used Google technology

- **Gemini 3.5 Flash via the Google GenAI SDK on Vertex AI:** creates the bounded mission DAG and
  expected evidence plan.
- **Cloud Run:** hosts signed event intake, policy-controlled APIs, dashboard, and public proof.
- **Cloud Tasks:** makes planning asynchronous and independent of a user session.
- **Firestore transactions:** provide durable receipts, optimistic state transitions, and atomic
  host leasing.
- **Cloud Build + Artifact Registry:** build and retain the standalone deployment image.
- **Secret Manager:** provides separate API, owner, host, internal-task, and webhook boundaries to a
  least-privilege runtime service account.

## Architectural decisions

**Gemini plans; code authorizes.** Model output never becomes permission by itself. Zod validates the
shape, and deterministic code validates graph integrity, roles, unsupported claims, and risk.

**Cloud coordinates; the host holds authority.** Source, local filesystem access, and provider
status tokens never enter the cloud control plane.

**Failure is evidence, not an agent failure.** A failed approved check creates a successful audit
mission with a BLOCKED verdict. Infrastructure loss instead expires a lease, retries at most three
times, and becomes an explicit failed receipt.

## Challenges

Vertex AI rejected a nested enum-array response schema, so the planner combines explicit structured
instructions, tolerant normalization, retry, and final deterministic validation. Windows package
manager shims also require explicit `cmd.exe` invocation while normal commands stay shell-free.
Finally, webhook retries and crashed hosts forced us to separate idempotent event identity from
time-bound execution leases.

## Prior-work disclosure

NeoMux Desktop predates the hackathon and may appear only as the local repository environment in
the demo. **ProofRunner is the contest-period work:** the standalone service, Gemini planner,
deterministic policy, webhook intake, host leasing and recovery, background execution, provider
writeback, public evidence receipt, deployment, and dashboard. Judging claims apply to ProofRunner,
not to pre-existing NeoMux features.

## What is next

- Workload identity and hardware-backed host attestation
- GitHub App and GitLab OAuth installation flows instead of host PATs
- Organization policy packs, retention controls, and signed evidence bundles
- Real pilot measurement of reviewer time saved and false READY prevention

## Final submission checklist

- [x] Hosted Google Cloud app
- [x] Gemini through Google GenAI SDK on Vertex AI
- [x] Signed automatic event interception
- [x] Cross-session unattended execution
- [x] Real GitHub READY and BLOCKED writeback
- [x] Architecture and setup documentation
- [x] Standalone Docker/Cloud Build boundary
- [x] Publish the standalone repository
- [ ] Record and upload the ≤4-minute English demo
- [ ] Complete and privately retain `eligibility-attestation.md`
- [ ] Submit by August 31, 2026, 5:00 PM PDT
