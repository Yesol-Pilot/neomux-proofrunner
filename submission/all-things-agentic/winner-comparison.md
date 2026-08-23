# Winner-level comparison

This comparison uses official Google Cloud winner announcements, not invented winners or star counts:

- [2025 ADK Hackathon winners](https://cloud.google.com/blog/products/ai-machine-learning/adk-hackathon-results-winners-and-highlights)
- [2026 Gemini Live Agent Challenge winners](https://cloud.google.com/blog/topics/developers-practitioners/winners-and-highlights-of-the-gemini-live-agent-challenge)

## What strong winners consistently demonstrate

| Official example | Visible winning trait | ProofRunner response |
| --- | --- | --- |
| SalesShortcut, 2025 grand prize | A complete business workflow spanning research through outreach | Complete release workflow from provider event through durable verdict writeback |
| GreenOps, 2025 APAC winner | Continuous audit tied to a concrete operational outcome | Event-driven release audit with READY/BLOCKED outcomes and immutable evidence |
| Particle Physics Agent, honorable mention | Model output constrained by real validation rules | Gemini DAG is structurally and deterministically validated before execution |
| TradeSageAI, honorable mention | Credible Google Cloud architecture around a consequential decision | Cloud Run, Tasks, Firestore, Vertex AI, Secret Manager, and host isolation |
| ORION, 2026 grand prize | Immediate domain friction and an unmistakable live action | “Agent that audits other agents” hook plus visible GitHub status mutation |
| Moonwalk and Call My Parts, 2026 winners/honorees | The agent completes an external workflow instead of returning text | Signed webhook interception, unattended host execution, provider API writeback |
| JohnKeats.AI, architecture winner | Technical precision paired with a focused experience | Small provider adapters, explicit state machine, bounded leases/retries, public receipt |

## Where ProofRunner is stronger

- The result is independently inspectable after the demo: commit, commands, exit codes, hashes,
  attempt number, provider status, and public receipt remain linked.
- Failure is first-class. A BLOCKED release is useful work, while infrastructure failure has a
  separate bounded recovery path.
- The trust boundary is explicit: cloud planning credentials, host execution credentials, provider
  credentials, public evidence, and unsupported host attestation claims are separated.
- The entry proves automatic interception instead of relying on a polished chat interaction.

## Where ProofRunner is weaker

- Winner examples often have instantly legible human or business impact. ProofRunner has no external
  pilot metric yet, so the video must explain the personal release-handoff friction in one sentence.
- The product is visually less dramatic than voice, robotics, or 3D systems. The GitHub status
  changing from pending to green/red must be the visual payoff.
- The architecture can look like CI unless Gemini’s evidence-aware DAG, policy rejection boundary,
  cross-session state, and failure recovery are shown clearly.
- No video or user metric means the project is not currently winner-complete, despite strong
  implementation evidence.

## Competitive bar for the final video

1. Show a real provider event without creating a mission manually.
2. Keep event-to-verdict execution continuous and unedited.
3. Keep one delivery ID, commit SHA, mission ID, and status context visible across the workflow.
4. Show Gemini/Vertex AI and at least one durable state transition in Google Cloud.
5. End on both READY and BLOCKED receipts, not architecture slides.
6. State the prior-work boundary and the absent pilot metric honestly.

Meeting this bar supports a credible finalist or track-winning claim. It cannot guarantee placement;
the official rubric, judges, competing field, and applicant eligibility remain controlling.
