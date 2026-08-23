import { describe, expect, it } from 'vitest'

import { missionPlanSchema } from '../src/mission-contract.js'

describe('mission plan contract', () => {
  it('normalizes one exact evidence enum returned as a string', () => {
    const plan = missionPlanSchema.parse({
      summary: 'Verify one command.',
      steps: [
        {
          id: 'verify',
          title: 'Verify',
          objective: 'Run one approved verification command.',
          agentRole: 'test-runner',
          risk: 'low',
          dependsOn: [],
          expectedEvidence: 'command-exit-code'
        }
      ]
    })

    expect(plan.steps[0]?.expectedEvidence).toEqual(['command-exit-code'])
  })

  it('rejects evidence names outside the execution contract', () => {
    expect(() =>
      missionPlanSchema.parse({
        summary: 'Claim unsupported evidence.',
        steps: [
          {
            id: 'verify',
            title: 'Verify',
            objective: 'Claim a signed report.',
            agentRole: 'evidence-validator',
            risk: 'low',
            dependsOn: [],
            expectedEvidence: 'signed-report'
          }
        ]
      })
    ).toThrow()
  })
})
