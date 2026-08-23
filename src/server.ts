import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'

import { z } from 'zod'

import { GeminiMissionPlanner } from './gemini-mission-planner.js'
import { MissionCoordinator } from './mission-coordinator.js'
import { FirestoreMissionReceiptStore, MemoryMissionReceiptStore } from './mission-receipt-store.js'
import { CloudTasksMissionWorkQueue, type MissionWorkQueue } from './mission-work-queue.js'
import {
  githubWebhookMission,
  gitlabWebhookMission,
  WebhookAuthenticationError,
  WebhookRequestError
} from './provider-release-webhook.js'
import { publicMissionReceipt } from './public-mission-receipt.js'
import { configuredRepositoryAuditPolicies } from './repository-audit-policy.js'

const internalRunSchema = z.object({ missionId: z.string().uuid() })
const hostClaimNextSchema = z.object({
  repositoryLabels: z.array(z.string().trim().min(1).max(200)).min(1).max(50)
})
const useCloud = process.env.LOCAL_DEMO !== '1'
const dashboardPath = new URL('../public/index.html', import.meta.url)
const store = useCloud ? new FirestoreMissionReceiptStore() : new MemoryMissionReceiptStore()
let coordinator: MissionCoordinator

const localQueue: MissionWorkQueue = {
  async enqueue(missionId) {
    setImmediate(() => {
      void coordinator.planMission(missionId).catch((error) => {
        console.error('Local mission planning failed', error)
      })
    })
  }
}

coordinator = new MissionCoordinator(
  new GeminiMissionPlanner(),
  store,
  useCloud ? new CloudTasksMissionWorkQueue() : localQueue
)

const server = createServer(async (request, response) => {
  try {
    await routeRequest(request, response)
  } catch (error) {
    const status = error instanceof z.ZodError ? 400 : statusForError(error)
    sendJson(response, status, { error: errorMessage(error) })
  }
})

const port = Number(process.env.PORT ?? 8080)
server.listen(port, () => {
  console.log(`NeoMux ProofRunner listening on ${port}`)
})

async function routeRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const method = request.method ?? 'GET'
  const url = new URL(request.url ?? '/', 'http://localhost')

  if (method === 'GET' && url.pathname === '/') {
    sendHtml(response, await readFile(dashboardPath, 'utf8'))
    return
  }
  if (method === 'GET' && (url.pathname === '/health' || url.pathname === '/healthz')) {
    sendJson(response, 200, { ok: true, service: 'neomux-proofrunner' })
    return
  }
  const publicMissionMatch = url.pathname.match(/^\/v1\/public\/missions\/([^/]+)$/u)
  if (method === 'GET' && publicMissionMatch) {
    const mission = await coordinator.getMission(publicMissionMatch[1])
    sendJson(
      response,
      mission ? 200 : 404,
      mission ? publicMissionReceipt(mission) : { error: 'Mission not found' }
    )
    return
  }
  if (method === 'GET' && url.pathname === '/v1/agents') {
    authorizeApiRequest(request)
    sendJson(response, 200, {
      agents: [
        { id: 'release-auditor', role: 'coordinate a repository release audit' },
        { id: 'test-runner', role: 'run approved verification commands' },
        { id: 'static-analysis-reviewer', role: 'inspect lint and typecheck evidence' },
        { id: 'evidence-validator', role: 'match hashed evidence to the approved commit' }
      ]
    })
    return
  }
  if (method === 'POST' && url.pathname === '/v1/missions') {
    authorizeApiRequest(request)
    const mission = await coordinator.createMission(await readJson(request))
    sendJson(response, 202, mission)
    return
  }
  if (method === 'POST' && url.pathname === '/v1/webhooks/github') {
    const missionRequest = githubWebhookMission(
      request.headers,
      await readBody(request),
      configuredRepositoryAuditPolicies()
    )
    const mission = missionRequest ? await coordinator.createMission(missionRequest) : null
    sendJson(response, 202, mission ?? { accepted: true, missionCreated: false })
    return
  }
  if (method === 'POST' && url.pathname === '/v1/webhooks/gitlab') {
    const missionRequest = gitlabWebhookMission(
      request.headers,
      await readBody(request),
      configuredRepositoryAuditPolicies()
    )
    const mission = missionRequest ? await coordinator.createMission(missionRequest) : null
    sendJson(response, 202, mission ?? { accepted: true, missionCreated: false })
    return
  }
  if (method === 'POST' && url.pathname === '/internal/run-mission') {
    authorizeInternalRequest(request)
    const { missionId } = internalRunSchema.parse(await readJson(request))
    sendJson(response, 200, await coordinator.planMission(missionId))
    return
  }
  if (method === 'POST' && url.pathname === '/v1/host/claim-next') {
    const claimedBy = authorizeRoleRequest(request, 'HOST_API_TOKEN', 'HOST_ID')
    const { repositoryLabels } = hostClaimNextSchema.parse(await readJson(request))
    const mission = await coordinator.claimNextMission(claimedBy, repositoryLabels)
    sendJson(response, 200, mission)
    return
  }

  const missionMatch = url.pathname.match(/^\/v1\/missions\/([^/]+)$/u)
  if (method === 'GET' && missionMatch) {
    authorizeApiRequest(request)
    const mission = await coordinator.getMission(missionMatch[1])
    sendJson(response, mission ? 200 : 404, mission ?? { error: 'Mission not found' })
    return
  }

  const approvalMatch = url.pathname.match(/^\/v1\/missions\/([^/]+)\/approval$/u)
  if (method === 'POST' && approvalMatch) {
    const approvedBy = authorizeRoleRequest(request, 'OWNER_API_TOKEN', 'OWNER_ID')
    sendJson(response, 200, await coordinator.approveMission(approvalMatch[1], approvedBy))
    return
  }

  const claimMatch = url.pathname.match(/^\/v1\/missions\/([^/]+)\/claim$/u)
  if (method === 'POST' && claimMatch) {
    const claimedBy = authorizeRoleRequest(request, 'HOST_API_TOKEN', 'HOST_ID')
    sendJson(response, 200, await coordinator.claimMission(claimMatch[1], claimedBy))
    return
  }

  const completionMatch = url.pathname.match(/^\/v1\/missions\/([^/]+)\/completion$/u)
  if (method === 'POST' && completionMatch) {
    const claimedBy = authorizeRoleRequest(request, 'HOST_API_TOKEN', 'HOST_ID')
    sendJson(
      response,
      200,
      await coordinator.completeMission(completionMatch[1], claimedBy, await readJson(request))
    )
    return
  }

  const heartbeatMatch = url.pathname.match(/^\/v1\/missions\/([^/]+)\/heartbeat$/u)
  if (method === 'POST' && heartbeatMatch) {
    const claimedBy = authorizeRoleRequest(request, 'HOST_API_TOKEN', 'HOST_ID')
    sendJson(response, 200, await coordinator.renewMissionLease(heartbeatMatch[1], claimedBy))
    return
  }

  sendJson(response, 404, { error: 'Route not found' })
}

function authorizeApiRequest(request: IncomingMessage): void {
  authorizeRoleRequest(request, 'API_TOKEN', 'API_CALLER_ID')
}

function authorizeRoleRequest(
  request: IncomingMessage,
  tokenEnvironmentName: string,
  identityEnvironmentName: string
): string {
  if (process.env.LOCAL_DEMO === '1') {
    return process.env[identityEnvironmentName] ?? `local:${identityEnvironmentName.toLowerCase()}`
  }
  const expected = process.env[tokenEnvironmentName]
  const supplied = request.headers.authorization
  if (!expected || supplied !== `Bearer ${expected}`) {
    throw new Error('API authentication failed')
  }
  return process.env[identityEnvironmentName] ?? identityEnvironmentName.toLowerCase()
}

function authorizeInternalRequest(request: IncomingMessage): void {
  if (process.env.LOCAL_DEMO === '1') {
    return
  }
  const expected = process.env.INTERNAL_TASK_TOKEN
  if (!expected || request.headers['x-neomux-task-token'] !== expected) {
    throw new Error('Internal task authentication failed')
  }
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const body = await readBody(request)
  return body.length > 0 ? JSON.parse(body.toString('utf8')) : {}
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 64 * 1024) {
      throw new Error('Request body exceeds 64 KiB')
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks)
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const value = JSON.stringify(body)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(value)
  })
  response.end(value)
}

function sendHtml(response: ServerResponse, body: string): void {
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Content-Security-Policy':
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'"
  })
  response.end(body)
}

function statusForError(error: unknown): number {
  if (error instanceof WebhookAuthenticationError) {
    return 401
  }
  if (error instanceof WebhookRequestError) {
    return 400
  }
  const message = errorMessage(error)
  if (message.includes('not found')) {
    return 404
  }
  if (
    message.includes('not awaiting') ||
    message.includes('not approved') ||
    message.includes('not executing') ||
    message.includes('claimed by another host') ||
    message.includes('lease') ||
    message.includes('expected status')
  ) {
    return 409
  }
  if (message.includes('authentication')) {
    return 401
  }
  return 500
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
