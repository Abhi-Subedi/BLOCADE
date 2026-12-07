'use client';

import Link from 'next/link';
import { FolderOpen } from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function FoldersIndexPage() {
  const folders = useWorkspaceStore((state) => state.folders);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const pages = useWorkspaceStore((state) => state.pages);

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Folders' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">Folders</h1>
          <p className="mt-1 text-sm text-on-surface-muted">
            All subject and project folders organized across your notebooks.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {folders.map((folder) => {
            const nb = notebooks.find((n) => n.id === folder.notebookId);
            const count = pages.filter((p) => p.folderId === folder.id).length;
            return (
              <Link
                key={folder.id}
                href={`/folders/${folder.slug}`}
                className="rounded-xl border border-border bg-surface p-5 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-container text-primary">
                    <FolderOpen className="h-4 w-4" />
                  </span>
                  <span className="text-xs text-on-surface-muted">{nb?.name ?? 'Workspace'}</span>
                </div>
                <h2 className="mt-3 text-base font-semibold text-on-surface">{folder.name}</h2>
                <p className="mt-1 text-xs text-on-surface-muted line-clamp-2">{folder.description}</p>
                <p className="mt-4 text-xs font-medium text-on-surface-muted tabular-nums">
                  {count} {count === 1 ? 'page' : 'pages'} · Edited {folder.lastEdited}
                </p>
              </Link>
            );
          })}
        </div>
      </div>
    </WorkspaceShell>
  );
}
