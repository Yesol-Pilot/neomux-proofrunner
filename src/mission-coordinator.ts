import { createHash, randomUUID } from 'node:crypto'

import type { MissionPlanner } from './gemini-mission-planner.js'
import {
  missionCompletionSchema,
  missionRequestSchema,
  type MissionCompletion,
  type MissionReceipt,
  type MissionRequest
} from './mission-contract.js'
import { enforceMissionPlanPolicy } from './mission-plan-policy.js'
import type { MissionReceiptStore } from './mission-receipt-store.js'
import type { MissionWorkQueue } from './mission-work-queue.js'

const EXECUTION_LEASE_MS = 60_000

export class MissionCoordinator {
  constructor(
    private readonly planner: MissionPlanner,
    private readonly store: MissionReceiptStore,
    private readonly queue: MissionWorkQueue
  ) {}

  async createMission(input: unknown): Promise<MissionReceipt> {
    const request = missionRequestSchema.parse(input)
    const now = new Date().toISOString()
    const receipt: MissionReceipt = {
      id: missionIdForRequest(request),
      request,
      status: 'queued',
      createdAt: now,
      updatedAt: now
    }
    try {
      await this.store.create(receipt)
    } catch (error) {
      if (request.source) {
        const existing = await this.store.get(receipt.id)
        if (existing) {
          return existing
        }
      }
      throw error
    }
    await this.queue.enqueue(receipt.id)
    return receipt
  }

  getMission(id: string): Promise<MissionReceipt | null> {
    return this.store.get(id)
  }

  async planMission(id: string): Promise<MissionReceipt> {
    const receipt = await this.requiredMission(id)
    if (receipt.status !== 'queued') {
      return receipt
    }
    try {
      await this.store.transition(id, 'queued', { status: 'planning' })
    } catch (error) {
      const current = await this.requiredMission(id)
      if (current.status !== 'queued') {
        return current
      }
      throw error
    }
    try {
      const generatedPlan = await this.planner.createPlan(receipt.request)
      const plan = enforceMissionPlanPolicy(receipt.request, generatedPlan)
      const highRiskSteps = plan.steps.filter((step) => step.risk === 'high')
      if (highRiskSteps.length === 0) {
        return this.store.transition(id, 'planning', {
          plan,
          status: 'approved',
          approvalReason: 'All steps passed automatic risk policy',
          approvedBy: 'neomux-policy:auto'
        })
      }
      return this.store.transition(id, 'planning', {
        plan,
        status: 'awaiting_approval',
        approvalReason: `${highRiskSteps.length} high-risk step(s) require an owner decision`
      })
    } catch (error) {
      await this.store.transition(id, 'planning', {
        status: 'failed',
        error: errorMessage(error)
      })
      throw error
    }
  }

  async approveMission(id: string, approvedBy: string): Promise<MissionReceipt> {
    const receipt = await this.requiredMission(id)
    if (receipt.status !== 'awaiting_approval') {
      throw new Error(`Mission ${id} is not awaiting approval`)
    }
    return this.store.transition(id, 'awaiting_approval', { status: 'approved', approvedBy })
  }

  async claimMission(id: string, claimedBy: string): Promise<MissionReceipt> {
    const receipt = await this.requiredMission(id)
    if (receipt.status === 'executing' && receipt.claimedBy === claimedBy) {
      return this.renewMissionLease(id, claimedBy)
    }
    if (receipt.status !== 'approved') {
      throw new Error(`Mission ${id} is not approved for ProofRunner execution`)
    }
    return this.store.transition(id, 'approved', {
      status: 'executing',
      claimedBy,
      claimedAt: new Date().toISOString(),
      leaseExpiresAt: leaseExpiresAt(),
      executionAttempt: (receipt.executionAttempt ?? 0) + 1
    })
  }

  claimNextMission(claimedBy: string, repositoryLabels: string[]): Promise<MissionReceipt | null> {
    const now = new Date().toISOString()
    return this.store.claimNext({
      hostId: claimedBy,
      repositoryLabels,
      now,
      leaseExpiresAt: leaseExpiresAt()
    })
  }

  renewMissionLease(id: string, claimedBy: string): Promise<MissionReceipt> {
    return this.store.renewLease(id, claimedBy, leaseExpiresAt())
  }

  async completeMission(id: string, claimedBy: string, input: unknown): Promise<MissionReceipt> {
    const receipt = await this.requiredMission(id)
    if (receipt.status !== 'executing') {
      throw new Error(`Mission ${id} is not executing`)
    }
    if (receipt.claimedBy !== claimedBy) {
      throw new Error(`Mission ${id} is claimed by another host`)
    }
    if (!receipt.leaseExpiresAt || receipt.leaseExpiresAt <= new Date().toISOString()) {
      throw new Error(`Mission ${id} execution lease expired`)
    }
    const completion = missionCompletionSchema.parse(input)
    validateCompletion(receipt, completion)
    return this.store.transition(id, 'executing', {
      status: 'completed',
      verdict: completion.verdict,
      resultSummary: completion.resultSummary,
      evidence: completion.evidence,
      ...(completion.writeback ? { writeback: completion.writeback } : {})
    })
  }

  private async requiredMission(id: string): Promise<MissionReceipt> {
    const receipt = await this.store.get(id)
    if (!receipt) {
      throw new Error(`Mission ${id} was not found`)
    }
    return receipt
  }
}

export function sampleMissionRequest(): MissionRequest {
  return {
    goal: 'Audit a release candidate, fix verified blockers, and produce an evidence-backed verdict.',
    constraints: [
      'Never publish or deploy without owner approval',
      'Treat tests and readback as evidence, not agent self-report'
    ],
    requestedBy: 'demo@neogenesis.app',
    repositoryLabel: 'neomux-demo',
    commitSha: '0123456789abcdef0123456789abcdef01234567',
    verificationCommands: [
      { executable: 'pnpm', args: ['test'], evidenceKind: 'test' },
      { executable: 'pnpm', args: ['build'], evidenceKind: 'build' }
    ]
  }
}

function validateCompletion(receipt: MissionReceipt, completion: MissionCompletion): void {
  if (completion.commitSha !== receipt.request.commitSha) {
    throw new Error('Completion commit does not match the approved mission')
  }
  const evidenceKeys = new Set(
    completion.evidence.map((item) => JSON.stringify([item.executable, item.args, item.kind]))
  )
  for (const command of receipt.request.verificationCommands) {
    const key = JSON.stringify([command.executable, command.args, command.evidenceKind])
    if (!evidenceKeys.has(key)) {
      throw new Error(`Missing execution evidence for ${command.executable}`)
    }
  }
  const hasFailure = completion.evidence.some((item) => item.exitCode !== 0)
  if (completion.verdict === 'ready' && hasFailure) {
    throw new Error('Ready verdict cannot contain failed verification evidence')
  }
  if (completion.verdict === 'blocked' && !hasFailure) {
    throw new Error('Blocked verdict requires failed verification evidence')
  }
  if (
    receipt.request.source &&
    completion.writeback?.provider !== receipt.request.source.provider
  ) {
    throw new Error('Provider-triggered missions require matching status writeback evidence')
  }
}

function leaseExpiresAt(): string {
  return new Date(Date.now() + EXECUTION_LEASE_MS).toISOString()
}

function missionIdForRequest(request: MissionRequest): string {
  if (!request.source) {
    return randomUUID()
  }
  const digest = createHash('sha256')
    .update(`${request.source.provider}:${request.source.eventId}`)
    .digest()
  digest[6] = (digest[6] & 0x0f) | 0x50
  digest[8] = (digest[8] & 0x3f) | 0x80
  const hex = digest.subarray(0, 16).toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
