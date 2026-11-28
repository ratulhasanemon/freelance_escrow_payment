import { useMemo } from 'react'
import { TokenUSDC } from '@web3icons/react'
import { Status, usdc, type Milestone } from '@/lib/escrow'

interface Props {
  connected: boolean
  address: string | undefined
  balance: bigint | undefined
  loading: boolean
  milestones: Milestone[]
}

/** Wallet USDC balance (ERC-20 view) plus what is locked and incoming across the user's milestones. */
export function BalanceCard({ connected, address, balance, loading, milestones }: Props) {
  const totals = useMemo(() => {
    let locked = 0n
    let incoming = 0n
    let earned = 0n
    for (const m of milestones) {
      const live = m.status === Status.Funded || m.status === Status.Submitted
      const isClient = m.client.toLowerCase() === address?.toLowerCase()
      if (live && isClient) locked += m.amount
      if (live && !isClient) incoming += m.amount
      if (m.status === Status.Released && !isClient) earned += m.amount
    }
    return { locked, incoming, earned }
  }, [milestones, address])

  return (
    <section className="card p-5" aria-label="Wallet balance">
      <div className="flex items-center gap-2">
        <TokenUSDC variant="branded" size={18} />
        <span className="label">USDC in your wallet</span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="display text-5xl font-bold tabular-nums">
          {!connected ? '—' : loading || balance === undefined ? '…' : usdc(balance)}
        </span>
        <span className="text-sm font-medium" style={{ color: 'var(--subtle)' }}>
          USDC
        </span>
      </div>
      <p className="mt-1 text-xs" style={{ color: 'var(--subtle)' }}>
        {connected ? 'Arc Testnet · also used for gas' : 'Connect a wallet to see your live balance'}
      </p>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="Locked" value={totals.locked} tone="var(--accent)" show={connected} />
        <Stat label="Incoming" value={totals.incoming} tone="var(--warn)" show={connected} />
        <Stat label="Earned" value={totals.earned} tone="var(--success)" show={connected} />
      </div>
    </section>
  )
}

function Stat({ label, value, tone, show }: { label: string; value: bigint; tone: string; show: boolean }) {
  return (
    <div className="inner px-3 py-2.5">
      <p className="label" style={{ fontSize: 10 }}>
        {label}
      </p>
      <p className="display mt-1 truncate text-base font-semibold tabular-nums" style={{ color: tone }}>
        {show ? usdc(value) : '—'}
      </p>
    </div>
  )
}
