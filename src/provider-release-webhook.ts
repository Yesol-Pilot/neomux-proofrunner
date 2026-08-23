import { createHmac, timingSafeEqual } from 'node:crypto'

import { z } from 'zod'

import type { MissionRequest } from './mission-contract.js'
import {
  requireRepositoryAuditPolicy,
  type RepositoryAuditPolicy
} from './repository-audit-policy.js'

const githubPayloadSchema = z.object({
  action: z.string().optional(),
  after: z.string().optional(),
  deleted: z.boolean().optional(),
  number: z.number().int().positive().optional(),
  ref: z.string().optional(),
  repository: z.object({ full_name: z.string() }),
  sender: z.object({ login: z.string() }).optional(),
  pull_request: z
    .object({
      head: z.object({ ref: z.string(), sha: z.string() })
    })
    .optional()
})

const gitlabPayloadSchema = z.object({
  after: z.string().optional(),
  checkout_sha: z.string().nullable().optional(),
  ref: z.string().optional(),
  user_username: z.string().optional(),
  project: z.object({ path_with_namespace: z.string() }),
  object_attributes: z
    .object({
      action: z.string().optional(),
      iid: z.number().int().positive().optional(),
      source_branch: z.string().optional(),
      last_commit: z.object({ id: z.string() }).optional()
    })
    .optional()
})

const acceptedPullRequestActions = new Set([
  'opened',
  'reopened',
  'synchronize',
  'ready_for_review'
])
const acceptedMergeRequestActions = new Set(['open', 'reopen', 'update'])

export class WebhookAuthenticationError extends Error {}

export class WebhookRequestError extends Error {}

export function githubWebhookMission(
  headers: Record<string, string | string[] | undefined>,
  body: Buffer,
  policies: RepositoryAuditPolicy[]
): MissionRequest | null {
  verifyGithubSignature(headers['x-hub-signature-256'], body)
  const eventId = requiredHeader(headers['x-github-delivery'], 'X-GitHub-Delivery')
  const event = requiredHeader(headers['x-github-event'], 'X-GitHub-Event')
  const payload = githubPayloadSchema.parse(parseWebhookBody(body))

  if (event === 'pull_request') {
    if (
      !payload.pull_request ||
      !payload.number ||
      !payload.action ||
      !acceptedPullRequestActions.has(payload.action)
    ) {
      return null
    }
    const ref = `refs/pull/${payload.number}/head`
    const policy = requireRepositoryAuditPolicy(
      policies,
      'github',
      payload.repository.full_name,
      ref
    )
    return missionRequest(policy, {
      commitSha: payload.pull_request.head.sha,
      eventId,
      ref,
      requestedBy: `github:${payload.sender?.login ?? 'webhook'}`,
      source: {
        provider: 'github',
        repository: payload.repository.full_name,
        eventId,
        ref,
        statusContext: policy.statusName
      }
    })
  }
  if (event === 'push' && !payload.deleted && payload.after && payload.ref) {
    const policy = requireRepositoryAuditPolicy(
      policies,
      'github',
      payload.repository.full_name,
      payload.ref
    )
    return missionRequest(policy, {
      commitSha: payload.after,
      eventId,
      ref: payload.ref,
      requestedBy: `github:${payload.sender?.login ?? 'webhook'}`,
      source: {
        provider: 'github',
        repository: payload.repository.full_name,
        eventId,
        ref: payload.ref,
        statusContext: policy.statusName
      }
    })
  }
  return null
}

export function gitlabWebhookMission(
  headers: Record<string, string | string[] | undefined>,
  body: Buffer,
  policies: RepositoryAuditPolicy[]
): MissionRequest | null {
  verifyGitlabToken(headers['x-gitlab-token'])
  const eventId = requiredHeader(headers['x-gitlab-event-uuid'], 'X-Gitlab-Event-UUID')
  const event = requiredHeader(headers['x-gitlab-event'], 'X-Gitlab-Event')
  const payload = gitlabPayloadSchema.parse(parseWebhookBody(body))
  const projectPath = payload.project.path_with_namespace

  if (event === 'Merge Request Hook') {
    const attributes = payload.object_attributes
    if (
      !attributes?.action ||
      !attributes.iid ||
      !acceptedMergeRequestActions.has(attributes.action) ||
      !attributes.last_commit ||
      !attributes.source_branch
    ) {
      return null
    }
    const ref = `refs/merge-requests/${attributes.iid}/head`
    const policy = requireRepositoryAuditPolicy(policies, 'gitlab', projectPath, ref)
    return missionRequest(policy, {
      commitSha: attributes.last_commit.id,
      eventId,
      ref,
      requestedBy: `gitlab:${payload.user_username ?? 'webhook'}`,
      source: {
        provider: 'gitlab',
        projectPath,
        eventId,
        ref,
        statusName: policy.statusName
      }
    })
  }
  const commitSha = payload.checkout_sha ?? payload.after
  if (event === 'Push Hook' && commitSha && payload.ref) {
    const policy = requireRepositoryAuditPolicy(policies, 'gitlab', projectPath, payload.ref)
    return missionRequest(policy, {
      commitSha,
      eventId,
      ref: payload.ref,
      requestedBy: `gitlab:${payload.user_username ?? 'webhook'}`,
      source: {
        provider: 'gitlab',
        projectPath,
        eventId,
        ref: payload.ref,
        statusName: policy.statusName
      }
    })
  }
  return null
}

function missionRequest(
  policy: RepositoryAuditPolicy,
  event: Pick<MissionRequest, 'commitSha' | 'requestedBy' | 'source'> & {
    eventId: string
    ref: string
  }
): MissionRequest {
  return {
    goal: policy.goal,
    constraints: policy.constraints,
    requestedBy: event.requestedBy,
    repositoryLabel: policy.repositoryLabel,
    commitSha: event.commitSha,
    verificationCommands: policy.verificationCommands,
    source: event.source
  }
}

function verifyGithubSignature(value: string | string[] | undefined, body: Buffer): void {
  const expectedSecret = requiredEnvironmentValue('GITHUB_WEBHOOK_SECRET')
  const supplied = singleHeader(value)
  const expected = `sha256=${createHmac('sha256', expectedSecret).update(body).digest('hex')}`
  if (!supplied || !safeEqual(supplied, expected)) {
    throw new WebhookAuthenticationError('GitHub webhook authentication failed')
  }
}

function verifyGitlabToken(value: string | string[] | undefined): void {
  const expected = requiredEnvironmentValue('GITLAB_WEBHOOK_SECRET')
  const supplied = singleHeader(value)
  if (!supplied || !safeEqual(supplied, expected)) {
    throw new WebhookAuthenticationError('GitLab webhook authentication failed')
  }
}

function requiredHeader(value: string | string[] | undefined, name: string): string {
  const header = singleHeader(value)
  if (!header) {
    throw new WebhookRequestError(`${name} header is required`)
  }
  return header
}

function singleHeader(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

function parseWebhookBody(body: Buffer): unknown {
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    throw new WebhookRequestError('Webhook body must be valid JSON')
  }
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
