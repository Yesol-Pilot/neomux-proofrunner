import { describe, expect, it } from 'vitest'

import { sampleMissionRequest } from '../src/mission-coordinator.js'
import type { MissionReceipt } from '../src/mission-contract.js'
import { publicMissionReceipt } from '../src/public-mission-receipt.js'

describe('public mission receipt', () => {
  it('keeps proof fields while excluding requester, goal, constraints, and output previews', () => {
    const now = new Date().toISOString()
    const receipt: MissionReceipt = {
      id: 'mission-1',
      status: 'completed',
      request: sampleMissionRequest(),
      verdict: 'ready',
      evidence: [
        {
          kind: 'test',
          executable: 'pnpm',
          args: ['test'],
          exitCode: 0,
          outputSha256: 'a'.repeat(64),
          outputPreview: 'private output',
          durationMs: 10,
          observedAt: now
        }
      ],
      createdAt: now,
      updatedAt: now
    }

    const publicReceipt = JSON.stringify(publicMissionReceipt(receipt))

    expect(publicReceipt).toContain(receipt.request.commitSha)
    expect(publicReceipt).toContain(receipt.evidence?.[0].outputSha256)
    expect(publicReceipt).not.toContain(receipt.request.requestedBy)
    expect(publicReceipt).not.toContain(receipt.request.goal)
    expect(publicReceipt).not.toContain('private output')
  })
})
