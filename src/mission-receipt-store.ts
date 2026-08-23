import { Firestore } from '@google-cloud/firestore'

import type { MissionReceipt, MissionStatus } from './mission-contract.js'

const MAX_EXECUTION_ATTEMPTS = 3

export type MissionClaimRequest = {
  hostId: string
  repositoryLabels: string[]
  now: string
  leaseExpiresAt: string
}

export type MissionReceiptStore = {
  create(receipt: MissionReceipt): Promise<void>
  get(id: string): Promise<MissionReceipt | null>
  transition(
    id: string,
    expectedStatus: MissionStatus,
    patch: Partial<MissionReceipt>
  ): Promise<MissionReceipt>
  claimNext(request: MissionClaimRequest): Promise<MissionReceipt | null>
  renewLease(id: string, hostId: string, leaseExpiresAt: string): Promise<MissionReceipt>
}

export class FirestoreMissionReceiptStore implements MissionReceiptStore {
  private readonly firestore = new Firestore()
  private readonly collection = process.env.MISSION_COLLECTION ?? 'neomux-missions'

  async create(receipt: MissionReceipt): Promise<void> {
    await this.firestore.collection(this.collection).doc(receipt.id).create(receipt)
  }

  async get(id: string): Promise<MissionReceipt | null> {
    const snapshot = await this.firestore.collection(this.collection).doc(id).get()
    return snapshot.exists ? (snapshot.data() as MissionReceipt) : null
  }

  async transition(
    id: string,
    expectedStatus: MissionStatus,
    patch: Partial<MissionReceipt>
  ): Promise<MissionReceipt> {
    const reference = this.firestore.collection(this.collection).doc(id)
    return this.firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference)
      if (!snapshot.exists) {
        throw new Error(`Mission ${id} was not found`)
      }
      const receipt = snapshot.data() as MissionReceipt
      assertExpectedStatus(receipt, expectedStatus)
      const updated = { ...receipt, ...patch, updatedAt: new Date().toISOString() }
      transaction.set(reference, updated)
      return updated
    })
  }

  async claimNext(request: MissionClaimRequest): Promise<MissionReceipt | null> {
    const collection = this.firestore.collection(this.collection)
    return this.firestore.runTransaction(async (transaction) => {
      const approved = await transaction.get(collection.where('status', '==', 'approved').limit(50))
      let candidate = approved.docs
        .map((snapshot) => snapshot.data() as MissionReceipt)
        .find((receipt) => request.repositoryLabels.includes(receipt.request.repositoryLabel))
      if (!candidate) {
        const executing = await transaction.get(
          collection.where('status', '==', 'executing').limit(50)
        )
        const expired = executing.docs
          .map((snapshot) => snapshot.data() as MissionReceipt)
          .filter(
            (receipt) =>
              request.repositoryLabels.includes(receipt.request.repositoryLabel) &&
              Boolean(receipt.leaseExpiresAt && receipt.leaseExpiresAt <= request.now)
          )
        for (const exhausted of expired.filter(
          (receipt) => (receipt.executionAttempt ?? 0) >= MAX_EXECUTION_ATTEMPTS
        )) {
          transaction.set(collection.doc(exhausted.id), exhaustedReceipt(exhausted, request.now))
        }
        candidate = expired.find(
          (receipt) => (receipt.executionAttempt ?? 0) < MAX_EXECUTION_ATTEMPTS
        )
      }
      if (!candidate) {
        return null
      }
      const updated = claimedReceipt(candidate, request)
      transaction.set(collection.doc(candidate.id), updated)
      return updated
    })
  }

  async renewLease(id: string, hostId: string, leaseExpiresAt: string): Promise<MissionReceipt> {
    const reference = this.firestore.collection(this.collection).doc(id)
    return this.firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference)
      if (!snapshot.exists) {
        throw new Error(`Mission ${id} was not found`)
      }
      const receipt = snapshot.data() as MissionReceipt
      assertLeaseOwner(receipt, hostId)
      const updated = { ...receipt, leaseExpiresAt, updatedAt: new Date().toISOString() }
      transaction.set(reference, updated)
      return updated
    })
  }
}

export class MemoryMissionReceiptStore implements MissionReceiptStore {
  private readonly receipts = new Map<string, MissionReceipt>()

  async create(receipt: MissionReceipt): Promise<void> {
    if (this.receipts.has(receipt.id)) {
      throw new Error(`Mission ${receipt.id} already exists`)
    }
    this.receipts.set(receipt.id, structuredClone(receipt))
  }

  async get(id: string): Promise<MissionReceipt | null> {
    const receipt = this.receipts.get(id)
    return receipt ? structuredClone(receipt) : null
  }

  async transition(
    id: string,
    expectedStatus: MissionStatus,
    patch: Partial<MissionReceipt>
  ): Promise<MissionReceipt> {
    const receipt = this.receipts.get(id)
    if (!receipt) {
      throw new Error(`Mission ${id} was not found`)
    }
    assertExpectedStatus(receipt, expectedStatus)
    const updated = { ...receipt, ...patch, updatedAt: new Date().toISOString() }
    this.receipts.set(id, updated)
    return structuredClone(updated)
  }

  async claimNext(request: MissionClaimRequest): Promise<MissionReceipt | null> {
    for (const receipt of this.receipts.values()) {
      if (
        request.repositoryLabels.includes(receipt.request.repositoryLabel) &&
        receipt.status === 'executing' &&
        receipt.leaseExpiresAt &&
        receipt.leaseExpiresAt <= request.now &&
        (receipt.executionAttempt ?? 0) >= MAX_EXECUTION_ATTEMPTS
      ) {
        this.receipts.set(receipt.id, exhaustedReceipt(receipt, request.now))
      }
    }
    const candidate = [...this.receipts.values()].find(
      (receipt) =>
        request.repositoryLabels.includes(receipt.request.repositoryLabel) &&
        (receipt.status === 'approved' ||
          (receipt.status === 'executing' &&
            Boolean(receipt.leaseExpiresAt && receipt.leaseExpiresAt <= request.now) &&
            (receipt.executionAttempt ?? 0) < MAX_EXECUTION_ATTEMPTS))
    )
    if (!candidate) {
      return null
    }
    const updated = claimedReceipt(candidate, request)
    this.receipts.set(candidate.id, updated)
    return structuredClone(updated)
  }

  async renewLease(id: string, hostId: string, leaseExpiresAt: string): Promise<MissionReceipt> {
    const receipt = this.receipts.get(id)
    if (!receipt) {
      throw new Error(`Mission ${id} was not found`)
    }
    assertLeaseOwner(receipt, hostId)
    const updated = { ...receipt, leaseExpiresAt, updatedAt: new Date().toISOString() }
    this.receipts.set(id, updated)
    return structuredClone(updated)
  }
}

function claimedReceipt(receipt: MissionReceipt, request: MissionClaimRequest): MissionReceipt {
  return {
    ...receipt,
    status: 'executing',
    claimedBy: request.hostId,
    claimedAt: request.now,
    leaseExpiresAt: request.leaseExpiresAt,
    executionAttempt: (receipt.executionAttempt ?? 0) + 1,
    updatedAt: request.now
  }
}

function exhaustedReceipt(receipt: MissionReceipt, now: string): MissionReceipt {
  return {
    ...receipt,
    status: 'failed',
    error: `Execution lease expired after ${MAX_EXECUTION_ATTEMPTS} attempts`,
    updatedAt: now
  }
}

function assertLeaseOwner(receipt: MissionReceipt, hostId: string): void {
  if (receipt.status !== 'executing' || receipt.claimedBy !== hostId) {
    throw new Error(`Mission ${receipt.id} lease is not owned by ${hostId}`)
  }
}

function assertExpectedStatus(receipt: MissionReceipt, expectedStatus: MissionStatus): void {
  if (receipt.status !== expectedStatus) {
    throw new Error(
      `Mission ${receipt.id} expected status ${expectedStatus} but was ${receipt.status}`
    )
  }
}
