import { describe, expect, it } from 'vitest'

import type { MissionPlanner } from '../src/gemini-mission-planner.js'
import { MissionCoordinator, sampleMissionRequest } from '../src/mission-coordinator.js'
import type { MissionPlan } from '../src/mission-contract.js'
import { MemoryMissionReceiptStore } from '../src/mission-receipt-store.js'
import type { MissionWorkQueue } from '../src/mission-work-queue.js'

describe('MissionCoordinator', () => {
  it('queues a mission and persists its immutable request', async () => {
    const harness = createHarness(lowRiskPlan())

    const receipt = await harness.coordinator.createMission(sampleMissionRequest())

    expect(receipt.status).toBe('queued')
    expect(harness.queued).toEqual([receipt.id])
    await expect(harness.store.get(receipt.id)).resolves.toMatchObject({
      request: sampleMissionRequest()
    })
  })

  it('automatically approves a plan with no high-risk steps', async () => {
    const harness = createHarness(lowRiskPlan())
    const receipt = await harness.coordinator.createMission(sampleMissionRequest())

    const planned = await harness.coordinator.planMission(receipt.id)

    expect(planned.status).toBe('approved')
    expect(planned.approvedBy).toBe('neomux-policy:auto')
  })

  it('requires owner approval before high-risk fleet work', async () => {
    const harness = createHarness(highRiskPlan())
    const receipt = await harness.coordinator.createMission(sampleMissionRequest())

    const planned = await harness.coordinator.planMission(receipt.id)
    expect(planned.status).toBe('awaiting_approval')
    expect(Object.hasOwn(planned, 'approvedBy')).toBe(false)

    const approved = await harness.coordinator.approveMission(receipt.id, 'owner@example.com')
    expect(approved).toMatchObject({ status: 'approved', approvedBy: 'owner@example.com' })
  })

  it('completes only after a host claim with commit-bound command evidence', async () => {
    const harness = createHarness(lowRiskPlan())
    const receipt = await harness.coordinator.createMission(sampleMissionRequest())
    await harness.coordinator.planMission(receipt.id)
    const claimed = await harness.coordinator.claimMission(receipt.id, 'demo-host')
    const resumed = await harness.coordinator.claimMission(receipt.id, 'demo-host')
    expect(resumed.claimedAt).toBe(claimed.claimedAt)

    const completed = await harness.coordinator.completeMission(receipt.id, 'demo-host', {
      commitSha: sampleMissionRequest().commitSha,
      verdict: 'ready',
      resultSummary: 'All approved checks passed.',
      evidence: sampleMissionRequest().verificationCommands.map((command) => ({
        kind: command.evidenceKind,
        executable: command.executable,
        args: command.args,
        exitCode: 0,
        outputSha256: 'a'.repeat(64),
        outputPreview: 'passed',
        durationMs: 42,
        observedAt: new Date().toISOString()
      }))
    })

    expect(completed).toMatchObject({
      status: 'completed',
      verdict: 'ready',
      claimedBy: 'demo-host'
    })
  })

  it('plans once when duplicate Cloud Tasks callbacks race', async () => {
    const harness = createHarness(lowRiskPlan())
    const receipt = await harness.coordinator.createMission(sampleMissionRequest())

    const results = await Promise.all([
      harness.coordinator.planMission(receipt.id),
      harness.coordinator.planMission(receipt.id)
    ])

    expect(harness.plannerCalls()).toBe(1)
    expect(results.map((result) => result.status)).toEqual(['approved', 'planning'])
    await expect(harness.store.get(receipt.id)).resolves.toMatchObject({ status: 'approved' })
  })

  it('deduplicates repeated provider webhook deliveries', async () => {
    const harness = createHarness(lowRiskPlan())
    const request = {
      ...sampleMissionRequest(),
      source: {
        provider: 'github' as const,
        repository: 'neomux/proofrunner',
        eventId: 'delivery-123',
        ref: 'feature/proof',
        statusContext: 'proofrunner/release-audit'
      }
    }

    const first = await harness.coordinator.createMission(request)
    const duplicate = await harness.coordinator.createMission(request)

    expect(duplicate.id).toBe(first.id)
    expect(harness.queued).toEqual([first.id])
  })

  it('leases approved work to an unattended host and reclaims expired work', async () => {
    const harness = createHarness(lowRiskPlan())
    const receipt = await harness.coordinator.createMission(sampleMissionRequest())
    await harness.coordinator.planMission(receipt.id)

    const claimed = await harness.coordinator.claimNextMission('host-one', ['neomux-demo'])
    expect(claimed).toMatchObject({
      id: receipt.id,
      status: 'executing',
      claimedBy: 'host-one',
      executionAttempt: 1
    })

    const reclaimed = await harness.store.claimNext({
      hostId: 'host-two',
      repositoryLabels: ['neomux-demo'],
      now: '9999-01-01T00:00:00.000Z',
      leaseExpiresAt: '9999-01-01T00:01:00.000Z'
    })
    expect(reclaimed).toMatchObject({ claimedBy: 'host-two', executionAttempt: 2 })
    await expect(harness.coordinator.completeMission(receipt.id, 'host-one', {})).rejects.toThrow(
      'another host'
    )

    await harness.store.claimNext({
      hostId: 'host-three',
      repositoryLabels: ['neomux-demo'],
      now: '9999-01-01T00:02:00.000Z',
      leaseExpiresAt: '9999-01-01T00:03:00.000Z'
    })
    await expect(
      harness.store.claimNext({
        hostId: 'host-four',
        repositoryLabels: ['neomux-demo'],
        now: '9999-01-01T00:04:00.000Z',
        leaseExpiresAt: '9999-01-01T00:05:00.000Z'
      })
    ).resolves.toBeNull()
    await expect(harness.store.get(receipt.id)).resolves.toMatchObject({
      status: 'failed',
      error: 'Execution lease expired after 3 attempts'
    })
  })
})

function createHarness(plan: MissionPlan) {
  const store = new MemoryMissionReceiptStore()
  const queued: string[] = []
  let plannerCallCount = 0
  const queue: MissionWorkQueue = {
    async enqueue(id) {
      queued.push(id)
    }
  }
  const planner: MissionPlanner = {
    async createPlan() {
      plannerCallCount += 1
      return plan
    }
  }
  return {
    coordinator: new MissionCoordinator(planner, store, queue),
    plannerCalls: () => plannerCallCount,
    queued,
    store
  }
}

function lowRiskPlan(): MissionPlan {
  return {
    summary: 'Inspect evidence and prepare a verdict.',
    steps: [
      {
        id: 'inspect',
        title: 'Inspect evidence',
        objective: 'Read the supplied release evidence.',
        agentRole: 'evidence-validator',
        risk: 'low',
        dependsOn: [],
        expectedEvidence: ['ready-or-blocked-verdict']
      }
    ]
  }
}

function highRiskPlan(): MissionPlan {
  return {
    summary: 'Inspect and deploy the release.',
    steps: [
      {
        id: 'deploy',
        title: 'Deploy release',
        objective: 'Publish the verified build to production.',
        agentRole: 'release-auditor',
        risk: 'high',
        dependsOn: [],
        expectedEvidence: ['owner-approval']
      }
    ]
  }
}
