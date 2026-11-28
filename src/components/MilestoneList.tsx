import { useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { ConnectKitButton } from 'connectkit'
import { FileText, Wallet } from 'lucide-react'
import { MilestoneCard } from '@/components/MilestoneCard'
import type { EscrowActions } from '@/hooks/useEscrowActions'
import type { Milestone } from '@/lib/escrow'

type Filter = 'all' | 'client' | 'freelancer'

interface Props {
  me: `0x${string}` | undefined
  milestones: Milestone[]
  loading: boolean
  failed: boolean
  now: number
  allowance: bigint
  balance: bigint | undefined
  actions: EscrowActions
}

export function MilestoneList({ me, milestones, loading, failed, now, allowance, balance, actions }: Props) {
  const [filter, setFilter] = useState<Filter>('all')

  const isClient = (m: Milestone) => m.client.toLowerCase() === me?.toLowerCase()
  const shown = milestones.filter((m) =>
    filter === 'all' ? true : filter === 'client' ? isClient(m) : !isClient(m),
  )
  const counts = {
    all: milestones.length,
    client: milestones.filter(isClient).length,
    freelancer: milestones.filter((m) => !isClient(m)).length,
  }

  return (
    <section aria-labelledby="list-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="list-heading" className="display text-2xl font-semibold">
          Milestones
        </h2>
        {me && (
          <div className="inner flex p-1" role="tablist" aria-label="Filter milestones">
            {(['all', 'client', 'freelancer'] as const).map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className="min-h-[40px] rounded-xl px-3.5 text-xs font-semibold transition-colors"
                style={{
                  background: filter === f ? 'var(--surface-strong)' : 'transparent',
                  color: filter === f ? 'var(--ink)' : 'var(--subtle)',
                }}
              >
                {f === 'all' ? 'All' : f === 'client' ? 'As client' : 'As freelancer'}{' '}
                <span className="tabular-nums">{counts[f]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4">
        {!me ? (
          <Empty
            icon={<Wallet className="size-6" />}
            title="Connect your wallet"
            body="Your milestones, as a client or as a freelancer, appear here once you connect."
          >
            <ConnectKitButton.Custom>
              {({ show }) => (
                <button className="btn btn-primary mt-4" onClick={show}>
                  Connect wallet
                </button>
              )}
            </ConnectKitButton.Custom>
          </Empty>
        ) : loading ? (
          <ul className="space-y-4" aria-busy="true" aria-label="Loading milestones">
            {[0, 1].map((i) => (
              <li key={i} className="card h-48 animate-pulse list-none" style={{ opacity: 0.6 }} />
            ))}
          </ul>
        ) : failed && milestones.length === 0 ? (
          <Empty
            icon={<FileText className="size-6" />}
            title="Could not load milestones"
            body="The Arc Testnet RPC did not respond. It retries automatically every few seconds."
          />
        ) : shown.length === 0 ? (
          <Empty
            icon={<FileText className="size-6" />}
            title={milestones.length === 0 ? 'No milestones yet' : 'Nothing in this view'}
            body={
              milestones.length === 0
                ? 'Create your first milestone on the left. A freelancer sees it here as soon as you add their address.'
                : 'Switch the filter to see your other milestones.'
            }
          />
        ) : (
          <ul className="space-y-4">
            <AnimatePresence initial={false}>
              {shown.map((m) => (
                <MilestoneCard
                  key={m.id.toString()}
                  milestone={m}
                  me={me}
                  now={now}
                  allowance={allowance}
                  balance={balance}
                  actions={actions}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  )
}

function Empty(props: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div
        className="flex size-12 items-center justify-center rounded-2xl"
        style={{ background: 'var(--surface-strong)', color: 'var(--accent)' }}
      >
        {props.icon}
      </div>
      <h3 className="display mt-4 text-lg font-semibold">{props.title}</h3>
      <p className="mt-1 max-w-sm text-sm text-pretty" style={{ color: 'var(--subtle)' }}>
        {props.body}
      </p>
      {props.children}
    </div>
  )
}
