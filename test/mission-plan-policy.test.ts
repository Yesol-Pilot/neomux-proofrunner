import { describe, expect, it } from 'vitest'

import { sampleMissionRequest } from '../src/mission-coordinator.js'
import { enforceMissionPlanPolicy } from '../src/mission-plan-policy.js'

describe('mission plan policy', () => {
  it('raises model-labelled low risk work when deterministic policy finds a deployment', () => {
    const plan = enforceMissionPlanPolicy(sampleMissionRequest(), {
      summary: 'Verify and deploy.',
      steps: [
        {
          id: 'deploy',
          title: 'Deploy to production',
          objective: 'Deploy the verified artifact.',
          agentRole: 'release-auditor',
          risk: 'low',
          dependsOn: [],
          expectedEvidence: ['owner-approval']
        }
      ]
    })

    expect(plan.steps[0]?.risk).toBe('high')
  })

  it('rejects dependency cycles before a plan can be approved', () => {
    expect(() =>
      enforceMissionPlanPolicy(sampleMissionRequest(), {
        summary: 'Cyclic plan.',
        steps: [
          {
            id: 'one',
            title: 'First',
            objective: 'Wait for the second step.',
            agentRole: 'test-runner',
            risk: 'low',
            dependsOn: ['two'],
            expectedEvidence: ['command-exit-code']
          },
          {
            id: 'two',
            title: 'Second',
            objective: 'Wait for the first step.',
            agentRole: 'evidence-validator',
            risk: 'low',
            dependsOn: ['one'],
            expectedEvidence: ['output-sha256']
          }
        ]
      })
    ).toThrow('dependency cycle')
  })

  it('rejects unregistered agent roles', () => {
    expect(() =>
      enforceMissionPlanPolicy(sampleMissionRequest(), {
        summary: 'Unknown role.',
        steps: [
          {
            id: 'unknown',
            title: 'Unknown',
            objective: 'Run with an unregistered role.',
            agentRole: 'general-autonomous-agent',
            risk: 'low',
            dependsOn: [],
            expectedEvidence: ['ready-or-blocked-verdict']
          }
        ]
      })
    ).toThrow('is not registered')
  })

  it('rejects model claims for capabilities the host does not provide', () => {
    expect(() =>
      enforceMissionPlanPolicy(sampleMissionRequest(), {
        summary: 'Run verification in a container sandbox.',
        steps: [
          {
            id: 'verify',
            title: 'Verify',
            objective: 'Capture the approved command exit code.',
            agentRole: 'test-runner',
            risk: 'low',
            dependsOn: [],
            expectedEvidence: ['command-exit-code']
          }
        ]
      })
    ).toThrow('unsupported capability')
  })
})
