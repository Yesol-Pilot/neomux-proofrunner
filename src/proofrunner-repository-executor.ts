import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'

import type { MissionReceipt } from './mission-contract.js'

const windowsCommandShims = new Set(['bun', 'bunx', 'npm', 'npx', 'pnpm', 'yarn', 'yarnpkg'])

export type RepositoryCommandResult = {
  exitCode: number
  outputPreview: string
  outputSha256: string
}

export type RepositoryCommandRunner = (
  repositoryPath: string,
  executable: string,
  args: string[]
) => Promise<RepositoryCommandResult>

export async function ensureMissionCommit(
  mission: MissionReceipt,
  repositoryPath: string,
  allowCheckout: boolean,
  runCommand: RepositoryCommandRunner = runRepositoryCommand
): Promise<string> {
  const initialCommit = await currentCommit(repositoryPath, runCommand)
  await assertCleanRepository(repositoryPath, runCommand)
  if (initialCommit === mission.request.commitSha) {
    return initialCommit
  }
  if (!allowCheckout) {
    throw new Error(`Repository is at ${initialCommit}, expected ${mission.request.commitSha}`)
  }
  const fetchArguments = ['fetch', '--no-tags', 'origin']
  if (mission.request.source?.ref) {
    fetchArguments.push(mission.request.source.ref)
  }
  assertSuccessfulGit(
    await runCommand(repositoryPath, 'git', fetchArguments),
    'fetch the mission commit'
  )
  assertSuccessfulGit(
    await runCommand(repositoryPath, 'git', ['checkout', '--detach', mission.request.commitSha]),
    'checkout the mission commit'
  )
  const checkedOutCommit = await currentCommit(repositoryPath, runCommand)
  if (checkedOutCommit !== mission.request.commitSha) {
    throw new Error(`Checked out ${checkedOutCommit}, expected ${mission.request.commitSha}`)
  }
  await assertCleanRepository(repositoryPath, runCommand)
  return checkedOutCommit
}

export async function runRepositoryCommand(
  repositoryPath: string,
  executable: string,
  args: string[]
): Promise<RepositoryCommandResult> {
  return new Promise((resolvePromise, reject) => {
    const usesWindowsShim = process.platform === 'win32' && windowsCommandShims.has(executable)
    const executablePath = usesWindowsShim ? (process.env.ComSpec ?? 'cmd.exe') : executable
    const executableArgs = usesWindowsShim ? ['/d', '/s', '/c', `${executable}.cmd`, ...args] : args
    const child = spawn(executablePath, executableArgs, {
      cwd: repositoryPath,
      env: process.env,
      shell: false,
      windowsHide: true
    })
    const outputHash = createHash('sha256')
    let outputPreview = ''
    const capture = (chunk: Buffer | string): void => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      outputHash.update(buffer)
      outputPreview = `${outputPreview}${buffer.toString('utf8')}`.slice(-2_000)
    }
    child.stdout.on('data', capture)
    child.stderr.on('data', capture)
    child.once('error', reject)
    child.once('close', (code) => {
      resolvePromise({
        exitCode: code ?? -1,
        outputPreview,
        outputSha256: outputHash.digest('hex')
      })
    })
  })
}

async function currentCommit(
  repositoryPath: string,
  runCommand: RepositoryCommandRunner
): Promise<string> {
  const result = await runCommand(repositoryPath, 'git', ['rev-parse', 'HEAD'])
  assertSuccessfulGit(result, 'read the current commit')
  return result.outputPreview.trim()
}

async function assertCleanRepository(
  repositoryPath: string,
  runCommand: RepositoryCommandRunner
): Promise<void> {
  const status = await runCommand(repositoryPath, 'git', ['status', '--porcelain'])
  assertSuccessfulGit(status, 'inspect repository changes')
  if (status.outputPreview.trim()) {
    throw new Error('Execution refused because the registered repository has changes')
  }
}

function assertSuccessfulGit(result: RepositoryCommandResult, operation: string): void {
  if (result.exitCode !== 0) {
    throw new Error(`Git could not ${operation}: ${result.outputPreview.trim()}`)
  }
}
