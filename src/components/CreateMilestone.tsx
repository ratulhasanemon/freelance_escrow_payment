import { useState } from 'react'
import { useAccount } from 'wagmi'
import { isAddress } from 'viem'
import { ConnectKitButton } from 'connectkit'
import { Loader2, Plus } from 'lucide-react'
import { CHAIN_ID } from '@/lib/escrow'
import { AmountError, parseAmount } from '@/onchain-money'
import type { EscrowActions } from '@/hooks/useEscrowActions'

const PERIODS = [7, 14, 30, 60]

export function CreateMilestone({ actions }: { actions: EscrowActions }) {
  const { address, isConnected } = useAccount()
  const [title, setTitle] = useState('')
  const [freelancer, setFreelancer] = useState('')
  const [amount, setAmount] = useState('')
  const [days, setDays] = useState(14)
  const [touched, setTouched] = useState(false)

  const { tx } = actions
  const creating = tx.busy && tx.state.key === 'create'

  const addressValid = isAddress(freelancer)
  const isSelf = addressValid && address?.toLowerCase() === freelancer.toLowerCase()
  let parsed: bigint | null = null
  let amountError: string | null = null
  if (amount !== '') {
    try {
      const value = parseAmount(CHAIN_ID, amount).raw
      if (value <= 0n) amountError = 'Enter an amount above zero.'
      else parsed = value
    } catch (e) {
      amountError = e instanceof AmountError ? 'Use up to 6 decimal places.' : 'Enter a valid amount.'
    }
  }
  const titleValid = title.trim().length > 0 && new TextEncoder().encode(title.trim()).length <= 80

  const errors = {
    title: !titleValid ? 'Add a title (up to 80 characters).' : null,
    freelancer: !addressValid
      ? 'Enter the freelancer wallet address.'
      : isSelf
        ? 'The freelancer must be a different address than yours.'
        : null,
    amount: amount === '' ? 'Enter a USDC amount.' : amountError,
  }
  const valid = !errors.title && !errors.freelancer && !errors.amount && parsed !== null

  const submit = async () => {
    setTouched(true)
    if (!valid || parsed === null) return
    const ok = await actions.createMilestone(freelancer as `0x${string}`, title.trim(), parsed, days)
    if (ok) {
      setTitle('')
      setFreelancer('')
      setAmount('')
      setTouched(false)
    }
  }

  return (
    <section className="card p-5" aria-labelledby="create-heading">
      <h2 id="create-heading" className="display text-lg font-semibold">
        New milestone
      </h2>
      <p className="mt-1 text-xs text-pretty" style={{ color: 'var(--subtle)' }}>
        You are the client. Set the work and the payment, then fund the escrow when you are ready.
      </p>

      <div className="mt-4 space-y-4">
        <Field label="Title" error={touched ? errors.title : null}>
          <input
            className="field"
            value={title}
            maxLength={80}
            placeholder="e.g. Landing page design"
            aria-invalid={touched && !!errors.title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>

        <Field label="Freelancer wallet" error={touched ? errors.freelancer : null}>
          <input
            className="field mono"
            value={freelancer}
            placeholder="0x…"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={touched && !!errors.freelancer}
            onChange={(e) => setFreelancer(e.target.value.trim())}
          />
        </Field>

        <Field label="Payment" error={touched ? errors.amount : null}>
          <div className="relative">
            <input
              className="field display pr-16 text-lg font-semibold tabular-nums"
              inputMode="decimal"
              value={amount}
              placeholder="0.00"
              aria-invalid={touched && !!errors.amount}
              onChange={(e) => {
                const v = e.target.value
                if (v === '' || /^\d*\.?\d*$/.test(v)) setAmount(v)
              }}
            />
            <span
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold"
              style={{ color: 'var(--subtle)' }}
            >
              USDC
            </span>
          </div>
        </Field>

        <div>
          <span className="label">Work period after funding</span>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Work period">
            {PERIODS.map((p) => (
              <button
                key={p}
                role="radio"
                aria-checked={days === p}
                onClick={() => setDays(p)}
                className="btn min-h-[44px] px-4 text-sm"
                style={{
                  background: days === p ? 'var(--accent)' : 'transparent',
                  color: days === p ? '#0d1b2f' : 'var(--ink-2)',
                  borderColor: days === p ? 'transparent' : 'var(--border)',
                }}
              >
                {p} days
              </button>
            ))}
          </div>
        </div>

        {isConnected ? (
          <button className="btn btn-primary w-full" disabled={tx.busy} onClick={() => void submit()}>
            {creating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {tx.state.phase === 'wallet' ? 'Confirm in wallet…' : 'Confirming…'}
              </>
            ) : (
              <>
                <Plus className="size-4" /> Create milestone
              </>
            )}
          </button>
        ) : (
          <ConnectKitButton.Custom>
            {({ show, isConnecting }) => (
              <button className="btn btn-primary w-full" onClick={show}>
                {isConnecting ? 'Connecting…' : 'Connect wallet to create'}
              </button>
            )}
          </ConnectKitButton.Custom>
        )}
      </div>
    </section>
  )
}

function Field({ label, error, children }: { label: string; error: string | null; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="mt-2">{children}</div>
      {error && (
        <span className="mt-1.5 block text-xs" style={{ color: 'var(--danger)' }}>
          {error}
        </span>
      )}
    </label>
  )
}
