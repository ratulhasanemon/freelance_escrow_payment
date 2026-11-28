import { useEffect, useState } from 'react'
import { useAccount, useSwitchChain } from 'wagmi'
import { ConnectKitButton } from 'connectkit'
import { ExternalLink, ShieldCheck, TriangleAlert } from 'lucide-react'
import { BalanceCard } from '@/components/BalanceCard'
import { CreateMilestone } from '@/components/CreateMilestone'
import { MilestoneList } from '@/components/MilestoneList'
import { TxBanner } from '@/components/TxBanner'
import { useEscrowActions } from '@/hooks/useEscrowActions'
import { useMilestones, useUsdcAccount } from '@/hooks/useMilestones'
import { CHAIN_ID, ESCROW_ADDRESS, shortAddress } from '@/lib/escrow'
import { buildAddressExplorerUrl } from '@/onchain-facts'

export default function App() {
  const { address, isConnected, chainId } = useAccount()
  const { switchChain, isPending: switching } = useSwitchChain()

  const { milestones, isLoading, isError, refetch } = useMilestones()
  const usdcAccount = useUsdcAccount()

  const actions = useEscrowActions(() => {
    void refetch()
    void usdcAccount.refetch()
  })

  // Wall clock in seconds, only used for countdown hints. The contract enforces every deadline.
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000)
    return () => clearInterval(id)
  }, [])

  const wrongChain = isConnected && chainId !== CHAIN_ID

  return (
    <div className="min-h-dvh pb-28">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <div className="flex items-center gap-3">
          <div
            className="flex size-10 items-center justify-center rounded-xl"
            style={{ background: 'var(--surface-strong)', color: 'var(--accent)' }}
          >
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <h1 className="display text-lg font-semibold leading-tight">Milestone Escrow</h1>
            <a
              href={buildAddressExplorerUrl(CHAIN_ID, ESCROW_ADDRESS)}
              target="_blank"
              rel="noopener noreferrer"
              className="mono inline-flex items-center gap-1 text-[11px]"
              style={{ color: 'var(--subtle)' }}
            >
              Arc Testnet · {shortAddress(ESCROW_ADDRESS)} <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
        <ConnectKitButton />
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        {wrongChain && (
          <div
            role="alert"
            className="card mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            style={{ borderColor: 'var(--warn)' }}
          >
            <p className="flex items-center gap-2 text-sm">
              <TriangleAlert className="size-4 shrink-0" style={{ color: 'var(--warn)' }} />
              Your wallet is on another network. Milestones live on Arc Testnet.
            </p>
            <button
              className="btn btn-primary"
              disabled={switching}
              onClick={() => switchChain({ chainId: CHAIN_ID })}
            >
              {switching ? 'Switching…' : 'Switch to Arc Testnet'}
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
            <BalanceCard
              connected={isConnected}
              address={address}
              balance={usdcAccount.balance}
              loading={usdcAccount.balanceLoading}
              milestones={milestones}
            />
            <CreateMilestone actions={actions} />
          </div>

          <MilestoneList
            me={address}
            milestones={milestones}
            loading={isLoading}
            failed={isError}
            now={now}
            allowance={usdcAccount.allowance}
            balance={usdcAccount.balance}
            actions={actions}
          />
        </div>
      </main>

      <TxBanner state={actions.tx.state} onDismiss={actions.tx.reset} />
    </div>
  )
}
