import { createHmac } from 'node:crypto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  githubWebhookMission,
  gitlabWebhookMission,
  WebhookAuthenticationError,
  WebhookRequestError
} from '../src/provider-release-webhook.js'
import type { RepositoryAuditPolicy } from '../src/repository-audit-policy.js'

const policy: RepositoryAuditPolicy = {
  provider: 'github',
  repository: 'neomux/proofrunner',
  statusName: 'proofrunner/release-audit',
  repositoryLabel: 'proofrunner',
  goal: 'Audit this release candidate and return an evidence-backed verdict.',
  constraints: ['Do not deploy'],
  verificationCommands: [{ executable: 'pnpm', args: ['test'], evidenceKind: 'test' }]
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('provider release webhooks', () => {
  it('turns an authenticated GitHub push into a commit-bound mission', () => {
    vi.stubEnv('GITHUB_WEBHOOK_SECRET', 'github-secret')
    const body = Buffer.from(
      JSON.stringify({
        after: 'a'.repeat(40),
        deleted: false,
        ref: 'refs/heads/main',
        repository: { full_name: 'neomux/proofrunner' },
        sender: { login: 'octocat' }
      })
    )

    const mission = githubWebhookMission(
      {
        'x-github-delivery': 'delivery-1',
        'x-github-event': 'push',
        'x-hub-signature-256': signature(body, 'github-secret')
      },
      body,
      [policy]
    )

    expect(mission).toMatchObject({
      commitSha: 'a'.repeat(40),
      requestedBy: 'github:octocat',
      source: {
        provider: 'github',
        eventId: 'delivery-1',
        repository: 'neomux/proofrunner'
      }
    })
  })

  it('rejects a forged GitHub delivery before parsing it', () => {
    vi.stubEnv('GITHUB_WEBHOOK_SECRET', 'github-secret')
    expect(() =>
      githubWebhookMission(
        {
          'x-github-delivery': 'delivery-1',
          'x-github-event': 'push',
          'x-hub-signature-256': `sha256=${'0'.repeat(64)}`
        },
        Buffer.from('{}'),
        [policy]
      )
    ).toThrow('authentication failed')
  })

  it('classifies missing authentication separately from malformed signed input', () => {
    vi.stubEnv('GITHUB_WEBHOOK_SECRET', 'github-secret')
    expect(() => githubWebhookMission({}, Buffer.from('{}'), [policy])).toThrow(
      WebhookAuthenticationError
    )
    const malformedBody = Buffer.from('{')
    expect(() =>
      githubWebhookMission(
        {
          'x-github-delivery': 'delivery-1',
          'x-github-event': 'push',
          'x-hub-signature-256': signature(malformedBody, 'github-secret')
        },
        malformedBody,
        [policy]
      )
    ).toThrow(WebhookRequestError)
  })

  it('supports GitLab push hooks with the same mission contract', () => {
    vi.stubEnv('GITLAB_WEBHOOK_SECRET', 'gitlab-secret')
    const body = Buffer.from(
      JSON.stringify({
        checkout_sha: 'b'.repeat(40),
        ref: 'refs/heads/main',
        user_username: 'gitlab-user',
        project: { path_with_namespace: 'neomux/proofrunner' }
      })
    )
    const gitlabPolicy = { ...policy, provider: 'gitlab' as const }

    const mission = gitlabWebhookMission(
      {
        'x-gitlab-event': 'Push Hook',
        'x-gitlab-event-uuid': 'event-1',
        'x-gitlab-token': 'gitlab-secret'
      },
      body,
      [gitlabPolicy]
    )

    expect(mission?.source).toMatchObject({
      provider: 'gitlab',
      eventId: 'event-1',
      projectPath: 'neomux/proofrunner'
    })
  })
})

function signature(body: Buffer, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}
