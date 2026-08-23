import { describe, expect, it } from 'vitest'

import { redactExecutionOutput } from '../src/execution-output-redaction.js'

describe('execution output redaction', () => {
  it('removes repository, home, and bearer values from evidence previews', () => {
    const repository = 'C:\\Users\\demo\\repo'
    const output =
      'built C:\\Users\\demo\\repo\\dist and C:/Users/demo/repo/test from C:\\Users\\demo with Bearer private-token'

    expect(redactExecutionOutput(output, [repository, 'C:\\Users\\demo'])).toBe(
      'built [local-path]\\dist and [local-path]/test from [local-path] with Bearer [redacted]'
    )
  })
})
