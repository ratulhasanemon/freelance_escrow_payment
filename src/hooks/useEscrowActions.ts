import { useCallback, useMemo } from 'react'
import { useWriteContract } from 'wagmi'
import { erc20Abi } from 'viem'
import { escrowAbi } from '@/contracts/escrow'
import { CHAIN_ID, ESCROW_ADDRESS, type Milestone } from '@/lib/escrow'
import { USDC_ADDRESS } from '@/hooks/useMilestones'
import { useTx } from '@/hooks/useTx'

type IdAction =
  | 'fundMilestone'
  | 'cancelMilestone'
  | 'submitWork'
  | 'retractSubmission'
  | 'approveAndRelease'
  | 'reclaimFunds'
  | 'reclaimStaleSubmission'
  | 'claimAfterReviewTimeout'
  | 'declineAndRefund'

/** Every wallet action the dashboard can take, each tracked through one shared transaction state. */
export function useEscrowActions(onConfirmed: () => void) {
  const tx = useTx(onConfirmed)
  const { writeContractAsync } = useWriteContract()
  const run = tx.run

  const call = useCallback(
    (m: Milestone, fn: IdAction, label: string) =>
      run(`${m.id}:${fn}`, label, () =>
        writeContractAsync({
          address: ESCROW_ADDRESS,
          abi: escrowAbi,
          functionName: fn,
          args: [m.id],
          chainId: CHAIN_ID,
        }),
      ),
    [run, writeContractAsync],
  )

  return useMemo(
    () => ({
      tx,
      createMilestone: (freelancer: `0x${string}`, title: string, amount: bigint, days: number) =>
        run('create', 'Create milestone', () =>
          writeContractAsync({
            address: ESCROW_ADDRESS,
            abi: escrowAbi,
            functionName: 'createMilestone',
            args: [freelancer, title, amount, days],
            chainId: CHAIN_ID,
          }),
        ),
      allowUsdc: (m: Milestone) =>
        run(`${m.id}:allow`, 'USDC allowance', () =>
          writeContractAsync({
            address: USDC_ADDRESS,
            abi: erc20Abi,
            functionName: 'approve',
            args: [ESCROW_ADDRESS, m.amount],
            chainId: CHAIN_ID,
          }),
        ),
      fund: (m: Milestone) => call(m, 'fundMilestone', 'Fund escrow'),
      cancel: (m: Milestone) => call(m, 'cancelMilestone', 'Cancel milestone'),
      submit: (m: Milestone) => call(m, 'submitWork', 'Submit work'),
      retract: (m: Milestone) => call(m, 'retractSubmission', 'Retract submission'),
      approve: (m: Milestone) => call(m, 'approveAndRelease', 'Approve and release'),
      reclaim: (m: Milestone) => call(m, 'reclaimFunds', 'Reclaim funds'),
      reclaimStale: (m: Milestone) => call(m, 'reclaimStaleSubmission', 'Reclaim funds'),
      claim: (m: Milestone) => call(m, 'claimAfterReviewTimeout', 'Claim payment'),
      decline: (m: Milestone) => call(m, 'declineAndRefund', 'Decline and refund'),
    }),
    [tx, run, call, writeContractAsync],
  )
}

export type EscrowActions = ReturnType<typeof useEscrowActions>
