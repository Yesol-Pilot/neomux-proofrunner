import { describe, expect, it, vi } from 'vitest'

import { sampleMissionRequest } from '../src/mission-coordinator.js'
import type { MissionReceipt } from '../src/mission-contract.js'
import {
  ensureMissionCommit,
  type RepositoryCommandResult
} from '../src/proofrunner-repository-executor.js'

const expectedCommit = sampleMissionRequest().commitSha

describe('ProofRunner repository checkout', () => {
  it('keeps manual execution commit-strict', async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce(result('f'.repeat(40)))
      .mockResolvedValueOnce(result(''))

    await expect(ensureMissionCommit(receipt(), '/repo', false, runner)).rejects.toThrow('expected')
    expect(runner).toHaveBeenCalledTimes(2)
  })

  it('refuses a dirty checkout even when it is already at the target commit', async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce(result(expectedCommit))
      .mockResolvedValueOnce(result(' M package.json'))

    await expect(ensureMissionCommit(receipt(), '/repo', false, runner)).rejects.toThrow(
      'has changes'
    )
  })

  it('refuses to mutate a dirty registered checkout', async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce(result('f'.repeat(40)))
      .mockResolvedValueOnce(result(' M package.json'))

    await expect(ensureMissionCommit(receipt(), '/repo', true, runner)).rejects.toThrow(
      'has changes'
    )
    expect(runner).toHaveBeenLastCalledWith('/repo', 'git', ['status', '--porcelain'])
  })

  it('fetches the event ref and checks out the exact commit for unattended work', async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce(result('f'.repeat(40)))
      .mockResolvedValueOnce(result(''))
      .mockResolvedValueOnce(result('fetched'))
      .mockResolvedValueOnce(result('checked out'))
      .mockResolvedValueOnce(result(expectedCommit))
      .mockResolvedValueOnce(result(''))

    await expect(ensureMissionCommit(receipt(), '/repo', true, runner)).resolves.toBe(
      expectedCommit
    )
    expect(runner).toHaveBeenCalledWith('/repo', 'git', [
      'fetch',
      '--no-tags',
      'origin',
      'refs/heads/main'
    ])
    expect(runner).toHaveBeenCalledWith('/repo', 'git', ['checkout', '--detach', expectedCommit])
  })
})

function receipt(): MissionReceipt {
  const now = new Date().toISOString()
  return {
    id: 'mission-1',
    status: 'executing',
    request: {
      ...sampleMissionRequest(),
      source: {
        provider: 'github',
        repository: 'neomux/proofrunner',
        eventId: 'delivery-1',
        ref: 'refs/heads/main',
        statusContext: 'proofrunner/release-audit'
      }
    },
    createdAt: now,
    updatedAt: now
  }
}

function result(outputPreview: string, exitCode = 0): RepositoryCommandResult {
  return { exitCode, outputPreview, outputSha256: 'a'.repeat(64) }
}
