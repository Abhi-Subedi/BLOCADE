'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Plus } from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { NewNotebookModal } from '@/components/dialogs/new-notebook-modal';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function NotebooksIndexPage() {
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const pages = useWorkspaceStore((state) => state.pages);
  const [newOpen, setNewOpen] = useState(false);

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Notebooks' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">Notebooks</h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Browse top-level notebooks and drill down into subject folders.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            New Notebook
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {notebooks.map((nb) => {
            const pageCount = pages.filter((p) => p.notebookId === nb.id).length;
            const folderCount = folders.filter((f) => f.notebookId === nb.id).length;
            return (
              <Link
                key={nb.id}
                href={`/notebooks/${nb.slug}`}
                className="rounded-xl border border-border bg-surface p-5 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-container text-primary">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <span className="text-xs text-on-surface-muted">{nb.lastActivity}</span>
                </div>
                <h2 className="mt-3 text-base font-semibold text-on-surface">{nb.name}</h2>
                <p className="mt-1 text-xs text-on-surface-muted line-clamp-2">{nb.description}</p>
                <p className="mt-4 text-xs font-medium text-on-surface-muted tabular-nums">
                  {folderCount} folders · {pageCount} pages
                </p>
              </Link>
            );
          })}
        </div>
      </div>

      <NewNotebookModal open={newOpen} onClose={() => setNewOpen(false)} />
    </WorkspaceShell>
  );
}
