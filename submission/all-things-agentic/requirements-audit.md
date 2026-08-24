# Official requirements and winner-readiness audit

Source of truth: [official Devpost rules](https://allthingsagentichackathon.devpost.com/rules),
checked August 24, 2026.

## Eligibility and entry audit

`Applicant action` means the repository cannot prove the fact; the applicant must verify it before
submitting. A checked technical artifact cannot substitute for a personal eligibility attestation.

| Official requirement                                                               | Authoritative evidence                                          | Status               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------- |
| Age of majority; permitted residence; no sanctions/export restriction              | Private `eligibility-attestation.md` checklist                  | **Applicant action** |
| Not affiliated with a contest entity, government agency, or disqualifying conflict | Private eligibility checklist                                   | **Applicant action** |
| Employer knows and consents if entry is within employment scope                    | Private written approval reference in eligibility checklist     | **Applicant action** |
| Internet access as of August 3                                                     | Live deployment and contest-period GitHub commits               | Pass                 |
| Devpost account, contest registration, and acceptance of binding rules             | Devpost account/submission page                                 | **Applicant action** |
| Submit during Aug 3, 9:00 AM–Aug 31, 5:00 PM PT                                    | Contest-period commits exist; final Devpost submission does not | **Blocked**          |
| Individual/team identity and representative are complete                           | Devpost team fields                                             | **Applicant action** |
| No prohibited sponsor financial/preferential support                               | Private eligibility checklist                                   | **Applicant action** |

## Project and submission audit

| Official requirement                                                               | Current evidence                                                                             | Status               |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------- |
| Gemini 3.5+ through Gemini API or Vertex AI                                        | `GeminiMissionPlanner`; deployed `gemini-3.5-flash` policy                                   | Pass                 |
| Google agent framework                                                             | Direct `@google/genai` runtime dependency                                                    | Pass                 |
| Google Cloud infrastructure                                                        | Cloud Run, Cloud Tasks, Firestore, Cloud Build, Artifact Registry, Secret Manager            | Pass                 |
| Taskmaster intercepts and completes a background workflow without humans           | Real GitHub push → mission → Gemini → policy → lease → checks → status receipts              | Pass                 |
| Runs consistently as depicted                                                      | Clean public clone: 25 tests, build, lint, format; real READY/BLOCKED                        | Pass                 |
| Newly created during submission period                                             | Public bootstrap and complete-source commits dated August 23                                 | Pass                 |
| All pre-existing work disclosed                                                    | README, architecture, demo, and Devpost copy separate NeoMux from ProofRunner                | Pass                 |
| Original ownership and employer authorization                                      | Public boundary plus unsigned private attestation template                                   | **Blocked**          |
| Third-party APIs/data used under applicable terms                                  | MIT license and notices exist; applicant must confirm account/API authorization              | **Applicant action** |
| Free judge access through October 1                                                | Public repository, `.run.app`, and sanitized receipts; retention must be monitored           | Pass                 |
| English application and materials                                                  | English README, UI, setup, architecture, Devpost copy, and script                            | Pass                 |
| Unique from any other entrant submission                                           | No duplicate is documented; applicant must confirm Devpost portfolio                         | **Applicant action** |
| Complete English project description                                               | `devpost-submission.md` covers features, stack, data, challenges, and learnings              | Pass                 |
| Repository URL                                                                     | Public `Yesol-Pilot/neomux-proofrunner`                                                      | Pass                 |
| Reproducible spin-up instructions                                                  | Fresh public Windows clone passed install, tests, build, lint, and format                    | Pass                 |
| Architecture diagram                                                               | Mermaid system and trust-boundary diagram                                                    | Pass                 |
| Public YouTube/Vimeo demo                                                          | No uploaded video URL                                                                        | **Blocked**          |
| Demo explains problem, value, and live action                                      | Verified 152.24-second render shows architecture, a continuous real run, and two verdicts    | Pass                 |
| Demo visibly proves Google Cloud backend                                           | Stage names the live stack and renders process evidence; no Cloud Console shot               | Partial              |
| Demo is no longer than four minutes                                                | `ffprobe` measured the final render at 152.24 seconds                                        | Pass                 |
| Demo is English or subtitled                                                       | English captions are burned in and retained as a separate SRT                                | Pass                 |
| Video/content complies with legal, safety, trademark, and advertising restrictions | Isolated browser recording excludes desktop/private data; applicant must review final render | **Applicant action** |
| Required Devpost fields and Taskmaster category selected                           | Draft exists; submission form is not complete                                                | **Blocked**          |

## Stage One — pass/fail

| Requirement                           | Current evidence                                                                                  | Status      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------- |
| Newly created Aug 3–31, 2026          | Public history starts at `3f6db7f4`; complete source is in `dc593ee8`, both during the period     | Pass        |
| Original ownership / employer consent | Exact prior-work boundary is public; applicant must retain a signed personal/employer attestation | **Blocked** |
| Gemini 3.5+                           | `GeminiMissionPlanner` uses `gemini-3.5-flash` on Vertex AI                                       | Pass        |
| Google agent framework                | `@google/genai` is a direct runtime dependency                                                    | Pass        |
| Google Cloud infrastructure           | Cloud Run, Cloud Tasks, Firestore, Cloud Build, Artifact Registry, Secret Manager                 | Pass        |
| Taskmaster complete workflow          | Real GitHub event → plan → policy → lease → check → commit status                                 | Pass        |
| Working hosted project                | Public `.run.app` dashboard and sanitized receipts                                                | Pass        |
| English materials                     | README, architecture, Devpost copy, and demo script are English                                   | Pass        |
| Repository URL                        | https://github.com/Yesol-Pilot/neomux-proofrunner                                                 | Pass        |
| Spin-up instructions                  | Standalone README and package-local lockfile/Docker context                                       | Pass        |
| Architecture diagram                  | Mermaid diagram and trust boundaries                                                              | Pass        |
| Public ≤4-minute YouTube/Vimeo video  | Verified 152.24-second captioned MP4 exists locally; public upload does not                       | **Blocked** |
| Video shows Google Cloud backend      | Live stage identifies Gemini, Cloud Run, Tasks, and Firestore; no console footage                 | Partial     |

The project is not submission-complete while any Stage One blocker remains.

## Stage Two — weighted estimate

There are no winners from this event yet; claims about “matching prior winners” would be invented.
The official page currently shows more than 7,000 participants and only one $20,000 Taskmaster
winner, so the correct comparator is the published rubric and the standard visible traits of strong
technical demos: immediate problem clarity, undeniable live action, architectural depth, and polish.
`winner-comparison.md` separately compares ProofRunner with officially announced 2025–2026 Google
Cloud agent-hackathon winners.

| Criterion                             | Weight | Evidence now                                                                                                                                                        |                      Honest estimate |
| ------------------------------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----------------------------------: |
| Innovation & Operational Utility      |     40 | Personal BYOF release handoff; agent audits other agents; zero-touch real GitHub workflow; READY and BLOCKED close the loop                                         |                                34–37 |
| Architectural Discipline & Tech Stack |     30 | Signed intake, idempotency, Cloud Tasks, Firestore transactions, deterministic policy, leases/heartbeats/retry, host/cloud credential split, GitHub/GitLab adapters |                                27–29 |
| Demo & Production Readiness           |     30 | A private-data-safe 152-second live proof now exists; public upload and a direct Cloud Console shot remain                                                          | 24–27 now; 26–29 after upload/review |

**Current artifact score potential:** roughly 85–93/100, but Stage One blockers make submission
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
7. Made the package a standalone 188 KiB Cloud Build context with its own lockfile and tooling.

## Remaining actions in priority order

1. Upload the verified captioned MP4 publicly and paste the URL into Devpost.
2. Complete and retain the applicant ownership/employer-consent attestation.
3. Complete every Devpost field and submit before August 31, 5:00 PM PT.
4. Optional bonus only after the core submission: public build article and social post with the
   required hackathon wording/hashtag.
