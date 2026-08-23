import { GoogleGenAI } from '@google/genai'

import { missionPlanSchema, type MissionPlan, type MissionRequest } from './mission-contract.js'

const SYSTEM_INSTRUCTION = `You are the NeoMux ProofRunner release-audit planner.
Turn one repository verification goal into a bounded, auditable plan.
Return JSON only with: summary and steps.
Each step must include id, title, objective, agentRole, risk, dependsOn, and expectedEvidence.
Use only these agentRole values: release-auditor, test-runner, static-analysis-reviewer, evidence-validator.
Use only these expectedEvidence values: commit-sha-match, command-exit-code, output-sha256,
redacted-output-preview, owner-approval, ready-or-blocked-verdict.
expectedEvidence must always be a JSON array, even when a step expects only one evidence value.
Mark external writes, production changes, credential access, financial actions, and destructive actions high risk.
Use the supplied verification commands as the executable boundary.
Do not claim containers, sandboxes, signatures, attestations, telemetry, resource measurements,
artifact inspection, source inspection, or generated reports. ProofRunner does not provide them.
Plans must be dependency-aware and require command exit codes and hashed output rather than self-report.`

export type MissionPlanner = {
  createPlan(request: MissionRequest): Promise<MissionPlan>
}

export class GeminiMissionPlanner implements MissionPlanner {
  private readonly client: GoogleGenAI
  private readonly model: string

  constructor() {
    const project = requiredEnvironmentValue('GOOGLE_CLOUD_PROJECT')
    this.client = new GoogleGenAI({
      vertexai: true,
      project,
      location: process.env.VERTEX_AI_LOCATION ?? 'global'
    })
    this.model = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash'
  }

  async createPlan(request: MissionRequest): Promise<MissionPlan> {
    let lastError: unknown
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const contents =
        attempt === 0
          ? JSON.stringify(request)
          : `Retry the request using only the exact role and evidence enum values in the system instruction:\n${JSON.stringify(request)}`
      const response = await this.client.models.generateContent({
        model: this.model,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          temperature: 0.1
        }
      })
      const text = response.text
      if (!text) {
        lastError = new Error('Gemini returned an empty mission plan')
        continue
      }
      try {
        return missionPlanSchema.parse(JSON.parse(stripCodeFence(text)))
      } catch (error) {
        lastError = error
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Gemini returned an invalid plan')
  }
}

function stripCodeFence(value: string): string {
  return value.replace(/^```(?:json)?\s*/u, '').replace(/\s*```$/u, '')
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }
  return value
}
