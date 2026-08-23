import { createHmac, randomUUID } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

const packageDirectory = fileURLToPath(new URL('../', import.meta.url))
const repositoryPath = output('git', ['rev-parse', '--show-toplevel'], packageDirectory)
const project = required('GOOGLE_CLOUD_PROJECT')
const region = process.env.GOOGLE_CLOUD_REGION ?? 'us-central1'
const service = process.env.CLOUD_RUN_SERVICE ?? 'proofrunner'
const useSyntheticWebhook = process.env.PROOFRUNNER_SYNTHETIC_WEBHOOK === '1'
const originUrl = output('git', ['remote', 'get-url', 'origin'], repositoryPath)
const repository =
  process.env.GITHUB_REPOSITORY ??
  JSON.parse(output('gh', ['repo', 'view', originUrl, '--json', 'nameWithOwner'], repositoryPath))
    .nameWithOwner
const serviceUrl =
  process.env.PROOFRUNNER_API_URL ??
  JSON.parse(
    output('gcloud', [
      'run',
      'services',
      'describe',
      service,
      '--region',
      region,
      '--project',
      project,
      '--format=json'
    ])
  ).status?.address?.url
if (!serviceUrl) {
  throw new Error('Cloud Run service URL was not found')
}

const commitSha = output('git', ['rev-parse', 'HEAD'], repositoryPath)
const webhookSecret = secret('proofrunner-github-webhook-secret')
const apiToken = secret('proofrunner-api-token')
const hostToken = secret('proofrunner-host-token')
const githubToken = output('gh', ['auth', 'token'])
const packageRelativePath = relative(repositoryPath, packageDirectory).replaceAll('\\', '/')
const commandPolicies = ['test', 'build', 'lint', 'demo:blocked'].map((script) => ({
  executable: 'pnpm',
  args: packageRelativePath ? ['--dir', packageRelativePath, script] : [script]
}))
const host = spawn(
  process.execPath,
  [join(packageDirectory, 'dist', 'proofrunner-host.js'), '--watch'],
  {
    cwd: repositoryPath,
    env: {
      ...process.env,
      PROOFRUNNER_API_URL: serviceUrl,
      HOST_API_TOKEN: hostToken,
      GITHUB_STATUS_TOKEN: githubToken,
      PROOFRUNNER_ALLOWED_COMMANDS: JSON.stringify(commandPolicies),
      PROOFRUNNER_REPOSITORIES: JSON.stringify([
        { label: 'proofrunner-live-ready', path: repositoryPath },
        { label: 'proofrunner-live-blocked', path: repositoryPath }
      ])
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  }
)
let hostOutput = ''
let hookId
const captureHostOutput = (chunk) => {
  hostOutput = `${hostOutput}${chunk.toString('utf8')}`.slice(-4_000)
}
host.stdout.on('data', captureHostOutput)
host.stderr.on('data', captureHostOutput)

try {
  await delay(1_500)
  assertHostRunning()
  if (!useSyntheticWebhook) {
    hookId = createGithubWebhook()
  }
  const cases = [
    {
      branch: 'proofrunner-ready',
      context: 'proofrunner/live-ready',
      verdict: 'ready',
      providerState: 'success'
    },
    {
      branch: 'proofrunner-blocked',
      context: 'proofrunner/live-blocked',
      verdict: 'blocked',
      providerState: 'failure'
    }
  ]
  const evidence = []
  for (const item of cases) {
    const priorStatuses = githubStatuses(item.context).map((status) => status.id)
    const syntheticMission = useSyntheticWebhook
      ? await sendSyntheticPushEvent(item.branch)
      : undefined
    if (!useSyntheticWebhook) {
      deleteDemoBranch(item.branch)
      createDemoBranch(item.branch)
    }
    const providerStatus = await waitForProviderStatus(item, priorStatuses)
    const missionId =
      syntheticMission?.id ?? new URL(providerStatus.target_url).searchParams.get('mission')
    if (!missionId) {
      throw new Error(`${item.context} did not link to a ProofRunner mission`)
    }
    const completed = await waitForCompletion(missionId)
    if (completed.verdict !== item.verdict || completed.writeback?.provider !== 'github') {
      throw new Error(`Mission ${missionId} did not prove ${item.verdict} with GitHub writeback`)
    }
    evidence.push({
      id: completed.id,
      verdict: completed.verdict,
      commitSha: completed.request.commitSha,
      executionAttempt: completed.executionAttempt,
      trigger: useSyntheticWebhook ? 'signed-webhook-simulation' : 'real-github-push-webhook',
      githubStatusId: providerStatus.id,
      writeback: completed.writeback,
      publicUrl: `${serviceUrl}/?mission=${completed.id}`
    })
  }
  console.log(JSON.stringify({ serviceUrl, evidence }, null, 2))
} finally {
  deleteDemoBranch('proofrunner-ready')
  deleteDemoBranch('proofrunner-blocked')
  if (hookId) {
    githubApi(['-X', 'DELETE', `repos/${repository}/hooks/${hookId}`], undefined, true)
  }
  host.kill()
}

async function sendSyntheticPushEvent(branch) {
  const body = JSON.stringify({
    after: commitSha,
    deleted: false,
    ref: `refs/heads/${branch}`,
    repository: { full_name: repository },
    sender: { login: 'proofrunner-live-proof' }
  })
  const response = await fetch(`${serviceUrl}/v1/webhooks/github`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-GitHub-Delivery': randomUUID(),
      'X-GitHub-Event': 'push',
      'X-Hub-Signature-256': `sha256=${createHmac('sha256', webhookSecret).update(body).digest('hex')}`
    },
    body
  })
  if (!response.ok) {
    throw new Error(`Webhook intake failed (${response.status}): ${await response.text()}`)
  }
  return response.json()
}

function createGithubWebhook() {
  const hook = githubApi([`repos/${repository}/hooks`, '-X', 'POST', '--input', '-'], {
    name: 'web',
    active: true,
    events: ['push'],
    config: {
      url: `${serviceUrl}/v1/webhooks/github`,
      content_type: 'json',
      secret: webhookSecret,
      insecure_ssl: '0'
    }
  })
  return hook.id
}

function createDemoBranch(branch) {
  githubApi([`repos/${repository}/git/refs`, '-X', 'POST', '--input', '-'], {
    ref: `refs/heads/${branch}`,
    sha: commitSha
  })
}

function deleteDemoBranch(branch) {
  githubApi([`repos/${repository}/git/refs/heads/${branch}`, '-X', 'DELETE'], undefined, true)
}

function githubStatuses(context) {
  const response = githubApi([`repos/${repository}/commits/${commitSha}/status`])
  return response.statuses.filter((status) => status.context === context)
}

async function waitForProviderStatus(item, priorStatusIds) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    assertHostRunning()
    const status = githubStatuses(item.context).find(
      (candidate) =>
        !priorStatusIds.includes(candidate.id) && candidate.state === item.providerState
    )
    if (status) {
      return status
    }
    await delay(2_000)
  }
  throw new Error(`${item.context} did not reach ${item.providerState} before timeout`)
}

async function waitForCompletion(missionId) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    assertHostRunning()
    const response = await fetch(`${serviceUrl}/v1/missions/${missionId}`, {
      headers: { Authorization: `Bearer ${apiToken}` }
    })
    if (!response.ok) {
      throw new Error(`Mission read failed (${response.status}): ${await response.text()}`)
    }
    const mission = await response.json()
    if (mission.status === 'completed') {
      return mission
    }
    if (mission.status === 'failed') {
      throw new Error(`Mission ${missionId} failed: ${mission.error}`)
    }
    await delay(2_000)
  }
  throw new Error(`Mission ${missionId} did not complete before timeout`)
}

function assertHostRunning() {
  if (host.exitCode !== null) {
    throw new Error(`ProofRunner host exited with ${host.exitCode}: ${hostOutput}`)
  }
}

function secret(name) {
  return output('gcloud', [
    'secrets',
    'versions',
    'access',
    'latest',
    '--secret',
    name,
    '--project',
    project
  ])
}

function githubApi(arguments_, input, allowFailure = false) {
  const result = spawnSync('gh', ['api', ...arguments_], {
    cwd: repositoryPath,
    encoding: 'utf8',
    input: input ? JSON.stringify(input) : undefined,
    shell: false
  })
  if (result.status !== 0) {
    if (allowFailure) {
      return null
    }
    throw new Error(result.stderr || `gh api failed with ${result.status}`)
  }
  return result.stdout.trim() ? JSON.parse(result.stdout) : null
}

function output(command, arguments_, cwd = packageDirectory) {
  const options = { cwd, encoding: 'utf8', shell: false }
  const result =
    process.platform === 'win32' && command === 'gcloud'
      ? spawnSync(
          process.env.ComSpec ?? 'cmd.exe',
          ['/d', '/s', '/c', 'gcloud.cmd', ...arguments_],
          options
        )
      : spawnSync(command, arguments_, options)
  if (result.status !== 0) {
    throw new Error(result.stderr || `${command} failed with ${result.status}`)
  }
  return result.stdout.trim()
}

function delay(durationMs) {
  return new Promise((resolve) => setTimeout(resolve, durationMs))
}

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
