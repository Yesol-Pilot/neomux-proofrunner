# Demo capture runbook

## One-time preflight

1. Publish the standalone repository, deploy policies for its canonical `owner/repo`, then prepare
   the clean capture checkout:

   ```powershell
   git clone https://github.com/Yesol-Pilot/neomux-proofrunner.git proofrunner-demo
   Set-Location proofrunner-demo
   pnpm install --frozen-lockfile
   pnpm test
   pnpm build
   pnpm lint
   pnpm format:check
   ```

2. Give the demo GitHub account temporary hook-management scope:

   ```powershell
   gh auth refresh -h github.com -s admin:repo_hook
   ```

3. Confirm `gh auth status --active -h github.com --json hosts` lists `admin:repo_hook`.
4. Open these browser tabs, with personal navigation and notifications hidden:
   - repository commit status
   - GitHub webhook deliveries
   - public ProofRunner dashboard
   - Cloud Run revision
   - Cloud Tasks queue
   - Vertex AI request/log proof
   - Firestore mission collection
   - Cloud Build `78be5f71-7c87-4665-83fc-c6ff19b1ba5f`
5. Use a clean dedicated clone for the host. Never show `.env`, Secret Manager values, shell history,
   email, local user paths, billing data, or OAuth screens.

## Live command

The script creates a temporary real GitHub push webhook, starts the background host, creates READY
and BLOCKED branches at the current SHA, waits for GitHub status writeback, and removes the webhook
and branches in `finally`.

```powershell
$env:GOOGLE_CLOUD_PROJECT = "PROJECT_ID"
$env:GOOGLE_CLOUD_REGION = "us-central1"
$env:GITHUB_REPOSITORY = "Yesol-Pilot/neomux-proofrunner"
$env:PROOFRUNNER_SYNTHETIC_WEBHOOK = $null
pnpm prove:live
```

Do not set `PROOFRUNNER_SYNTHETIC_WEBHOOK` during the recorded demo. That mode is only a local
integration fallback and must never be presented as a provider-originated event.

## Automated Windows capture

Playwright records a privacy-isolated browser stage, then FFmpeg converts it to H.264. No desktop,
notification, browser profile, token field, or unrelated application can enter the frame. The stage
switches from architecture to a live-running state and renders READY/BLOCKED cards only after the
real workflow output confirms both GitHub status writebacks.

```powershell
$env:PROOFRUNNER_DEMO_SECONDS = "239"
pnpm record:demo
```

The isolated path intentionally creates silent video; upload the English SRT or use the captioned
MP4. The script refuses synthetic webhook mode and never overwrites an existing video. It also
refuses a dirty checkout, a repository/target mismatch, missing build output, or a GitHub token
without `admin:repo_hook`.

## Recording sequence

1. The stage opens on the product claim and five-part provider loop.
2. It changes to `REAL GITHUB WEBHOOK PROOF RUNNING` when `prove:live` starts.
3. Keep the event-to-verdict execution continuous and unedited.
4. The result screen must contain two distinct mission IDs, GitHub status IDs, the exact common
   commit SHA, and success/failure writeback states.
5. End with the public receipt host visible and enough time to read both verdict cards.

## Post-capture verification

- Confirm the final video is ≤4:00, public on YouTube/Vimeo, and has English narration/captions.
- Upload `demo-captions.srt`, then watch once with captions enabled to verify timing and names.
- Confirm temporary `proofrunner-ready` / `proofrunner-blocked` branches and demo hook are absent.
- Confirm every URL shown remains public through October 1, 2026.
- Watch once with audio off: the visible state changes alone should prove execution.
