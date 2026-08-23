import type { MissionPlan, MissionRequest } from './mission-contract.js'

const APPROVED_AGENT_ROLES = new Set([
  'release-auditor',
  'test-runner',
  'static-analysis-reviewer',
  'evidence-validator'
])

const HIGH_RISK_TERMS =
  /\b(deploy|publish|delete|remove|credential|secret|production|payment|purchase|send|upload|push|merge)\b/iu
const UNSUPPORTED_PLAN_CLAIMS =
  /\b(container|sandbox|signature|signed|attestation|telemetry|resource usage|artifact inspection|source inspection|generated report|xml report)\b/iu

export function enforceMissionPlanPolicy(request: MissionRequest, plan: MissionPlan): MissionPlan {
  validateStepGraph(plan)
  const planText = [
    plan.summary,
    ...plan.steps.flatMap((step) => [step.title, step.objective])
  ].join(' ')
  const unsupportedClaim = planText.match(UNSUPPORTED_PLAN_CLAIMS)?.[0]
  if (unsupportedClaim) {
    throw new Error(`Mission plan claims unsupported capability: ${unsupportedClaim}`)
  }
  return {
    ...plan,
    steps: plan.steps.map((step) => {
      if (!APPROVED_AGENT_ROLES.has(step.agentRole)) {
        throw new Error(`Agent role ${step.agentRole} is not registered`)
      }
      const policyText = `${request.goal} ${step.title} ${step.objective}`
      return HIGH_RISK_TERMS.test(policyText) ? { ...step, risk: 'high' } : step
    })
  }
}

function validateStepGraph(plan: MissionPlan): void {
  const ids = new Set<string>()
  for (const step of plan.steps) {
    if (ids.has(step.id)) {
      throw new Error(`Mission plan contains duplicate step id ${step.id}`)
    }
    ids.add(step.id)
  }
  for (const step of plan.steps) {
    for (const dependency of step.dependsOn) {
      if (!ids.has(dependency)) {
        throw new Error(`Step ${step.id} depends on unknown step ${dependency}`)
      }
      if (dependency === step.id) {
        throw new Error(`Step ${step.id} cannot depend on itself`)
      }
    }
  }
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const byId = new Map(plan.steps.map((step) => [step.id, step]))

  const visit = (id: string): void => {
    if (visiting.has(id)) {
      throw new Error(`Mission plan contains a dependency cycle at ${id}`)
    }
    if (visited.has(id)) {
      return
    }
    visiting.add(id)
    for (const dependency of byId.get(id)?.dependsOn ?? []) {
      visit(dependency)
    }
    visiting.delete(id)
    visited.add(id)
  }

  for (const id of ids) {
    visit(id)
  }
}
