import { z } from 'zod'

import { verificationCommandSchema } from './mission-contract.js'

const repositoryAuditPolicySchema = z.object({
  provider: z.enum(['github', 'gitlab']),
  repository: z.string().trim().min(1).max(300),
  ref: z.string().trim().min(1).max(500).optional(),
  statusName: z.string().trim().min(1).max(100).default('proofrunner/release-audit'),
  repositoryLabel: z.string().trim().min(1).max(200),
  goal: z.string().trim().min(10).max(4_000),
  constraints: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  verificationCommands: z.array(verificationCommandSchema).min(1).max(8)
})

export type RepositoryAuditPolicy = z.infer<typeof repositoryAuditPolicySchema>

export function configuredRepositoryAuditPolicies(): RepositoryAuditPolicy[] {
  const encoded = process.env.PROOFRUNNER_REPOSITORY_POLICIES_BASE64
  const value = encoded
    ? Buffer.from(encoded, 'base64').toString('utf8')
    : process.env.PROOFRUNNER_REPOSITORY_POLICIES
  if (!value) {
    return []
  }
  return z.array(repositoryAuditPolicySchema).max(50).parse(JSON.parse(value))
}

export function requireRepositoryAuditPolicy(
  policies: RepositoryAuditPolicy[],
  provider: RepositoryAuditPolicy['provider'],
  repository: string,
  ref: string
): RepositoryAuditPolicy {
  const matches = policies.filter(
    (candidate) =>
      candidate.provider === provider &&
      candidate.repository === repository &&
      (!candidate.ref || candidate.ref === ref)
  )
  const policy = matches.find((candidate) => candidate.ref === ref) ?? matches[0]
  if (!policy) {
    throw new Error(`Repository ${provider}:${repository} is not registered for release audits`)
  }
  return policy
}
