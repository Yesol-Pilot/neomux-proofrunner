import { spawnSync } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDirectory = fileURLToPath(new URL('../', import.meta.url))
const repository = required('GITHUB_STANDALONE_REPOSITORY')
const commitMessage =
  process.env.STANDALONE_COMMIT_MESSAGE ??
  "Launch ProofRunner's contest-period autonomous release auditor"
const updateExisting = process.env.STANDALONE_UPDATE === '1'
const excludedPrefixes = ['demo-captures/', 'dist/', 'node_modules/', 'submission/modoo-startup/']
const excludedFiles = new Set(['.env', '.DS_Store'])

const existingRepository = gh(
  ['repo', 'view', repository, '--json', 'nameWithOwner'],
  undefined,
  true
)
if (!existingRepository) {
  gh([
    'repo',
    'create',
    repository,
    '--public',
    '--description',
    'An autonomous, evidence-backed release auditor built with Gemini 3.5 and Google Cloud'
  ])
}
const existingRef = gh(['api', `repos/${repository}/git/ref/heads/main`], undefined, true)
if (existingRef && !updateExisting) {
  throw new Error(`Repository ${repository} already has a main branch; refusing to rewrite it`)
}

let bootstrapCommit
if (!existingRef) {
  const readme = await readFile(resolve(packageDirectory, 'README.md'))
  const bootstrap = gh(
    ['api', `repos/${repository}/contents/README.md`, '-X', 'PUT', '--input', '-'],
    JSON.stringify({
      message: 'Establish the ProofRunner contest-period repository',
      content: readme.toString('base64'),
      branch: 'main'
    })
  )
  bootstrapCommit = bootstrap.commit.sha
}
const parentCommit = existingRef?.object.sha ?? bootstrapCommit
const baseCommit = gh(['api', `repos/${repository}/git/commits/${parentCommit}`])

const files = await repositoryFiles(packageDirectory)
const tree = await Promise.all(
  files.map(async (absolutePath) => {
    const path = relative(packageDirectory, absolutePath).split(sep).join('/')
    const content = await readFile(absolutePath)
    const text = content.toString('utf8')
    if (!Buffer.from(text, 'utf8').equals(content)) {
      throw new Error(`Standalone publisher only accepts UTF-8 source files: ${path}`)
    }
    return { path, mode: '100644', type: 'blob', content: text }
  })
)

const createdTree = gh(
  ['api', `repos/${repository}/git/trees`, '-X', 'POST', '--input', '-'],
  JSON.stringify({ base_tree: baseCommit.tree.sha, tree })
)
const commit = gh(
  ['api', `repos/${repository}/git/commits`, '-X', 'POST', '--input', '-'],
  JSON.stringify({ message: commitMessage, tree: createdTree.sha, parents: [baseCommit.sha] })
)
gh(
  ['api', `repos/${repository}/git/refs/heads/main`, '-X', 'PATCH', '--input', '-'],
  JSON.stringify({ sha: commit.sha, force: false })
)
gh([
  'repo',
  'edit',
  repository,
  '--default-branch',
  'main',
  '--homepage',
  'https://proofrunner-u4sdedturq-uc.a.run.app/',
  '--add-topic',
  'gemini',
  '--add-topic',
  'google-cloud',
  '--add-topic',
  'ai-agents',
  '--add-topic',
  'hackathon'
])

console.log(
  JSON.stringify(
    {
      repository: `https://github.com/${repository}`,
      ...(bootstrapCommit ? { bootstrapCommit } : {}),
      commit: commit.sha,
      files: files.length
    },
    null,
    2
  )
)

async function repositoryFiles(directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolutePath = resolve(directory, entry.name)
    const path = relative(packageDirectory, absolutePath).split(sep).join('/')
    if (
      excludedFiles.has(path) ||
      (path.startsWith('.env.') && path !== '.env.example') ||
      excludedPrefixes.some((prefix) => path.startsWith(prefix))
    ) {
      continue
    }
    if (entry.isDirectory()) {
      files.push(...(await repositoryFiles(absolutePath)))
    } else if (entry.isFile()) {
      files.push(absolutePath)
    }
  }
  return files.sort()
}

function gh(arguments_, input, allowFailure = false) {
  const result = spawnSync('gh', arguments_, {
    cwd: packageDirectory,
    encoding: 'utf8',
    input,
    shell: false
  })
  if (result.status !== 0) {
    if (allowFailure) {
      return null
    }
    throw new Error(result.stderr || `gh ${arguments_.join(' ')} failed with ${result.status}`)
  }
  const output = result.stdout.trim()
  if (!output) {
    return {}
  }
  try {
    return JSON.parse(output)
  } catch {
    return output
  }
}

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
