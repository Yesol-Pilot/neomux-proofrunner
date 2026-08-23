import { afterEach, describe, expect, it, vi } from 'vitest'

import { publishProviderStatus } from '../src/provider-verdict-status.js'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('provider verdict status', () => {
  it('writes READY to the GitHub commit status API', async () => {
    vi.stubEnv('GITHUB_STATUS_TOKEN', 'github-token')
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)

    const evidence = await publishProviderStatus(
      {
        provider: 'github',
        repository: 'neomux/proofrunner',
        eventId: 'delivery-1',
        ref: 'main',
        statusContext: 'proofrunner/release-audit'
      },
      'a'.repeat(40),
      'ready',
      'https://proofrunner.example/v1/missions/mission-1'
    )

    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.github.com/repos/neomux/proofrunner/statuses/${'a'.repeat(40)}`,
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"state":"success"')
      })
    )
    expect(evidence).toMatchObject({ provider: 'github', state: 'success' })
  })

  it('maps BLOCKED to GitLab failed without GitHub-specific assumptions', async () => {
    vi.stubEnv('GITLAB_STATUS_TOKEN', 'gitlab-token')
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)

    const evidence = await publishProviderStatus(
      {
        provider: 'gitlab',
        projectPath: 'neomux/proofrunner',
        eventId: 'event-1',
        ref: 'main',
        statusName: 'proofrunner/release-audit'
      },
      'b'.repeat(40),
      'blocked',
      'https://proofrunner.example/v1/missions/mission-2'
    )

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(String(options.body)).toContain('state=failed')
    expect(evidence).toMatchObject({ provider: 'gitlab', state: 'failure' })
  })
})
