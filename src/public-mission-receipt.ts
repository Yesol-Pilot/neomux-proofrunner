import type { MissionReceipt } from './mission-contract.js'

export function publicMissionReceipt(receipt: MissionReceipt): unknown {
  return {
    id: receipt.id,
    status: receipt.status,
    request: {
      repositoryLabel: receipt.request.repositoryLabel,
      commitSha: receipt.request.commitSha,
      verificationCommands: receipt.request.verificationCommands,
      source: receipt.request.source
    },
    plan: receipt.plan,
    approvalReason: receipt.approvalReason,
    approvedBy: receipt.approvedBy,
    claimedBy: receipt.claimedBy,
    claimedAt: receipt.claimedAt,
    executionAttempt: receipt.executionAttempt,
    verdict: receipt.verdict,
    resultSummary: receipt.resultSummary,
    evidence: receipt.evidence?.map((evidence) => ({
      kind: evidence.kind,
      executable: evidence.executable,
      args: evidence.args,
      exitCode: evidence.exitCode,
      outputSha256: evidence.outputSha256,
      durationMs: evidence.durationMs,
      observedAt: evidence.observedAt
    })),
    writeback: receipt.writeback,
    error: receipt.error,
    createdAt: receipt.createdAt,
    updatedAt: receipt.updatedAt
  }
}
