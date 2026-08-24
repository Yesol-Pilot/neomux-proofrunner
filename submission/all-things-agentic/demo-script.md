# Four-minute English demo script

## 0:00–0:20 — Hook

Visual: an AI coding agent says “tests passed,” then cut to a GitHub commit with no durable proof.

> Coding agents produce claims. Release teams need evidence. ProofRunner is the agent that audits
> other agents and writes the verdict back to the exact commit.

## 0:20–0:45 — One-screen architecture

Visual: animate GitHub → Cloud Run → Cloud Tasks → Gemini → policy → leased host → GitHub.

> A signed repository event starts the workflow. Gemini 3.5 Flash creates the audit DAG, but
> deterministic code—not the model—authorizes roles, dependencies, and risk. Firestore and Cloud
> Tasks keep the mission alive across sessions.

On screen: “NeoMux Desktop: prior work / ProofRunner pipeline: hackathon-period work.”

## 0:45–1:15 — Real automatic interception

Visual: show no open ProofRunner browser. Start the background host once, then create the
`proofrunner-ready` branch at the demo SHA in GitHub. Show the GitHub webhook delivery returning
`202`.

> This is a real GitHub push webhook, HMAC-verified by Cloud Run. I do not paste a commit, create a
> mission, or copy an ID. The delivery ID becomes an idempotent mission automatically.

## 1:15–1:55 — Gemini plan plus deterministic control

Visual: open the public receipt as it progresses. Show the Gemini-generated commit-check,
verification, and verdict DAG; beside it show DAG validation, role allowlist, and risk policy.

> Gemini decomposes the release audit into evidence-aware steps. Zod validates structure, and
> deterministic policy rejects cycles, unknown agents, unsupported capabilities, or unsafe risk
> labels before anything can execute.

## 1:55–2:35 — Unattended host action

Visual: host log claims the mission without an ID; show attempt 1, exact SHA, allowlisted command,
exit code 0, and output SHA-256.

> The daemon atomically leases approved work. It fetches the event ref only in a clean registered
> checkout, verifies the exact SHA, and runs an exact executable-and-arguments allowlist without a
> shell. Heartbeats keep the lease alive; a crashed host can be retried, but never forever.

## 2:35–3:05 — Close the GitHub loop

Visual: GitHub context `proofrunner/live-ready` turns green. Click its target URL to open the public
READY receipt.

> READY exists only because every approved command has matching zero-exit evidence. Provider
> credentials stayed on the host. The public receipt keeps hashes and exit codes but removes
> requester data and output previews.

## 3:05–3:35 — BLOCKED is useful work

Visual: the same uninterrupted script creates `proofrunner-blocked`; GitHub context turns red. Open
the BLOCKED receipt and highlight exit code 1.

> A failed check is not a failed agent mission. It is a successful audit with a BLOCKED verdict.
> Infrastructure failure is different: leases expire, retry up to three times, then end visibly as
> failed.

## 3:35–3:58 — Cloud proof and close

Visual: quick cuts of Cloud Run revision, Cloud Tasks execution, Vertex AI Gemini request,
Firestore receipt, and Cloud Build ID `78be5f71-7c87-4665-83fc-c6ff19b1ba5f`.

> ProofRunner turns one repository event into one reproducible release decision: this commit, these
> checks, this evidence—without waiting for a human session. In the two provider-originated proof
> runs against the standalone repository, GitHub writeback was recorded in 47.84 and 29.59 seconds.

End card: live URL, repository URL, Taskmaster track.

## Capture checklist

- [ ] 1080p or higher and under 4:00; target 3:50
- [ ] English narration and captions
- [ ] Real GitHub webhook delivery, not only a manual API request
- [ ] Gemini 3.5 Flash / Vertex AI and Google Cloud services visible
- [ ] READY and BLOCKED GitHub statuses link to public receipts
- [ ] Prior NeoMux work and contest-period ProofRunner work visibly separated
- [ ] No token, secret value, email address, local user path, or private output
- [ ] Keep event-to-verdict execution continuous and unedited
