import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDemoCaptureStage } from './demo-capture-stage-server.mjs'

const packageDirectory = fileURLToPath(new URL('../', import.meta.url))
const durationSeconds = boundedInteger('PROOFRUNNER_DEMO_SECONDS', 239, 60, 239)
const preRollSeconds = boundedInteger('PROOFRUNNER_DEMO_PREROLL_SECONDS', 5, 0, 30)
const postRollSeconds = boundedInteger('PROOFRUNNER_DEMO_POSTROLL_SECONDS', 8, 0, 90)
const audioDevice = process.env.PROOFRUNNER_DEMO_AUDIO_DEVICE?.trim()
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
if (existsSync(outputPath)) {
  throw new Error(`Refusing to overwrite existing capture: ${outputPath}`)
}
requireCommand('ffmpeg', ['-version'])
requireCommand('ffprobe', ['-version'])
validateDemoEnvironment()
mkdirSync(dirname(outputPath), { recursive: true })

const stage = await createDemoCaptureStage()
const browserProfile = mkdtempSync(join(tmpdir(), 'proofrunner-demo-'))
const browser = spawn(
  chromeExecutable(),
  [
    `--user-data-dir=${browserProfile}`,
    '--no-first-run',
    '--disable-gpu',
    '--disable-direct-composition',
    '--disable-extensions',
    '--disable-features=Translate,MediaRouter',
    '--window-size=1280,720',
    `--app=${stage.url}`
  ],
  { stdio: 'ignore', windowsHide: false }
)
await delay(2_500)
if (browser.exitCode !== null) {
  throw new Error(`Chrome demo stage exited with code ${browser.exitCode}`)
}

const ffmpegArguments = [
  '-hide_banner',
  '-y',
  '-thread_queue_size',
  '1024',
  '-f',
  'gdigrab',
  '-framerate',
  '30',
  '-draw_mouse',
  '0',
  '-i',
  `title=${stage.title}`
]
if (audioDevice) {
  ffmpegArguments.push('-thread_queue_size', '1024', '-f', 'dshow', '-i', `audio=${audioDevice}`)
}
ffmpegArguments.push(
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '20',
  '-pix_fmt',
  'yuv420p',
  ...(audioDevice ? ['-c:a', 'aac', '-b:a', '160k'] : []),
  '-movflags',
  '+faststart',
  outputPath
)

console.log(`Recording isolated demo stage to ${outputPath}`)
console.log(
  audioDevice
    ? `Capturing narration from "${audioDevice}"`
    : 'No audio device configured; set PROOFRUNNER_DEMO_AUDIO_DEVICE for live narration'
)
const recorder = spawn('ffmpeg', ffmpegArguments, {
  cwd: packageDirectory,
  stdio: ['pipe', 'inherit', 'inherit'],
  windowsHide: true
})
let stopping = false
let workflowExitCode = 0
const maximumTimer = setTimeout(
  () => void stopRecorder('maximum duration reached'),
  durationSeconds * 1_000
)

process.once('SIGINT', () => void stopRecorder('operator stopped capture'))
process.once('SIGTERM', () => void stopRecorder('capture terminated'))

await delay(1_500)
if (recorder.exitCode !== null) {
  throw new Error(`FFmpeg exited before capture started with code ${recorder.exitCode}`)
}

try {
  console.log(`Pre-roll: ${preRollSeconds}s. Show the problem and architecture slide now.`)
  await delay(preRollSeconds * 1_000)
  if (!recordOnly) {
    stage.setState({ phase: 'running' })
    const workflowResult = await runLiveWorkflow()
    workflowExitCode = workflowResult.code
    if (!workflowResult.proof) {
      throw new Error('Live proof output did not contain two provider verdicts')
    }
    stage.setState({ phase: 'results', ...workflowResult.proof })
    console.log(`Post-roll: ${postRollSeconds}s. Show cloud proof and the end card now.`)
    await delay(postRollSeconds * 1_000)
  } else {
    console.log('Record-only mode is active; press Ctrl+C when the visual walkthrough is complete.')
    await new Promise((resolve) => recorder.once('exit', resolve))
  }
} finally {
  await stopRecorder('capture sequence complete')
  browser.kill()
  await stage.close()
  rmSync(browserProfile, { force: true, maxRetries: 5, recursive: true, retryDelay: 200 })
}
validateCapture()

if (workflowExitCode !== 0) {
  throw new Error(`Live proof workflow exited with code ${workflowExitCode}`)
}

function runLiveWorkflow() {
  return new Promise((resolve, reject) => {
    const usesWindowsShim = process.platform === 'win32'
    const command = usesWindowsShim ? (process.env.ComSpec ?? 'cmd.exe') : 'pnpm'
    const arguments_ = usesWindowsShim
      ? ['/d', '/s', '/c', 'pnpm.cmd', 'prove:live']
      : ['prove:live']
    const workflow = spawn(command, arguments_, {
      cwd: packageDirectory,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: false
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

async function stopRecorder(reason) {
  if (stopping) {
    return
  }
  stopping = true
  clearTimeout(maximumTimer)
  console.log(`Stopping recorder: ${reason}`)
  if (recorder.exitCode === null) {
    recorder.stdin.write('q')
    const forcedStop = setTimeout(() => recorder.kill(), 10_000)
    await new Promise((resolve) => recorder.once('exit', resolve))
    clearTimeout(forcedStop)
  }
  console.log(`Capture saved: ${outputPath}`)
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
    throw new Error(
      `Run capture from a clean ${expectedRepository} clone, not ${actualRepository || 'unknown'}`
    )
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

function chromeExecutable() {
  const configured = process.env.PROOFRUNNER_DEMO_BROWSER?.trim()
  const candidates = [
    configured,
    join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env.PROGRAMFILES ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env['PROGRAMFILES(X86)'] ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe')
  ].filter(Boolean)
  const executable = candidates.find((candidate) => existsSync(candidate))
  if (!executable) {
    throw new Error('Chrome is required for the isolated demo capture stage')
  }
  return executable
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
    return { serviceUrl: proof.serviceUrl, evidence: proof.evidence }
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
    {
      cwd: packageDirectory,
      encoding: 'utf8',
      windowsHide: true
    }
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
