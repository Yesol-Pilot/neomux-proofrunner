import { resolve } from 'node:path'

import { z } from 'zod'

import { redactExecutionOutput } from './execution-output-redaction.js'
import type { MissionReceipt } from './mission-contract.js'
import { publishProviderStatus } from './provider-verdict-status.js'
import { ensureMissionCommit, runRepositoryCommand } from './proofrunner-repository-executor.js'

const allowedCommandsSchema = z
  .array(
    z.object({
      executable: z.string().min(1),
      args: z.array(z.string())
    })
  )
  .min(1)
const repositoryRegistrationSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1).max(200),
      path: z.string().trim().min(1)
    })
  )
  .min(1)
  .max(50)
const pollIntervalMs = Number(process.env.PROOFRUNNER_POLL_INTERVAL_MS ?? 3_000)

const apiBaseUrl = requiredEnvironmentValue('PROOFRUNNER_API_URL').replace(/\/$/u, '')
const hostToken = requiredEnvironmentValue('HOST_API_TOKEN')
const [mode, argument] = process.argv.slice(2)

if (mode === '--watch') {
  await watchForMissions()
} else if (mode && argument) {
  await runSingleMission(mode, resolve(argument))
} else {
  throw new Error(
    'Usage: pnpm host -- <mission-id> <repository-path> OR set PROOFRUNNER_REPOSITORIES and run pnpm host -- --watch'
  )
}

async function runSingleMission(missionId: string, repositoryPath: string): Promise<void> {
  const claimed = await request<MissionReceipt>(
    `/v1/missions/${missionId}/claim`,
    hostToken,
    'POST'
  )
  await executeMission(claimed, repositoryPath, false)
}

async function watchForMissions(): Promise<void> {
  const repositories = repositoryRegistrationSchema.parse(
    JSON.parse(requiredEnvironmentValue('PROOFRUNNER_REPOSITORIES'))
  )
  console.log(`ProofRunner host watching ${repositories.length} registered repository path(s)`)
  for (;;) {
    const mission = await request<MissionReceipt | null>('/v1/host/claim-next', hostToken, 'POST', {
      repositoryLabels: repositories.map((repository) => repository.label)
    })
    if (!mission) {
      await delay(pollIntervalMs)
      continue
    }
    const repository = repositories.find(
      (candidate) => candidate.label === mission.request.repositoryLabel
    )
    if (!repository) {
      throw new Error(`No local path is registered for ${mission.request.repositoryLabel}`)
    }
    try {
      await executeMission(mission, resolve(repository.path), true)
    } catch (error) {
      console.error(`Mission ${mission.id} attempt failed`, error)
    }
  }
}

async function executeMission(
  mission: MissionReceipt,
  repositoryPath: string,
  allowCheckout: boolean
): Promise<void> {
  assertCommandsAllowed(mission)
  await request(`/v1/missions/${mission.id}/heartbeat`, hostToken, 'POST')
  const heartbeat = startHeartbeat(mission.id)
  try {
    const actualCommit = await ensureMissionCommit(mission, repositoryPath, allowCheckout)
    const missionUrl = `${apiBaseUrl}/?mission=${mission.id}`
    if (mission.request.source) {
      await publishProviderStatus(mission.request.source, actualCommit, 'running', missionUrl)
    }
    const evidence = []
    for (const command of mission.request.verificationCommands) {
      await ensureMissionCommit(mission, repositoryPath, false)
      const startedAt = Date.now()
      const result = await runRepositoryCommand(repositoryPath, command.executable, command.args)
      await ensureMissionCommit(mission, repositoryPath, false)
      evidence.push({
        kind: command.evidenceKind,
        executable: command.executable,
        args: command.args,
        exitCode: result.exitCode,
        outputSha256: result.outputSha256,
        outputPreview: redactExecutionOutput(result.outputPreview, [
          repositoryPath,
          process.env.USERPROFILE,
          process.env.HOME
        ]),
        durationMs: Date.now() - startedAt,
        observedAt: new Date().toISOString()
      })
    }
    const failures = evidence.filter((item) => item.exitCode !== 0)
    const verdict = failures.length === 0 ? 'ready' : 'blocked'
    const resultSummary =
      verdict === 'ready'
        ? `READY: ${evidence.length} approved verification command(s) passed at ${actualCommit}.`
        : `BLOCKED: ${failures.length} of ${evidence.length} approved verification command(s) failed at ${actualCommit}.`
    const writeback = mission.request.source
      ? await publishProviderStatus(mission.request.source, actualCommit, verdict, missionUrl)
      : undefined

    const completed = await request<MissionReceipt>(
      `/v1/missions/${mission.id}/completion`,
      hostToken,
      'POST',
      { commitSha: actualCommit, verdict, resultSummary, evidence, writeback }
    )
    console.log(JSON.stringify(completed, null, 2))
  } finally {
    clearInterval(heartbeat)
  }
}

function assertCommandsAllowed(mission: MissionReceipt): void {
  const configured = process.env.PROOFRUNNER_ALLOWED_COMMANDS
  const allowed = allowedCommandsSchema.parse(
    configured
      ? JSON.parse(configured)
      : [
          { executable: 'pnpm', args: ['test'] },
          { executable: 'pnpm', args: ['build'] },
          { executable: 'pnpm', args: ['lint'] },
          { executable: 'pnpm', args: ['typecheck'] }
        ]
  )
  const allowedKeys = new Set(
    allowed.map((command) => JSON.stringify([command.executable, command.args]))
  )
  for (const command of mission.request.verificationCommands) {
    const key = JSON.stringify([command.executable, command.args])
    if (!allowedKeys.has(key)) {
      throw new Error(`Host policy does not allow ${command.executable} ${command.args.join(' ')}`)
    }
  }
}

function startHeartbeat(missionId: string): NodeJS.Timeout {
  return setInterval(() => {
    void request(`/v1/missions/${missionId}/heartbeat`, hostToken, 'POST').catch((error) => {
      console.error(`Mission ${missionId} heartbeat failed`, error)
    })
  }, 20_000)
}

async function request<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const options: RequestInit = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    }
  }
  if (body !== undefined) {
    options.body = JSON.stringify(body)
  }
  const response = await fetch(`${apiBaseUrl}${path}`, options)
  if (!response.ok) {
    throw new Error(`ProofRunner API ${response.status}: ${await response.text()}`)
  }
  return (await response.json()) as T
}

function delay(durationMs: number): Promise<void> {
  return new Promise((resolvePromise) => {
    setTimeout(resolvePromise, durationMs)
  })
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
