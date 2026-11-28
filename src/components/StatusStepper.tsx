import { Check } from 'lucide-react'
import { Status } from '@/lib/escrow'

const STEPS = [
  { status: Status.Created, label: 'Created' },
  { status: Status.Funded, label: 'Funded' },
  { status: Status.Submitted, label: 'Submitted' },
  { status: Status.Released, label: 'Released' },
]

/** Four-step progress for a milestone that is still on the happy path. */
export function StatusStepper({ status }: { status: Status }) {
  const current = STEPS.findIndex((s) => s.status === status)
  return (
    <ol className="flex items-center" aria-label="Milestone progress">
      {STEPS.map((step, i) => {
        const done = i < current || status === Status.Released
        const active = i === current && status !== Status.Released
        return (
          <li key={step.label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className="flex size-6 items-center justify-center rounded-full text-[10px] font-bold"
                style={{
                  background: done ? 'var(--success)' : active ? 'var(--accent)' : 'transparent',
                  color: done || active ? '#0d1b2f' : 'var(--subtle)',
                  border: done || active ? 'none' : '1px solid var(--border)',
                }}
              >
                {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </div>
              <span
                className="text-[11px] font-medium"
                style={{ color: active || done ? 'var(--ink-2)' : 'var(--subtle)' }}
              >
                {step.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div
                className="mx-2 mb-5 h-px flex-1"
                style={{ background: i < current || status === Status.Released ? 'var(--success)' : 'var(--border)' }}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
