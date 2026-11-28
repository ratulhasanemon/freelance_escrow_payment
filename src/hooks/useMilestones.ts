import { useMemo } from 'react'
import { useAccount, useReadContract, useReadContracts } from 'wagmi'
import { erc20Abi } from 'viem'
import { escrowAbi } from '@/contracts/escrow'
import { CHAIN_ID, ESCROW_ADDRESS, type Milestone } from '@/lib/escrow'
import { getUsdc } from '@/onchain-facts'

const POLL_MS = 8000

export const USDC_ADDRESS = getUsdc(CHAIN_ID)!.address as `0x${string}`

/** Milestones where the connected wallet is the client or the freelancer. */
export function useMilestones() {
  const { address } = useAccount()
  const enabled = Boolean(address)

  const clientIds = useReadContract({
    address: ESCROW_ADDRESS,
    abi: escrowAbi,
    functionName: 'getClientMilestones',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: POLL_MS },
  })
  const freelancerIds = useReadContract({
    address: ESCROW_ADDRESS,
    abi: escrowAbi,
    functionName: 'getFreelancerMilestones',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: POLL_MS },
  })

  const ids = useMemo(() => {
    const set = new Set<bigint>([...(clientIds.data ?? []), ...(freelancerIds.data ?? [])])
    return [...set].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
  }, [clientIds.data, freelancerIds.data])

  const details = useReadContracts({
    contracts: ids.map((id) => ({
      address: ESCROW_ADDRESS,
      abi: escrowAbi,
      functionName: 'getMilestone' as const,
      args: [id] as const,
      chainId: CHAIN_ID,
    })),
    query: { enabled: ids.length > 0, refetchInterval: POLL_MS },
  })

  const milestones: Milestone[] = useMemo(() => {
    const out: Milestone[] = []
    ids.forEach((id, i) => {
      const entry = details.data?.[i]
      if (entry?.status !== 'success') return
      const m = entry.result
      out.push({
        id,
        client: m.client,
        freelancer: m.freelancer,
        amount: m.amount,
        title: m.title,
        status: m.status,
        workPeriodDays: Number(m.workPeriodDays),
        fundedAt: Number(m.fundedAt),
        submittedAt: Number(m.submittedAt),
      })
    })
    return out
  }, [ids, details.data])

  const refetch = async () => {
    await Promise.all([clientIds.refetch(), freelancerIds.refetch()])
    await details.refetch()
  }

  return {
    milestones,
    isLoading:
      enabled &&
      (clientIds.isLoading || freelancerIds.isLoading || (ids.length > 0 && details.isLoading)),
    isError: clientIds.isError || freelancerIds.isError || details.isError,
    refetch,
  }
}

/** The connected wallet's USDC balance and its allowance for the escrow, both in the ERC-20 view. */
export function useUsdcAccount() {
  const { address } = useAccount()
  const enabled = Boolean(address)

  const balance = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: POLL_MS },
  })
  const allowance = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address ? [address, ESCROW_ADDRESS] : undefined,
    chainId: CHAIN_ID,
    query: { enabled, refetchInterval: POLL_MS },
  })

  return {
    balance: balance.data,
    allowance: allowance.data ?? 0n,
    balanceLoading: enabled && balance.isLoading,
    refetch: async () => {
      await Promise.all([balance.refetch(), allowance.refetch()])
    },
  }
}
