import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const gcloudCommand = 'gcloud'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const project = required('GOOGLE_CLOUD_PROJECT')
const region = process.env.GOOGLE_CLOUD_REGION ?? 'us-central1'
const repository = process.env.ARTIFACT_REGISTRY_REPOSITORY ?? 'proofrunner'
const service = process.env.CLOUD_RUN_SERVICE ?? 'proofrunner'
const serviceAccount = process.env.CLOUD_RUN_SERVICE_ACCOUNT
const queue = process.env.CLOUD_TASKS_QUEUE ?? 'proofrunner-missions'
const tag = process.env.IMAGE_TAG ?? new Date().toISOString().replaceAll(/[-:.TZ]/gu, '')
const image = `${region}-docker.pkg.dev/${project}/${repository}/${service}:${tag}`
const rootArguments = ['--project', project, '--quiet']
const githubWebhookEnabled = process.env.ENABLE_GITHUB_WEBHOOK === '1'
const gitlabWebhookEnabled = process.env.ENABLE_GITLAB_WEBHOOK === '1'
const repositoryPolicies = process.env.PROOFRUNNER_REPOSITORY_POLICIES?.trim()
if ((githubWebhookEnabled || gitlabWebhookEnabled) && !repositoryPolicies) {
  throw new Error('PROOFRUNNER_REPOSITORY_POLICIES is required when provider webhooks are enabled')
}

run(gcloudCommand, [
  'services',
  'enable',
  'run.googleapis.com',
  'cloudbuild.googleapis.com',
  'artifactregistry.googleapis.com',
  'aiplatform.googleapis.com',
  'firestore.googleapis.com',
  'cloudtasks.googleapis.com',
  'secretmanager.googleapis.com',
  ...rootArguments
])

ensureResource(
  ['artifacts', 'repositories', 'describe', repository, '--location', region, ...rootArguments],
  [
    'artifacts',
    'repositories',
    'create',
    repository,
    '--repository-format',
    'docker',
    '--location',
    region,
    ...rootArguments
  ]
)
ensureResource(
  ['tasks', 'queues', 'describe', queue, '--location', region, ...rootArguments],
  ['tasks', 'queues', 'create', queue, '--location', region, ...rootArguments]
)
assertResource(
  ['firestore', 'databases', 'describe', '--database=(default)', ...rootArguments],
  'Create the default Firestore Native database in the intended data-residency location before deploying.'
)

const secrets = [
  'proofrunner-internal-task-token',
  'proofrunner-api-token',
  'proofrunner-owner-token',
  'proofrunner-host-token'
]
if (githubWebhookEnabled) {
  secrets.push('proofrunner-github-webhook-secret')
}
if (gitlabWebhookEnabled) {
  secrets.push('proofrunner-gitlab-webhook-secret')
}
for (const secret of secrets) {
  assertResource(
    ['secrets', 'describe', secret, ...rootArguments],
    `Create Secret Manager secret ${secret} with an enabled version before deploying.`
  )
  if (serviceAccount) {
    run(gcloudCommand, [
      'secrets',
      'add-iam-policy-binding',
      secret,
      '--member',
      `serviceAccount:${serviceAccount}`,
      '--role',
      'roles/secretmanager.secretAccessor',
      ...rootArguments
    ])
  }
}

const runtimeEnvironment = [
  `GOOGLE_CLOUD_PROJECT=${project}`,
  'VERTEX_AI_LOCATION=global',
  `CLOUD_TASKS_LOCATION=${region}`,
  `CLOUD_TASKS_QUEUE=${queue}`,
  'GEMINI_MODEL=gemini-3.5-flash'
]
if (repositoryPolicies) {
  runtimeEnvironment.push(
    `PROOFRUNNER_REPOSITORY_POLICIES_BASE64=${Buffer.from(repositoryPolicies).toString('base64')}`
  )
}
const runtimeSecrets = [
  'INTERNAL_TASK_TOKEN=proofrunner-internal-task-token:latest',
  'API_TOKEN=proofrunner-api-token:latest',
  'OWNER_API_TOKEN=proofrunner-owner-token:latest',
  'HOST_API_TOKEN=proofrunner-host-token:latest'
]
if (githubWebhookEnabled) {
  runtimeSecrets.push('GITHUB_WEBHOOK_SECRET=proofrunner-github-webhook-secret:latest')
}
if (gitlabWebhookEnabled) {
  runtimeSecrets.push('GITLAB_WEBHOOK_SECRET=proofrunner-gitlab-webhook-secret:latest')
}

run(gcloudCommand, [
  'builds',
  'submit',
  '--config',
  'cloudbuild.yaml',
  '--substitutions',
  `_IMAGE=${image}`,
  ...rootArguments,
  '.'
])

const serviceAccountArguments = serviceAccount ? ['--service-account', serviceAccount] : []
run(gcloudCommand, [
  'run',
  'deploy',
  service,
  '--image',
  image,
  '--region',
  region,
  '--allow-unauthenticated',
  '--set-env-vars',
  runtimeEnvironment.join(','),
  '--set-secrets',
  runtimeSecrets.join(','),
  ...serviceAccountArguments,
  ...rootArguments
])

const serviceDescription = JSON.parse(
  output(gcloudCommand, [
    'run',
    'services',
    'describe',
    service,
    '--region',
    region,
    '--format=json',
    ...rootArguments
  ])
)
const serviceUrl = serviceDescription.status?.address?.url
if (!serviceUrl) {
  throw new Error('Cloud Run did not return an active service URL')
}
run(gcloudCommand, [
  'run',
  'services',
  'update',
  service,
  '--region',
  region,
  '--update-env-vars',
  `CLOUD_RUN_SERVICE_URL=${serviceUrl}`,
  ...rootArguments
])

await waitForHealth(serviceUrl)
console.log(`ProofRunner deployed: ${serviceUrl}`)

function ensureResource(describeArguments, createArguments) {
  const result = spawnProcess(gcloudCommand, describeArguments, {
    stdio: 'ignore',
    shell: false
  })
  if (result.status !== 0) {
    run(gcloudCommand, createArguments)
  }
}

function assertResource(arguments_, message) {
  const result = spawnProcess(gcloudCommand, arguments_, { stdio: 'ignore', shell: false })
  if (result.status !== 0) {
    throw new Error(message)
  }
}

function output(command, arguments_) {
  const result = spawnProcess(command, arguments_, {
    encoding: 'utf8',
    shell: false
  })
  if (result.status !== 0) {
    throw new Error(result.stderr || `${command} failed with ${result.status}`)
  }
  return result.stdout.trim()
}

function run(command, arguments_) {
  const result = spawnProcess(command, arguments_, { stdio: 'inherit', shell: false })
  if (result.status !== 0) {
    throw new Error(`${command} failed with ${result.status}`)
  }
}

function spawnProcess(command, arguments_, options) {
  if (command === gcloudCommand && process.platform === 'win32') {
    return spawnSync(
      process.env.ComSpec ?? 'cmd.exe',
      ['/d', '/s', '/c', 'gcloud.cmd', ...arguments_],
      options
    )
  }
  return spawnSync(command, arguments_, options)
}

async function waitForHealth(serviceUrl) {
  let lastStatus = 'unreachable'
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      const response = await fetch(`${serviceUrl}/health`)
      lastStatus = String(response.status)
      if (response.ok) {
        return
      }
    } catch (error) {
      lastStatus = error instanceof Error ? error.message : String(error)
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000))
  }
  throw new Error(`Deployment health check failed: ${lastStatus}`)
}

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
