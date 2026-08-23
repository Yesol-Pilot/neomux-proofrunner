import { z } from 'zod'

export const verificationCommandSchema = z.object({
  executable: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]+$/u)
    .max(80),
  args: z.array(z.string().max(300)).max(20).default([]),
  evidenceKind: z.enum(['test', 'typecheck', 'lint', 'build', 'readback'])
})

const providerRefSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .regex(/^(?!-)[a-zA-Z0-9_./@+-]+$/u)

export const missionSourceSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('github'),
    repository: z
      .string()
      .trim()
      .regex(/^[^/\s]+\/[^/\s]+$/u)
      .max(200),
    eventId: z.string().trim().min(1).max(200),
    ref: providerRefSchema,
    statusContext: z.string().trim().min(1).max(100).default('proofrunner/release-audit')
  }),
  z.object({
    provider: z.literal('gitlab'),
    projectPath: z.string().trim().min(1).max(300),
    eventId: z.string().trim().min(1).max(200),
    ref: providerRefSchema,
    statusName: z.string().trim().min(1).max(100).default('proofrunner/release-audit')
  })
])

export const missionRequestSchema = z.object({
  goal: z.string().trim().min(10).max(4_000),
  constraints: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  requestedBy: z.string().trim().min(1).max(200),
  repositoryLabel: z.string().trim().min(1).max(200),
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{7,64}$/u),
  verificationCommands: z.array(verificationCommandSchema).min(1).max(8),
  source: missionSourceSchema.optional()
})

export const missionStepSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  objective: z.string().trim().min(1).max(1_000),
  agentRole: z.string().trim().min(1).max(120),
  risk: z.enum(['low', 'medium', 'high']),
  dependsOn: z.array(z.string()).default([]),
  expectedEvidence: z.preprocess(
    (value) => (typeof value === 'string' ? [value] : value),
    z
      .array(
        z.enum([
          'commit-sha-match',
          'command-exit-code',
          'output-sha256',
          'redacted-output-preview',
          'owner-approval',
          'ready-or-blocked-verdict'
        ])
      )
      .min(1)
      .max(6)
  )
})

export const missionPlanSchema = z.object({
  summary: z.string().trim().min(1).max(2_000),
  steps: z.array(missionStepSchema).min(1).max(12)
})

export const executionEvidenceSchema = z.object({
  kind: z.enum(['test', 'typecheck', 'lint', 'build', 'readback']),
  executable: z.string().trim().min(1).max(80),
  args: z.array(z.string().max(300)).max(20),
  exitCode: z.number().int(),
  outputSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  outputPreview: z.string().max(2_000),
  durationMs: z.number().int().nonnegative(),
  observedAt: z.string().datetime()
})

export const providerWritebackSchema = z.object({
  provider: z.enum(['github', 'gitlab']),
  state: z.enum(['success', 'failure']),
  targetUrl: z.string().url().max(2_000),
  recordedAt: z.string().datetime()
})

export const missionCompletionSchema = z.object({
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{7,64}$/u),
  verdict: z.enum(['ready', 'blocked']),
  resultSummary: z.string().trim().min(1).max(4_000),
  evidence: z.array(executionEvidenceSchema).min(1).max(20),
  writeback: providerWritebackSchema.optional()
})

export type MissionRequest = z.infer<typeof missionRequestSchema>
export type MissionSource = z.infer<typeof missionSourceSchema>
export type MissionPlan = z.infer<typeof missionPlanSchema>
export type MissionCompletion = z.infer<typeof missionCompletionSchema>

export type MissionStatus =
  | 'queued'
  | 'planning'
  | 'awaiting_approval'
  | 'approved'
  | 'executing'
  | 'completed'
  | 'failed'

export type MissionReceipt = {
  id: string
  request: MissionRequest
  status: MissionStatus
  plan?: MissionPlan
  approvalReason?: string
  approvedBy?: string
  claimedBy?: string
  claimedAt?: string
  leaseExpiresAt?: string
  executionAttempt?: number
  verdict?: MissionCompletion['verdict']
  resultSummary?: string
  evidence?: MissionCompletion['evidence']
  writeback?: MissionCompletion['writeback']
  error?: string
  createdAt: string
  updatedAt: string
}
