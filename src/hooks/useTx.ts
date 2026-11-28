import { useCallback, useState } from 'react'
import { useAccount, usePublicClient, useSwitchChain } from 'wagmi'
import type { Hash } from 'viem'
import { toast } from 'sonner'
import { CHAIN_ID, parseTxError } from '@/lib/escrow'

export type TxPhase = 'idle' | 'wallet' | 'confirming' | 'success' | 'error'

export interface TxState {
  phase: TxPhase
  /** Identifies which card/action owns the current transaction. */
  key: string | null
  label: string
  hash?: Hash
  error?: string
}

const IDLE: TxState = { phase: 'idle', key: null, label: '' }

/**
 * Runs one wallet transaction at a time and reports real state:
 * wallet prompt -> submitted/confirming -> confirmed or failed.
 */
export function useTx(onConfirmed?: () => void) {
  const { chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const [state, setState] = useState<TxState>(IDLE)

  const run = useCallback(
    async (key: string, label: string, send: () => Promise<Hash>) => {
      setState({ phase: 'wallet', key, label })
      try {
        if (chainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        const hash = await send()
        setState({ phase: 'confirming', key, label, hash })
        const receipt = await publicClient?.waitForTransactionReceipt({ hash })
        if (receipt && receipt.status !== 'success') {
          setState({ phase: 'error', key, label, hash, error: 'The transaction was reverted onchain.' })
          return false
        }
        setState({ phase: 'success', key, label, hash })
        onConfirmed?.()
        toast.success(`${label} confirmed`)
        return true
      } catch (error) {
        const message = parseTxError(error)
        if (message === null) {
          setState(IDLE)
          toast('Transaction cancelled')
        } else {
          setState({ phase: 'error', key, label, error: message })
        }
        return false
      }
    },
    [chainId, switchChainAsync, publicClient, onConfirmed],
  )

  const reset = useCallback(() => setState(IDLE), [])

  const busy = state.phase === 'wallet' || state.phase === 'confirming'

  return { state, run, reset, busy }
}
