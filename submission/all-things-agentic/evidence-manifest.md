# Judge evidence manifest

## Hosted system

- App: https://proofrunner-u4sdedturq-uc.a.run.app/
- Health: https://proofrunner-u4sdedturq-uc.a.run.app/health
- Source: https://github.com/Yesol-Pilot/neomux-proofrunner
- Contest-period bootstrap commit: `3f6db7f43b04f0afc69721026d409c57eed2b8cf`
- Initial complete-source commit: `dc593ee86150a51b0b673440c56076cab79bdf42`
- Deployed source/image tag: `4db93fb42ce6a8421c62bbb33ba47450a1e0de55`
- Current Cloud Build: `78be5f71-7c87-4665-83fc-c6ff19b1ba5f`
- Current 100%-traffic revision: `proofrunner-00025-ltv`
- Demo policies cover both the prior NeoMux target and the standalone contest repository.
- Missing-signature webhook probe: HTTP `401`

## Provider-originated workflow

These missions were initiated by actual GitHub branch-creation push webhooks. The temporary hook and
branches were removed after verification.

| Verdict | Public receipt                                                                                         | GitHub status ID | What it proves                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------ | ---------------: | ---------------------------------------------------------------------------------------- |
| READY   | [5ff47f60…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=5ff47f60-d9b2-5fb3-bb25-eca495fe15bb) |    `52769242844` | Standalone commit, real delivery, planning/lease, three checks, GitHub success writeback |
| BLOCKED | [52a86775…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=52a86775-0e2a-5759-afb6-9e4147a3fd64) |    `52769272626` | Standalone commit, real delivery, passing tests, blocker, GitHub failure writeback       |

Measured from each public receipt's `createdAt` to its recorded provider writeback:

- READY: 47.84 seconds
- BLOCKED: 29.59 seconds

Both receipts target public source commit `797104f836f2534806eba96d7ddb73467a93bd97`.

These are two live-proof latency measurements, not a throughput benchmark or customer time-saving
claim.

## Local verification

- 8 test files / 25 tests in the latest local verification
- TypeScript build
- Oxlint
- Oxfmt check
- Standalone Docker context: 30 files / 187.6 KiB in the verified Cloud Build

## Claim boundaries

- Public receipts deliberately omit requester, goal, constraints, and output previews.
- Bearer host identity is not remote attestation.
- No customer time-saving, adoption, or accuracy metric is claimed without pilot data.
