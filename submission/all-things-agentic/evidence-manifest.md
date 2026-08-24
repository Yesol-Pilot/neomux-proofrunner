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

| Verdict | Public receipt                                                                                         | GitHub status ID | What it proves                                                             |
| ------- | ------------------------------------------------------------------------------------------------------ | ---------------: | -------------------------------------------------------------------------- |
| READY   | [2b58c300…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=2b58c300-48aa-5887-8727-11e1918d83b2) |    `52739780287` | Real provider delivery, automatic planning/lease, GitHub success writeback |
| BLOCKED | [4323dd14…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=4323dd14-9e33-56cc-90e3-d315b53a76a1) |    `52739786626` | Real provider delivery, failure evidence, GitHub failure writeback         |

Measured from each public receipt's `createdAt` to its recorded provider writeback:

- READY: 12.36 seconds
- BLOCKED: 14.52 seconds

These are two live-proof latency measurements, not a throughput benchmark or customer time-saving
claim.

## Full release-check workflow

These used the same signed webhook endpoint and real GitHub writeback, with a locally signed
delivery so the richer command policy could be proven without retaining a repository hook.

| Verdict | Public receipt                                                                                         | Evidence                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| READY   | [3aa4a1c5…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=3aa4a1c5-3297-5417-8bcc-49ce091f131e) | 23 tests, TypeScript build, and Oxlint all exit 0 with distinct SHA-256 output hashes |
| BLOCKED | [d9b3c974…](https://proofrunner-u4sdedturq-uc.a.run.app/?mission=d9b3c974-1d99-5d9e-81f8-92e1629e1e70) | 23 tests exit 0; approved blocker fixture exits 1; GitHub receives failure            |

## Local verification

- 8 test files / 25 tests in the latest local verification
- TypeScript build
- Oxlint
- Oxfmt check
- Standalone Docker context: 26 files / 172.2 KiB in the verified Cloud Build

## Claim boundaries

- Public receipts deliberately omit requester, goal, constraints, and output previews.
- Bearer host identity is not remote attestation.
- The full-check deliveries above were locally HMAC-signed simulations; only the first pair is
  described as provider-originated.
- No customer time-saving, adoption, or accuracy metric is claimed without pilot data.
