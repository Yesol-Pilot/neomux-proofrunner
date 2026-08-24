import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from '@playwright/test'

import { createDemoCaptureStage } from './demo-capture-stage-server.mjs'

const packageDirectory = fileURLToPath(new URL('../', import.meta.url))
const durationSeconds = boundedInteger('PROOFRUNNER_DEMO_SECONDS', 239, 60, 239)
const preRollSeconds = boundedInteger('PROOFRUNNER_DEMO_PREROLL_SECONDS', 5, 0, 30)
const postRollSeconds = boundedInteger('PROOFRUNNER_DEMO_POSTROLL_SECONDS', 8, 0, 90)
const recordOnly = process.env.PROOFRUNNER_DEMO_RECORD_ONLY === '1'
const timestamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
const outputPath =
  process.env.PROOFRUNNER_DEMO_OUTPUT ??
  join(packageDirectory, 'demo-captures', `proofrunner-demo-${timestamp}.mp4`)

if (process.platform !== 'win32') {
  throw new Error('Automated demo capture currently supports Windows only')
}
if (process.env.PROOFRUNNER_SYNTHETIC_WEBHOOK === '1') {
  throw new Error('Recorded demos must use a real provider-originated webhook')
}
if (process.env.PROOFRUNNER_DEMO_AUDIO_DEVICE?.trim()) {
  throw new Error('The privacy-isolated capture path records silent video for subtitle upload')
}
if (existsSync(outputPath)) {
  throw new Error(`Refusing to overwrite existing capture: ${outputPath}`)
}

requireCommand('ffmpeg', ['-version'])
requireCommand('ffprobe', ['-version'])
validateDemoEnvironment()
mkdirSync(dirname(outputPath), { recursive: true })

const stage = await createDemoCaptureStage()
const videoDirectory = mkdtempSync(join(tmpdir(), 'proofrunner-video-'))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({
  recordVideo: { dir: videoDirectory, size: { height: 720, width: 1280 } },
  viewport: { height: 720, width: 1280 }
})
const page = await context.newPage()
const video = page.video()
let workflowExitCode = 0
let sourceVideoPath

console.log(`Recording privacy-isolated browser video to ${outputPath}`)
try {
  await page.goto(stage.url, { waitUntil: 'networkidle' })
  await delay(preRollSeconds * 1_000)
  if (recordOnly) {
    await delay((durationSeconds - preRollSeconds) * 1_000)
  } else {
    stage.setState({ phase: 'running' })
    const workflowResult = await runLiveWorkflow()
    workflowExitCode = workflowResult.code
    if (!workflowResult.proof) {
      throw new Error('Live proof output did not contain two provider verdicts')
    }
    stage.setState({ phase: 'results', ...workflowResult.proof })
    await delay(postRollSeconds * 1_000)
  }
} finally {
  await page.close()
  await context.close()
  await browser.close()
  await stage.close()
  sourceVideoPath = await video.path()
}

convertCapture(sourceVideoPath, outputPath)
validateCapture()
rmSync(videoDirectory, { force: true, recursive: true })

if (workflowExitCode !== 0) {
  throw new Error(`Live proof workflow exited with code ${workflowExitCode}`)
}

function runLiveWorkflow() {
  return new Promise((resolve, reject) => {
    const command = process.env.ComSpec ?? 'cmd.exe'
    const workflow = spawn(command, ['/d', '/s', '/c', 'pnpm.cmd', 'prove:live'], {
      cwd: packageDirectory,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })
    let output = ''
    workflow.stdout.on('data', (chunk) => {
      output += chunk
      process.stdout.write(chunk)
    })
    workflow.stderr.on('data', (chunk) => process.stderr.write(chunk))
    workflow.once('error', reject)
    workflow.once('exit', (code) =>
      resolve({
        code: code ?? 1,
        proof: parseLiveProof(output)
      })
    )
  })
}

function convertCapture(sourcePath, destinationPath) {
  const result = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      sourcePath,
      '-c:v',
      'libx264',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      destinationPath
    ],
    { cwd: packageDirectory, encoding: 'utf8', windowsHide: true }
  )
  if (result.status !== 0) {
    throw new Error(`FFmpeg could not convert the browser recording: ${result.stderr.trim()}`)
  }
  console.log(`Capture saved: ${destinationPath}`)
}

function boundedInteger(name, fallback, minimum, maximum) {
  const value = Number.parseInt(process.env[name] ?? `${fallback}`, 10)
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`)
  }
  return value
}

function requireCommand(command, arguments_) {
  const result = spawnSync(command, arguments_, {
    cwd: packageDirectory,
    encoding: 'utf8',
    windowsHide: true
  })
  if (result.status !== 0) {
    throw new Error(`${command} is required for automated capture`)
  }
}

function validateDemoEnvironment() {
  const expectedRepository = process.env.GITHUB_REPOSITORY?.trim()
  if (!expectedRepository) {
    throw new Error('GITHUB_REPOSITORY is required for recorded provider proof')
  }
  if (!process.env.GOOGLE_CLOUD_PROJECT?.trim()) {
    throw new Error('GOOGLE_CLOUD_PROJECT is required for recorded provider proof')
  }
  const actualRepository = commandOutput('gh', [
    'repo',
    'view',
    '--json',
    'nameWithOwner',
    '--jq',
    '.nameWithOwner'
  ])
  if (actualRepository.toLowerCase() !== expectedRepository.toLowerCase()) {
    throw new Error(`Run capture from a clean ${expectedRepository} clone, not ${actualRepository}`)
  }
  if (commandOutput('git', ['status', '--porcelain'])) {
    throw new Error('Recorded provider proof requires a clean repository checkout')
  }
  const authentication = JSON.parse(
    commandOutput('gh', ['auth', 'status', '--active', '-h', 'github.com', '--json', 'hosts'])
  )
  const activeAccount = authentication.hosts?.['github.com']?.find(
    (account) => account.active === true && account.state === 'success'
  )
  const scopes = new Set(
    String(activeAccount?.scopes ?? '')
      .split(',')
      .map((scope) => scope.trim())
      .filter(Boolean)
  )
  if (!scopes.has('admin:repo_hook')) {
    throw new Error('GitHub CLI requires admin:repo_hook before recorded provider proof')
  }
  if (!existsSync(join(packageDirectory, 'dist', 'proofrunner-host.js'))) {
    throw new Error('Run pnpm build before starting automated capture')
  }
}

function parseLiveProof(output) {
  const marker = '\n{\n  "serviceUrl"'
  const start = output.lastIndexOf(marker)
  if (start < 0) {
    return undefined
  }
  try {
    const proof = JSON.parse(output.slice(start + 1).trim())
    if (!proof.serviceUrl || !Array.isArray(proof.evidence) || proof.evidence.length !== 2) {
      return undefined
    }
    return { evidence: proof.evidence, serviceUrl: proof.serviceUrl }
  } catch {
    return undefined
  }
}

function commandOutput(command, arguments_) {
  const result = spawnSync(command, arguments_, {
    cwd: packageDirectory,
    encoding: 'utf8',
    windowsHide: true
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${arguments_.join(' ')} failed`)
  }
  return result.stdout.trim()
}

function validateCapture() {
  const result = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', outputPath],
    { cwd: packageDirectory, encoding: 'utf8', windowsHide: true }
  )
  if (result.status !== 0) {
    throw new Error('ffprobe could not validate the recorded video')
  }
  const duration = Number.parseFloat(JSON.parse(result.stdout).format?.duration)
  if (!Number.isFinite(duration) || duration <= 1 || duration > 240) {
    throw new Error(`Recorded duration is invalid: ${duration}`)
  }
  console.log(`Validated capture duration: ${duration.toFixed(2)}s`)
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
