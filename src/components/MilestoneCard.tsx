import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Clock, ExternalLink, Loader2 } from 'lucide-react'
import { TokenUSDC } from '@web3icons/react'
import { StatusStepper } from '@/components/StatusStepper'
import type { EscrowActions } from '@/hooks/useEscrowActions'
import {
  CHAIN_ID,
  STATUS_LABEL,
  Status,
  formatDuration,
  reviewDeadline,
  shortAddress,
  staleDeadline,
  usdc,
  workDeadline,
  type Milestone,
} from '@/lib/escrow'
import { buildAddressExplorerUrl } from '@/onchain-facts'

interface Props {
  milestone: Milestone
  me: `0x${string}`
  now: number
  allowance: bigint
  balance: bigint | undefined
  actions: EscrowActions
}

const TERMINAL = [Status.Released, Status.Refunded, Status.Cancelled]

function badgeColor(status: Status): string {
  if (status === Status.Released) return 'var(--success)'
  if (status === Status.Refunded || status === Status.Cancelled) return 'var(--subtle)'
  if (status === Status.Submitted) return 'var(--warn)'
  return 'var(--accent)'
}

export function MilestoneCard({ milestone: m, me, now, allowance, balance, actions }: Props) {
  const isClient = m.client.toLowerCase() === me.toLowerCase()
  const isFreelancer = m.freelancer.toLowerCase() === me.toLowerCase()
  const { tx } = actions
  const mine = tx.state.key?.startsWith(`${m.id}:`) ?? false
  const busy = tx.busy
  const pending = (fn: string) => mine && busy && tx.state.key === `${m.id}:${fn}`
  const [confirmDecline, setConfirmDecline] = useState(false)

  const terminal = TERMINAL.includes(m.status)
  const needsAllowance = allowance < m.amount
  const lowBalance = balance !== undefined && balance < m.amount

  const workLeft = workDeadline(m) - now
  const reviewLeft = reviewDeadline(m) - now
  const staleLeft = staleDeadline(m) - now

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="card list-none p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-xs" style={{ color: 'var(--subtle)' }}>
              #{m.id.toString()}
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                color: badgeColor(m.status),
                border: `1px solid ${badgeColor(m.status)}`,
                background: 'rgba(255,255,255,0.04)',
              }}
            >
              {STATUS_LABEL[m.status]}
            </span>
            <span className="text-[11px] font-medium" style={{ color: 'var(--subtle)' }}>
              {isClient ? 'You are the client' : 'You are the freelancer'}
            </span>
          </div>
          <h3 className="display mt-2 break-words text-lg font-semibold text-balance">{m.title}</h3>
        </div>
        <div className="flex shrink-0 items-baseline gap-1.5">
          <TokenUSDC variant="branded" size={18} className="self-center" />
          <span className="display text-2xl font-bold tabular-nums">{usdc(m.amount)}</span>
          <span className="text-xs font-medium" style={{ color: 'var(--subtle)' }}>
            USDC
          </span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <Party label="Client" address={m.client} you={isClient} />
        <Party label="Freelancer" address={m.freelancer} you={isFreelancer} />
      </dl>

      {!terminal && (
        <div className="mt-5">
          <StatusStepper status={m.status} />
        </div>
      )}

      {/* Status-specific guidance and actions */}
      <div className="mt-5 space-y-3">
        {m.status === Status.Created && isClient && (
          <>
            {lowBalance && (
              <Notice tone="warn">
                Your USDC balance is below this milestone. Use Get test USDC in the sidebar.
              </Notice>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {needsAllowance ? (
                <ActionButton
                  className="btn-primary"
                  disabled={busy}
                  loading={pending('allow')}
                  onClick={() => void actions.allowUsdc(m)}
                  label="Step 1 of 2: Allow USDC"
                  loadingLabel={tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
                />
              ) : (
                <ActionButton
                  className="btn-primary"
                  disabled={busy || lowBalance}
                  loading={pending('fundMilestone')}
                  onClick={() => void actions.fund(m)}
                  label="Fund Escrow"
                  loadingLabel={tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
                />
              )}
              <button
                className="btn btn-text"
                disabled={busy}
                onClick={() => void actions.cancel(m)}
              >
                {pending('cancelMilestone') ? 'Cancelling…' : 'Cancel milestone'}
              </button>
            </div>
            {needsAllowance && (
              <p className="text-xs" style={{ color: 'var(--subtle)' }}>
                Allow the escrow to move exactly {usdc(m.amount)} USDC, then fund it. Funds stay locked until
                you approve or the timeouts apply.
              </p>
            )}
          </>
        )}

        {m.status === Status.Created && !isClient && (
          <Notice>Waiting for the client to fund this milestone.</Notice>
        )}

        {m.status === Status.Funded && isFreelancer && (
          <>
            <SubmitToggle
              checked={false}
              disabled={busy || workLeft < 0}
              loading={pending('submitWork')}
              onToggle={() => void actions.submit(m)}
              label="Mark work as submitted"
              hint={
                workLeft < 0
                  ? 'The work deadline has passed.'
                  : `Deadline in ${formatDuration(workLeft)}. The client then has 7 days to review.`
              }
            />
            <DeclineRow
              confirm={confirmDecline}
              setConfirm={setConfirmDecline}
              busy={busy}
              loading={pending('declineAndRefund')}
              onDecline={() => void actions.decline(m)}
            />
          </>
        )}

        {m.status === Status.Funded && isClient && (
          <>
            <Notice icon>
              {workLeft >= 0
                ? `Escrow is funded. The freelancer has ${formatDuration(workLeft)} left to submit.`
                : 'The work deadline passed without a submission. You can take your USDC back.'}
            </Notice>
            {workLeft < 0 && (
              <ActionButton
                className="btn-ghost"
                disabled={busy}
                loading={pending('reclaimFunds')}
                onClick={() => void actions.reclaim(m)}
                label="Reclaim funds"
                loadingLabel={tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
              />
            )}
          </>
        )}

        {m.status === Status.Submitted && isFreelancer && (
          <>
            <SubmitToggle
              checked
              disabled={busy}
              loading={pending('retractSubmission')}
              onToggle={() => void actions.retract(m)}
              label="Work submitted"
              hint={
                reviewLeft >= 0
                  ? `Waiting for the client. You can claim payment in ${formatDuration(reviewLeft)} if they do not respond.`
                  : 'The review period is over. You can claim your payment now.'
              }
            />
            {reviewLeft < 0 && (
              <ActionButton
                className="btn-success"
                disabled={busy}
                loading={pending('claimAfterReviewTimeout')}
                onClick={() => void actions.claim(m)}
                label="Claim payment"
                loadingLabel={tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
              />
            )}
            <DeclineRow
              confirm={confirmDecline}
              setConfirm={setConfirmDecline}
              busy={busy}
              loading={pending('declineAndRefund')}
              onDecline={() => void actions.decline(m)}
            />
          </>
        )}

        {m.status === Status.Submitted && isClient && (
          <>
            <ActionButton
              className="btn-success w-full sm:w-auto"
              disabled={busy}
              loading={pending('approveAndRelease')}
              onClick={() => void actions.approve(m)}
              label={`Approve & Release ${usdc(m.amount)} USDC`}
              loadingLabel={tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
            />
            <p className="text-xs" style={{ color: 'var(--subtle)' }}>
              {reviewLeft >= 0
                ? `The freelancer can claim payment automatically in ${formatDuration(reviewLeft)}.`
                : 'The review period is over. The freelancer can claim payment at any time.'}
            </p>
            {staleLeft < 0 && (
              <button
                className="btn btn-text"
                disabled={busy}
                onClick={() => void actions.reclaimStale(m)}
              >
                {pending('reclaimStaleSubmission') ? 'Reclaiming…' : 'Freelancer never claimed: reclaim funds'}
              </button>
            )}
          </>
        )}

        {terminal && (
          <p className="text-xs" style={{ color: 'var(--subtle)' }}>
            {m.status === Status.Released && `${usdc(m.amount)} USDC was paid to the freelancer.`}
            {m.status === Status.Refunded && `${usdc(m.amount)} USDC was returned to the client.`}
            {m.status === Status.Cancelled && 'This milestone was cancelled before funding.'}
          </p>
        )}
      </div>
    </motion.li>
  )
}

function Party({ label, address, you }: { label: string; address: string; you: boolean }) {
  return (
    <div className="inner px-3 py-2.5">
      <dt className="label">{label}</dt>
      <dd className="mt-1 flex items-center gap-1.5">
        <a
          href={buildAddressExplorerUrl(CHAIN_ID, address)}
          target="_blank"
          rel="noopener noreferrer"
          className="mono inline-flex items-center gap-1 text-xs hover:underline"
          style={{ color: 'var(--ink-2)' }}
        >
          {shortAddress(address)} <ExternalLink className="size-3" />
        </a>
        {you && (
          <span className="rounded-full px-1.5 text-[10px] font-semibold" style={{ background: 'var(--surface-strong)' }}>
            you
          </span>
        )}
      </dd>
    </div>
  )
}

function Notice({ children, tone, icon }: { children: ReactNode; tone?: 'warn'; icon?: boolean }) {
  return (
    <p
      className="inner flex items-start gap-2 px-3 py-2.5 text-xs text-pretty"
      style={{ color: tone === 'warn' ? 'var(--warn)' : 'var(--muted)' }}
    >
      {icon && <Clock className="mt-0.5 size-3.5 shrink-0" />}
      <span>{children}</span>
    </p>
  )
}

function ActionButton(props: {
  label: string
  loadingLabel: string
  loading: boolean
  disabled: boolean
  onClick: () => void
  className: string
}) {
  return (
    <button className={`btn ${props.className}`} disabled={props.disabled} onClick={props.onClick}>
      {props.loading ? (
        <>
          <Loader2 className="size-4 animate-spin" /> {props.loadingLabel}
        </>
      ) : (
        props.label
      )}
    </button>
  )
}

/** The freelancer's Submit Work status toggle. Flipping it sends a real transaction. */
function SubmitToggle(props: {
  checked: boolean
  disabled: boolean
  loading: boolean
  onToggle: () => void
  label: string
  hint: string
}) {
  return (
    <div className="inner flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{props.label}</p>
        <p className="mt-0.5 text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
          {props.hint}
        </p>
      </div>
      <button
        role="switch"
        aria-checked={props.checked}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={props.onToggle}
        className="relative flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          background: props.checked ? 'var(--success)' : 'rgba(255,255,255,0.14)',
          outlineColor: 'var(--accent)',
        }}
      >
        <motion.span
          className="absolute left-1 flex size-6 items-center justify-center rounded-full bg-white"
          animate={{ x: props.checked ? 24 : 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
        >
          {props.loading && <Loader2 className="size-3.5 animate-spin text-slate-700" />}
        </motion.span>
      </button>
    </div>
  )
}

function DeclineRow(props: {
  confirm: boolean
  setConfirm: (v: boolean) => void
  busy: boolean
  loading: boolean
  onDecline: () => void
}) {
  if (!props.confirm) {
    return (
      <button className="btn btn-text" disabled={props.busy} onClick={() => props.setConfirm(true)}>
        Decline and refund the client
      </button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
      <span>This returns the USDC to the client.</span>
      <button className="btn btn-ghost" disabled={props.busy} onClick={props.onDecline}>
        {props.loading ? <Loader2 className="size-4 animate-spin" /> : 'Confirm decline'}
      </button>
      <button className="btn btn-text" disabled={props.busy} onClick={() => props.setConfirm(false)}>
        Keep milestone
      </button>
    </div>
  )
}
