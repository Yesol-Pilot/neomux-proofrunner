import type { MissionCompletion, MissionSource } from './mission-contract.js'

export type ProviderStatusPhase = 'running' | MissionCompletion['verdict']

export async function publishProviderStatus(
  source: MissionSource,
  commitSha: string,
  phase: ProviderStatusPhase,
  missionUrl: string
): Promise<MissionCompletion['writeback']> {
  await (source.provider === 'github'
    ? publishGithubStatus(source, commitSha, phase, missionUrl)
    : publishGitlabStatus(source, commitSha, phase, missionUrl))
  if (phase === 'running') {
    return undefined
  }
  return {
    provider: source.provider,
    state: phase === 'ready' ? 'success' : 'failure',
    targetUrl: missionUrl,
    recordedAt: new Date().toISOString()
  }
}

async function publishGithubStatus(
  source: Extract<MissionSource, { provider: 'github' }>,
  commitSha: string,
  phase: ProviderStatusPhase,
  missionUrl: string
): Promise<void> {
  const apiUrl = (process.env.GITHUB_API_URL ?? 'https://api.github.com').replace(/\/$/u, '')
  const token = requiredEnvironmentValue('GITHUB_STATUS_TOKEN')
  const repositoryPath = source.repository.split('/').map(encodeURIComponent).join('/')
  await checkedFetch(`${apiUrl}/repos/${repositoryPath}/statuses/${commitSha}`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'NeoMux-ProofRunner',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    body: JSON.stringify({
      state: githubState(phase),
      target_url: missionUrl,
      description: statusDescription(phase),
      context: source.statusContext
    })
  })
}

async function publishGitlabStatus(
  source: Extract<MissionSource, { provider: 'gitlab' }>,
  commitSha: string,
  phase: ProviderStatusPhase,
  missionUrl: string
): Promise<void> {
  const apiUrl = (process.env.GITLAB_API_URL ?? 'https://gitlab.com/api/v4').replace(/\/$/u, '')
  const token = requiredEnvironmentValue('GITLAB_STATUS_TOKEN')
  const parameters = new URLSearchParams({
    state: gitlabState(phase),
    name: source.statusName,
    target_url: missionUrl,
    description: statusDescription(phase)
  })
  await checkedFetch(
    `${apiUrl}/projects/${encodeURIComponent(source.projectPath)}/statuses/${commitSha}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'PRIVATE-TOKEN': token
      },
      body: parameters
    }
  )
}

function githubState(phase: ProviderStatusPhase): 'pending' | 'success' | 'failure' {
  return phase === 'running' ? 'pending' : phase === 'ready' ? 'success' : 'failure'
}

function gitlabState(phase: ProviderStatusPhase): 'pending' | 'success' | 'failed' {
  return phase === 'running' ? 'pending' : phase === 'ready' ? 'success' : 'failed'
}

function statusDescription(phase: ProviderStatusPhase): string {
  if (phase === 'running') {
    return 'ProofRunner is auditing this commit'
  }
  return phase === 'ready'
    ? 'READY: approved verification commands passed'
    : 'BLOCKED: verification evidence contains a failure'
}

async function checkedFetch(url: string, options: RequestInit): Promise<void> {
  const response = await fetch(url, options)
  if (!response.ok) {
    throw new Error(
      `Provider status writeback failed (${response.status}): ${await response.text()}`
    )
  }
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
