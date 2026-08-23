# NeoMux ProofRunner architecture

```mermaid
flowchart LR
  Event[GitHub / GitLab event] -->|HMAC or token| Webhook[Cloud Run webhook intake]
  Webhook -->|deterministic event ID| Receipts[(Firestore receipts)]
  Webhook --> Tasks[Cloud Tasks]
  Tasks --> Gemini[Gemini 3.5 Flash]
  Gemini --> Policy[DAG + role + risk policy]
  Policy --> Gate{High risk?}
  Gate -->|yes| Approval[Owner approval]
  Gate -->|no| Lease[Approved work]
  Approval --> Lease
  Host[Background host daemon] -->|atomic poll + heartbeat| Lease
  Host --> Checkout[Clean checkout + exact event SHA]
  Checkout --> Commands[Shell-free allowlisted commands]
  Commands --> Evidence[Exit code + SHA-256 + redacted preview]
  Evidence --> Verdict[READY / BLOCKED]
  Verdict --> Receipts
  Verdict -->|commit status| Provider[GitHub / GitLab]
  Receipts --> Public[Public sanitized proof URL]
  Provider --> Public
```

## Component responsibilities

| Component            | Responsibility                                                                     |
| -------------------- | ---------------------------------------------------------------------------------- |
| Cloud Run            | Verify webhooks, expose mission APIs, and enforce state transitions                |
| Cloud Tasks          | Continue planning after the initiating request or browser session ends             |
| Gemini 3.5 Flash     | Convert the release objective into an evidence-aware dependency graph              |
| Deterministic policy | Reject cycles, unknown roles, unsupported claims, and unsafe risk labels           |
| Firestore            | Persist the request, plan, policy result, lease attempts, evidence, and verdict    |
| Background host      | Fetch the event ref, verify the SHA, enforce command allowlists, and run checks    |
| Provider adapter     | Publish pending/success/failure to GitHub or GitLab without cloud-held credentials |

## Trust boundaries

1. Source and GitHub/GitLab status credentials remain on the registered host.
2. Gemini sees the repository label, SHA, goal, constraints, and command names—not source or tokens.
3. GitHub uses HMAC-SHA256 verification; GitLab uses a timing-safe token comparison.
4. Provider delivery IDs map to deterministic UUIDs, so webhook retries cannot duplicate work.
5. Firestore transactions allow one host to lease a mission at a time.
6. Heartbeats extend live leases; expired leases are reclaimed and stop after three attempts.
7. Dirty repositories are rejected; clean-tree and exact-SHA state are checked around every command.
8. Commands are exact executable/argument arrays matched against a host-local allowlist.
9. Completion requires evidence for every approved command and the exact approved SHA.
10. Public receipts omit requester, goal, constraints, and output previews.

## Taskmaster alignment

- **Intercepts automatically:** signed provider events create missions without a prompt.
- **Works across sessions:** Cloud Tasks, Firestore, and a polling host daemon own the lifecycle.
- **Plans and acts:** Gemini creates a multi-step DAG; the host checks out and verifies the commit.
- **Handles failure:** BLOCKED is a valid evidence-backed result; lease loss retries then fails visibly.
- **Closes the loop:** the verdict is written back to the exact source-control commit.

## Contest-period boundary

NeoMux Desktop predates the hackathon and is only an optional local repository shell. The
standalone Cloud Run service, Gemini planner, policy engine, signed webhook intake, lease protocol,
background host, GitHub/GitLab writeback, public proof receipt, and dashboard are contest-period
ProofRunner work.
