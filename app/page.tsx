'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Clock,
  FilePlus2,
  FileText,
  FolderPlus,
  LayoutTemplate,
  Search,
  Star,
  Upload,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { PageCard } from '@/components/workspace/page-card';
import { NewPageModal } from '@/components/dialogs/new-page-modal';
import { NewNotebookModal } from '@/components/dialogs/new-notebook-modal';
import { ImportNoteModal } from '@/components/dialogs/import-note-modal';
import { MovePageModal } from '@/components/dialogs/move-page-modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import type { PageDocument } from '@/types/blocera';

export default function HomeDashboardPage() {
  const router = useRouter();
  const user = useWorkspaceStore((state) => state.user);
  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const activity = useWorkspaceStore((state) => state.activity);
  const resetWorkspaceDemoData = useWorkspaceStore((state) => state.resetWorkspaceDemoData);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newNotebookOpen, setNewNotebookOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<PageDocument | null>(null);
  const [quickQuery, setQuickQuery] = useState('');

  const recentPages = [...pages]
    .sort((a, b) => a.editedOrder - b.editedOrder)
    .slice(0, 6);
  const favoritePages = pages.filter((p) => p.favorite).slice(0, 5);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const rightPanel = (
    <div className="p-5 space-y-6">
      {/* Recently Opened */}
      <section aria-labelledby="dash-recent-opened">
        <div className="flex items-center justify-between mb-3">
          <h2 id="dash-recent-opened" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
            <Clock className="h-3.5 w-3.5 text-primary" />
            Recently Opened
          </h2>
          <Link href="/recent" className="text-[11px] font-medium text-primary hover:underline">
            View all
          </Link>
        </div>
        <div className="space-y-1.5">
          {recentPages.slice(0, 4).map((page) => (
            <Link
              key={page.id}
              href={`/editor/${page.id}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 hover:border-border hover:bg-surface transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="truncate text-xs font-medium text-on-surface">{page.title}</span>
              </div>
              <span className="text-[11px] text-on-surface-muted shrink-0 tabular-nums">
                {page.lastOpenedLabel}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Favorites */}
      <section aria-labelledby="dash-favorites">
        <div className="flex items-center justify-between mb-3">
          <h2 id="dash-favorites" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
            <Star className="h-3.5 w-3.5 text-warning fill-warning" />
            Favorites
          </h2>
          <Link href="/favorites" className="text-[11px] font-medium text-primary hover:underline">
            Manage
          </Link>
        </div>
        {favoritePages.length > 0 ? (
          <div className="space-y-1.5">
            {favoritePages.map((page) => (
              <Link
                key={page.id}
                href={`/editor/${page.id}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-surface transition-colors"
              >
                <span className="truncate text-xs font-medium text-on-surface">{page.title}</span>
                <span className="text-[11px] text-on-surface-muted shrink-0">{page.notebookName}</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-border bg-background p-3 text-xs text-on-surface-muted">
            Star pages to pin them here for quick access.
          </p>
        )}
      </section>

      {/* Workspace Activity */}
      <section aria-labelledby="dash-activity">
        <h2 id="dash-activity" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-muted mb-3">
          <Activity className="h-3.5 w-3.5 text-primary" />
          Workspace Activity
        </h2>
        <div className="space-y-3 border-l border-border pl-3 ml-1.5">
          {activity.slice(0, 5).map((entry) => (
            <div key={entry.id} className="text-xs">
              <p className="text-on-surface leading-snug">
                {entry.actionText}{' '}
                <span className="font-semibold">{entry.targetName}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-on-surface-muted">{entry.timeLabel}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Dashboard' }]} rightPanel={rightPanel}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        {/* Welcome Hero Banner */}
        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-on-surface">
                Welcome back, {user.name}
              </h1>
              <p className="mt-1 text-sm text-on-surface-muted">
                Think Clearly. Organize Everything. You have{' '}
                <span className="font-semibold text-on-surface tabular-nums">{pages.length}</span> pages across{' '}
                <span className="font-semibold text-on-surface tabular-nums">{notebooks.length}</span> notebooks.
              </p>
            </div>

            <form onSubmit={handleQuickSearch} className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-muted" />
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Search notes, physics, JS..."
                  className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-2 text-xs text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setNewPageOpen(true)}
                className="rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap shrink-0"
              >
                + New Page
              </button>
            </form>
          </div>
        </section>

        {/* Quick Access 4 Cards */}
        <section aria-labelledby="quick-access-heading">
          <h2 id="quick-access-heading" className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted mb-3">
            Quick Access
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setNewPageOpen(true)}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left hover:border-primary/50 hover:bg-surface-subtle/50 transition-colors"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                <FilePlus2 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">New Page</p>
                <p className="mt-0.5 text-xs text-on-surface-muted">Start a blank block document</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setNewNotebookOpen(true)}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left hover:border-primary/50 hover:bg-surface-subtle/50 transition-colors"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                <FolderPlus className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">New Notebook</p>
                <p className="mt-0.5 text-xs text-on-surface-muted">Organize subjects or projects</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left hover:border-primary/50 hover:bg-surface-subtle/50 transition-colors"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                <Upload className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">Import Note</p>
                <p className="mt-0.5 text-xs text-on-surface-muted">Convert Markdown or text files</p>
              </div>
            </button>

            <Link
              href="/templates"
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left hover:border-primary/50 hover:bg-surface-subtle/50 transition-colors"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                <LayoutTemplate className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">Templates</p>
                <p className="mt-0.5 text-xs text-on-surface-muted">15+ structured page starters</p>
              </div>
            </Link>
          </div>
        </section>

        {/* Recent Pages Grid */}
        <section aria-labelledby="recent-pages-heading">
          <div className="flex items-center justify-between mb-3">
            <h2 id="recent-pages-heading" className="text-sm font-semibold text-on-surface">
              Recent Pages
            </h2>
            <Link
              href="/pages"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              View all pages
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentPages.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentPages.map((page) => (
                <PageCard
                  key={page.id}
                  page={page}
                  onMoveClick={(target) => setMoveTarget(target)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-on-surface-muted" />
              <h3 className="mt-3 text-sm font-semibold text-on-surface">Your workspace has no pages yet</h3>
              <p className="mt-1 text-xs text-on-surface-muted">
                Create a fresh page, start from a template, or restore sample workspace notes.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewPageOpen(true)}
                  className="rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary"
                >
                  Create Page
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetWorkspaceDemoData();
                    pushToast('Sample workspace notes restored', 'success');
                  }}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
                >
                  Restore Sample Notes
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Notebook Overview */}
        <section aria-labelledby="notebooks-overview-heading">
          <div className="flex items-center justify-between mb-3">
            <h2 id="notebooks-overview-heading" className="text-sm font-semibold text-on-surface">
              Notebooks Overview
            </h2>
            <button
              type="button"
              onClick={() => setNewNotebookOpen(true)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              + Add Notebook
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {notebooks.map((nb) => {
              const nbPageCount = pages.filter((p) => p.notebookId === nb.id).length;
              const nbFolderCount = folders.filter((f) => f.notebookId === nb.id).length;
              return (
                <Link
                  key={nb.id}
                  href={`/notebooks/${nb.slug}`}
                  className="rounded-xl border border-border bg-surface p-4 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-primary">
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] text-on-surface-muted tabular-nums">
                      {nb.lastActivity}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-on-surface">{nb.name}</h3>
                  <p className="mt-1 text-xs text-on-surface-muted line-clamp-2">{nb.description}</p>
                  <p className="mt-3 text-[11px] font-medium text-on-surface-muted tabular-nums">
                    {nbPageCount} pages · {nbFolderCount} folders
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <NewPageModal open={newPageOpen} onClose={() => setNewPageOpen(false)} />
      <NewNotebookModal open={newNotebookOpen} onClose={() => setNewNotebookOpen(false)} />
      <ImportNoteModal open={importOpen} onClose={() => setImportOpen(false)} />
      {moveTarget && (
        <MovePageModal
          open={true}
          onClose={() => setMoveTarget(null)}
          pageIds={[moveTarget.id]}
          initialNotebookId={moveTarget.notebookId}
        />
      )}
    </WorkspaceShell>
  );
}
