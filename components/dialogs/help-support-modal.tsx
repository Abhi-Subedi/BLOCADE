'use client';

import Link from 'next/link';
import { BookOpen, Keyboard, LifeBuoy, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function HelpSupportModal() {
  const open = useWorkspaceStore((state) => state.activeHelpOpen);
  const setHelpOpen = useWorkspaceStore((state) => state.setHelpOpen);

  return (
    <Modal
      open={open}
      onClose={() => setHelpOpen(false)}
      title="Help & Keyboard Reference"
      description="Quick navigation tips and shortcuts for working efficiently in Blocera."
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            href="/templates"
            onClick={() => setHelpOpen(false)}
            className="flex items-start gap-3 rounded-lg border border-border p-3 hover:bg-surface-subtle transition-colors"
          >
            <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-on-surface">Browse Templates</p>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                Start with Study Notes, Project Planners, or Dev Docs.
              </p>
            </div>
          </Link>
          <Link
            href="/editor/p1"
            onClick={() => setHelpOpen(false)}
            className="flex items-start gap-3 rounded-lg border border-border p-3 hover:bg-surface-subtle transition-colors"
          >
            <BookOpen className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-on-surface">Block Editor Guide</p>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                Type / anywhere in a page to insert rich structured blocks.
              </p>
            </div>
          </Link>
        </div>

        <div className="rounded-lg border border-border bg-background p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-on-surface mb-2.5">
            <Keyboard className="h-4 w-4 text-primary" />
            Essential Shortcuts
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-4 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-on-surface-muted">Global Search</dt>
              <dd className="font-mono text-[11px] rounded border border-border bg-surface px-1.5 py-0.5">Ctrl + K</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-on-surface-muted">Insert Block Menu</dt>
              <dd className="font-mono text-[11px] rounded border border-border bg-surface px-1.5 py-0.5">/</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-on-surface-muted">Bold / Italic</dt>
              <dd className="font-mono text-[11px] rounded border border-border bg-surface px-1.5 py-0.5">Ctrl + B / I</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-on-surface-muted">Undo / Redo</dt>
              <dd className="font-mono text-[11px] rounded border border-border bg-surface px-1.5 py-0.5">Ctrl + Z / Y</dd>
            </div>
          </dl>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-on-surface-muted">
            <LifeBuoy className="h-4 w-4 text-primary" />
            <span>Need workspace billing or permissions info?</span>
          </div>
          <Link
            href="/billing"
            onClick={() => setHelpOpen(false)}
            className="font-semibold text-primary hover:underline whitespace-nowrap"
          >
            Team & Billing
          </Link>
        </div>
      </div>
    </Modal>
  );
}
