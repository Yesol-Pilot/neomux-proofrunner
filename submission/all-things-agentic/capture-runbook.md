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

FFmpeg is used directly so capture does not depend on OBS configuration. The recorder enforces a
239-second ceiling, starts the real provider workflow after a five-second pre-roll, preserves an
eight-second cloud-proof outro, and writes an H.264 MP4 under `demo-captures/`.

```powershell
$env:PROOFRUNNER_DEMO_AUDIO_DEVICE = "MICROPHONE_NAME"
$env:PROOFRUNNER_DEMO_SECONDS = "239"
pnpm record:demo
```

List Windows recording devices with
`ffmpeg -hide_banner -list_devices true -f dshow -i dummy`. Omit the audio variable only when
recording narration separately. The capture script refuses synthetic webhook mode and never
overwrites an existing video. It also refuses a dirty checkout, a repository/target mismatch,
missing build output, or a GitHub token without `admin:repo_hook`.

## Recording sequence

1. Start recording on the problem slide, not a terminal.
2. Show the architecture for no more than 25 seconds.
3. Run the command and immediately move to GitHub webhook delivery.
4. Show one continuous chain of changing evidence: delivery `202`, Firestore state, host lease,
   command logs, GitHub status, public receipt.
5. Keep the event-to-verdict execution continuous and unedited. If it exceeds the limit, optimize
   the demo policy or preflight rather than cutting the proof.
6. Use the existing full release-check READY and BLOCKED receipts as backup tabs.
7. End at 3:50 with live URL, repository URL, and Taskmaster label.

## Post-capture verification

- Confirm the final video is ≤4:00, public on YouTube/Vimeo, and has English narration/captions.
- Upload `demo-captions.srt`, then watch once with captions enabled to verify timing and names.
- Confirm temporary `proofrunner-ready` / `proofrunner-blocked` branches and demo hook are absent.
- Confirm every URL shown remains public through October 1, 2026.
- Watch once with audio off: the visible state changes alone should prove execution.
