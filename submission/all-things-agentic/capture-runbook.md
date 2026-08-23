# Demo capture runbook

## One-time preflight

1. Publish the standalone repository and deploy policies that name its canonical `owner/repo`.
2. Give the demo GitHub account temporary hook-management scope:

   ```powershell
   gh auth refresh -h github.com -s admin:repo_hook
   ```

3. Build locally and verify `pnpm test`, `pnpm build`, `pnpm lint`, and `pnpm format:check`.
4. Open these browser tabs, with personal navigation and notifications hidden:
   - repository commit status
   - GitHub webhook deliveries
   - public ProofRunner dashboard
   - Cloud Run revision
   - Cloud Tasks queue
   - Vertex AI request/log proof
   - Firestore mission collection
   - Cloud Build `f8da0375-a14c-4355-93a5-f908b112058e`
5. Use a clean dedicated clone for the host. Never show `.env`, Secret Manager values, shell history,
   email, local user paths, billing data, or OAuth screens.

## Live command

The script creates a temporary real GitHub push webhook, starts the background host, creates READY
and BLOCKED branches at the current SHA, waits for GitHub status writeback, and removes the webhook
and branches in `finally`.

```powershell
$env:GOOGLE_CLOUD_PROJECT = "PROJECT_ID"
$env:GOOGLE_CLOUD_REGION = "us-central1"
$env:GITHUB_REPOSITORY = "OWNER/STANDALONE_REPOSITORY"
pnpm prove:live
```

Do not set `PROOFRUNNER_SYNTHETIC_WEBHOOK` during the recorded demo. That mode is only a local
integration fallback and must never be presented as a provider-originated event.

## Recording sequence

1. Start recording on the problem slide, not a terminal.
2. Show the architecture for no more than 25 seconds.
3. Run the command and immediately move to GitHub webhook delivery.
4. Show one continuous chain of changing evidence: delivery `202`, Firestore state, host lease,
   command logs, GitHub status, public receipt.
5. Cut waiting time only. Keep identifiers consistent so the edit cannot look like a mocked flow.
6. Use the existing full release-check READY and BLOCKED receipts as backup tabs.
7. End at 3:50 with live URL, repository URL, and Taskmaster label.

## Post-capture verification

- Confirm the final video is ≤4:00, public on YouTube/Vimeo, and has English narration/captions.
- Confirm temporary `proofrunner-ready` / `proofrunner-blocked` branches and demo hook are absent.
- Confirm every URL shown remains public through October 1, 2026.
- Watch once with audio off: the visible state changes alone should prove execution.
