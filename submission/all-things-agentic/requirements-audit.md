# Official requirements and winner-readiness audit

Source of truth: [official Devpost rules](https://allthingsagentichackathon.devpost.com/rules),
checked August 23, 2026.

## Stage One — pass/fail

| Requirement                           | Current evidence                                                                                | Status      |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------- |
| Newly created Aug 3–31, 2026          | ProofRunner is isolated from disclosed prior NeoMux work, but has no standalone Git history yet | **Blocked** |
| Original ownership / employer consent | MIT boundary exists; applicant ownership and employer consent are not documented                | **Blocked** |
| Gemini 3.5+                           | `GeminiMissionPlanner` uses `gemini-3.5-flash` on Vertex AI                                     | Pass        |
| Google agent framework                | `@google/genai` is a direct runtime dependency                                                  | Pass        |
| Google Cloud infrastructure           | Cloud Run, Cloud Tasks, Firestore, Cloud Build, Artifact Registry, Secret Manager               | Pass        |
| Taskmaster complete workflow          | Real GitHub event → plan → policy → lease → check → commit status                               | Pass        |
| Working hosted project                | Public `.run.app` dashboard and sanitized receipts                                              | Pass        |
| English materials                     | README, architecture, Devpost copy, and demo script are English                                 | Pass        |
| Repository URL                        | Standalone package is ready, but no submitted repository URL exists                             | **Blocked** |
| Spin-up instructions                  | Standalone README and package-local lockfile/Docker context                                     | Pass        |
| Architecture diagram                  | Mermaid diagram and trust boundaries                                                            | Pass        |
| Public ≤4-minute YouTube/Vimeo video  | Script exists; recording and upload do not                                                      | **Blocked** |
| Video shows Google Cloud backend      | Required shot list exists; capture does not                                                     | **Blocked** |

The project is not submission-complete while any Stage One blocker remains.

## Stage Two — weighted estimate

There are no winners from this event yet; claims about “matching prior winners” would be invented.
The official page currently shows more than 7,000 participants and only one $20,000 Taskmaster
winner, so the correct comparator is the published rubric and the standard visible traits of strong
technical demos: immediate problem clarity, undeniable live action, architectural depth, and polish.

| Criterion                             | Weight | Evidence now                                                                                                                                                        |                        Honest estimate |
| ------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------: |
| Innovation & Operational Utility      |     40 | Personal BYOF release handoff; agent audits other agents; zero-touch real GitHub workflow; READY and BLOCKED close the loop                                         |                                  34–37 |
| Architectural Discipline & Tech Stack |     30 | Signed intake, idempotency, Cloud Tasks, Firestore transactions, deterministic policy, leases/heartbeats/retry, host/cloud credential split, GitHub/GitLab adapters |                                  27–29 |
| Demo & Production Readiness           |     30 | Live app and public receipts are strong; no final video or standalone repo URL yet                                                                                  | 14–18 now; 26–29 after capture/publish |

**Current artifact score potential:** roughly 75–84/100, but Stage One blockers make submission
unsafe today.

**After repository, eligibility proof, and an excellent live video:** roughly 87–95/100. That is
credible finalist / track-winning territory, not a guarantee. The largest remaining uncertainty is
whether judges view release verification as sufficiently broad real-world utility without pilot
metrics.

## What changed the project from “good demo” to “competitive”

1. Removed the manual mission-ID handoff.
2. Added real signed provider interception and delivery deduplication.
3. Added asynchronous host leasing, heartbeat, expiry, three-attempt recovery, and clean checkout.
4. Closed the workflow with real GitHub/GitLab commit status writeback.
5. Added public sanitized receipts that judges can click without credentials.
6. Proved READY and BLOCKED from real GitHub push webhooks, not mocked UI state.
7. Made the package a standalone 172 KiB Cloud Build context with its own lockfile and tooling.

## Remaining actions in priority order

1. Publish a standalone repository with first commit and history inside the contest period.
2. Record one continuous real GitHub-event execution and visible Google Cloud proof in ≤4 minutes.
3. Document applicant ownership, employer consent, and exact prior-work boundary.
4. Add one honest metric if available: time spent on the manual handoff or one external pilot.
5. Upload the public video and complete the Devpost fields before August 31, 5:00 PM PT.
6. Optional bonus only after the core submission: public build article and social post with the
   required hackathon wording/hashtag.
