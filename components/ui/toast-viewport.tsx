'use client';

import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';

export function ToastViewport() {
  const toasts = useWorkspaceStore((state) => state.toasts);
  const dismissToast = useWorkspaceStore((state) => state.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed right-4 bottom-4 z-[90] flex w-full max-w-sm flex-col gap-2 pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const variant = toast.variant ?? 'default';
          const Icon =
            variant === 'success'
              ? CheckCircle2
              : variant === 'warning'
                ? AlertTriangle
                : variant === 'danger'
                  ? XCircle
                  : Info;

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className={cn(
                'pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-md',
                'bg-surface text-on-surface border-border'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    variant === 'success' && 'text-success',
                    variant === 'warning' && 'text-warning',
                    variant === 'danger' && 'text-danger',
                    variant === 'default' && 'text-primary'
                  )}
                />
                <span className="truncate">{toast.title}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded p-1 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
