import { CloudTasksClient, protos } from '@google-cloud/tasks'

export type MissionWorkQueue = {
  enqueue(missionId: string): Promise<void>
}

export class CloudTasksMissionWorkQueue implements MissionWorkQueue {
  private readonly client = new CloudTasksClient()

  async enqueue(missionId: string): Promise<void> {
    const project = requiredEnvironmentValue('GOOGLE_CLOUD_PROJECT')
    const location = process.env.CLOUD_TASKS_LOCATION ?? 'us-central1'
    const queue = process.env.CLOUD_TASKS_QUEUE ?? 'neomux-missions'
    const serviceUrl = requiredEnvironmentValue('CLOUD_RUN_SERVICE_URL')
    const internalToken = requiredEnvironmentValue('INTERNAL_TASK_TOKEN')
    const serviceAccountEmail = process.env.CLOUD_TASKS_SERVICE_ACCOUNT
    const parent = this.client.queuePath(project, location, queue)
    const body = Buffer.from(JSON.stringify({ missionId })).toString('base64')

    await this.client.createTask({
      parent,
      task: {
        httpRequest: {
          httpMethod: protos.google.cloud.tasks.v2.HttpMethod.POST,
          url: `${serviceUrl}/internal/run-mission`,
          headers: {
            'Content-Type': 'application/json',
            'X-NeoMux-Task-Token': internalToken
          },
          body,
          ...(serviceAccountEmail
            ? { oidcToken: { serviceAccountEmail, audience: serviceUrl } }
            : {})
        }
      }
    })
  }
}

export class ImmediateMissionWorkQueue implements MissionWorkQueue {
  constructor(private readonly handler: (missionId: string) => Promise<void>) {}

  async enqueue(missionId: string): Promise<void> {
    await this.handler(missionId)
  }
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
