import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, ExternalLink, Loader2, TriangleAlert, X } from 'lucide-react'
import type { TxState } from '@/hooks/useTx'
import { buildTxExplorerUrl } from '@/onchain-facts'
import { CHAIN_ID } from '@/lib/escrow'

interface Props {
  state: TxState
  onDismiss: () => void
}

/** Live transaction status: wallet prompt, confirming, confirmed, or failed. Only real states. */
export function TxBanner({ state, onDismiss }: Props) {
  const visible = state.phase !== 'idle'
  const url = state.hash ? buildTxExplorerUrl(CHAIN_ID, state.hash) : null

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 sm:bottom-6">
      <AnimatePresence>
        {visible && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="card pointer-events-auto flex w-full max-w-md items-start gap-3 p-4 shadow-2xl"
            style={{ background: 'rgba(18, 45, 69, 0.92)' }}
          >
            <div className="mt-0.5">
              {state.phase === 'wallet' || state.phase === 'confirming' ? (
                <Loader2 className="size-5 animate-spin" style={{ color: 'var(--accent)' }} />
              ) : state.phase === 'success' ? (
                <CheckCircle2 className="size-5" style={{ color: 'var(--success)' }} />
              ) : (
                <TriangleAlert className="size-5" style={{ color: 'var(--danger)' }} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {state.phase === 'wallet' && `${state.label}: confirm in your wallet`}
                {state.phase === 'confirming' && `${state.label}: confirming onchain`}
                {state.phase === 'success' && `${state.label}: confirmed`}
                {state.phase === 'error' && `${state.label} failed`}
              </p>
              {state.phase === 'error' && state.error && (
                <p className="mt-0.5 text-xs text-pretty" style={{ color: 'var(--muted)' }}>
                  {state.error}
                </p>
              )}
              {state.phase === 'wallet' && (
                <p className="mt-0.5 text-xs" style={{ color: 'var(--subtle)' }}>
                  Waiting for your signature.
                </p>
              )}
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  View on ArcScan <ExternalLink className="size-3" />
                </a>
              )}
            </div>
            {(state.phase === 'success' || state.phase === 'error') && (
              <button
                onClick={onDismiss}
                aria-label="Dismiss"
                className="-m-2 flex size-11 items-center justify-center rounded-xl"
                style={{ color: 'var(--subtle)' }}
              >
                <X className="size-4" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
