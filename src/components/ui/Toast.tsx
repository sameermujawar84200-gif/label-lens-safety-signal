import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type ToastTone = 'success' | 'warning' | 'info';

interface ToastProps {
  message: string | null;
  tone?: ToastTone;
  onDismiss?: () => void;
  inline?: boolean;
}

export function Toast({ message, tone = 'success', onDismiss, inline = false }: ToastProps) {
  const Icon = tone === 'warning' ? AlertTriangle : tone === 'info' ? Info : CheckCircle2;
  const toneClasses =
    tone === 'warning'
      ? 'border-caution/30 bg-caution-soft text-caution-foreground'
      : tone === 'info'
        ? 'border-border bg-card text-foreground'
        : 'border-safe/30 bg-safe-soft text-safe-foreground';

  const iconClasses =
    tone === 'warning'
      ? 'text-caution'
      : tone === 'info'
        ? 'text-muted-foreground'
        : 'text-safe';

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18 }}
          className={
            inline
              ? `flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${toneClasses}`
              : `fixed bottom-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md md:bottom-6 ${toneClasses}`
          }
        >
          <div className="flex items-center gap-2.5">
            <Icon className={`h-4 w-4 shrink-0 ${iconClasses}`} strokeWidth={1.75} aria-hidden="true" />
            <span>{message}</span>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 opacity-70 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
