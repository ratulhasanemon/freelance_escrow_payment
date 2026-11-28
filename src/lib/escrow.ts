import { arcTestnet } from 'viem/chains'
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from 'viem'
import { formatAmount, Amount, usdcDecimalsFor } from '@/onchain-money'

export const CHAIN_ID = arcTestnet.id

export const ESCROW_ADDRESS = import.meta.env.VITE_ESCROW_ADDRESS as `0x${string}`

export const REVIEW_PERIOD_SECONDS = 7 * 24 * 60 * 60
export const CLAIM_GRACE_SECONDS = 30 * 24 * 60 * 60
const DAY = 24 * 60 * 60

export enum Status {
  Created = 0,
  Funded = 1,
  Submitted = 2,
  Released = 3,
  Refunded = 4,
  Cancelled = 5,
}

export interface Milestone {
  id: bigint
  client: `0x${string}`
  freelancer: `0x${string}`
  amount: bigint
  title: string
  status: Status
  workPeriodDays: number
  fundedAt: number
  submittedAt: number
}

export const STATUS_LABEL: Record<Status, string> = {
  [Status.Created]: 'Awaiting funding',
  [Status.Funded]: 'In escrow',
  [Status.Submitted]: 'Work submitted',
  [Status.Released]: 'Paid out',
  [Status.Refunded]: 'Refunded',
  [Status.Cancelled]: 'Cancelled',
}

export const shortAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

export function usdc(raw: bigint): string {
  const amount = Amount.fromRaw(raw, usdcDecimalsFor(CHAIN_ID))
  const full = formatAmount(CHAIN_ID, amount)
  const [whole, frac = ''] = full.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${frac.padEnd(2, '0')}`
}

/** Seconds timestamps derived from onchain fields. */
export function workDeadline(m: Milestone): number {
  return m.fundedAt + m.workPeriodDays * DAY
}
export function reviewDeadline(m: Milestone): number {
  return m.submittedAt + REVIEW_PERIOD_SECONDS
}
export function staleDeadline(m: Milestone): number {
  return m.submittedAt + REVIEW_PERIOD_SECONDS + CLAIM_GRACE_SECONDS
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return 'now'
  const d = Math.floor(seconds / DAY)
  const h = Math.floor((seconds % DAY) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${Math.max(m, 1)}m`
}

const ERROR_COPY: Record<string, string> = {
  NotClient: 'Only the client can do this.',
  NotFreelancer: 'Only the freelancer can do this.',
  InvalidStatus: 'This milestone is not in the right state for that action.',
  DeadlineNotPassed: 'That action is not available yet. The deadline has not passed.',
  SubmissionWindowClosed: 'The work deadline has passed, so work can no longer be submitted.',
  FreelancerIsClient: 'The freelancer must be a different address than yours.',
  ZeroAddress: 'Enter a valid freelancer address.',
  InvalidAmount: 'Amount must be greater than zero.',
  InvalidTitleLength: 'Title must be between 1 and 80 characters.',
  InvalidWorkPeriod: 'Work period must be between 1 and 365 days.',
  UnknownMilestone: 'That milestone does not exist.',
}

/** Turns a wagmi/viem error into one line of user-facing copy. Returns null for a user rejection. */
export function parseTxError(error: unknown): string | null {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return null
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && ERROR_COPY[name]) return ERROR_COPY[name]
      if (reverted.reason) return `Transaction reverted: ${reverted.reason}`
    }
    const message = error.shortMessage.toLowerCase()
    if (message.includes('user rejected') || message.includes('denied')) return null
    if (message.includes('insufficient funds') || message.includes('exceeds balance')) {
      return 'Insufficient USDC balance. Use Get test USDC in the sidebar, then try again.'
    }
    if (message.includes('network') || message.includes('timeout')) {
      return 'Network issue. Check your connection and try again.'
    }
    return error.shortMessage
  }
  return 'Something went wrong. Please try again.'
}
