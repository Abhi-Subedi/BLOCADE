'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Clock,
  Copy,
  FileText,
  FolderInput,
  LayoutGrid,
  List,
  Star,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { PageCard } from '@/components/workspace/page-card';
import { MovePageModal } from '@/components/dialogs/move-page-modal';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

export function LibraryView({ defaultTab }: { defaultTab: 'favorites' | 'recent' }) {
  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const toggleFavoritePage = useWorkspaceStore((state) => state.toggleFavoritePage);
  const duplicatePage = useWorkspaceStore((state) => state.duplicatePage);
  const deletePages = useWorkspaceStore((state) => state.deletePages);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [tab, setTab] = useState<'favorites' | 'recent'>(defaultTab);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [notebookFilter, setNotebookFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'recent' | 'alpha'>('recent');
  const [moveTarget, setMoveTarget] = useState<PageDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PageDocument | null>(null);

  const favoritePages = useMemo(() => {
    return pages
      .filter((p) => {
        if (!p.favorite) return false;
        if (notebookFilter !== 'all' && p.notebookId !== notebookFilter) return false;
        return true;
      })
      .sort((a, b) =>
        sortBy === 'alpha' ? a.title.localeCompare(b.title) : a.editedOrder - b.editedOrder
      );
  }, [pages, notebookFilter, sortBy]);

  const recentGroups = useMemo(() => {
    const scoped = pages.filter(
      (p) => notebookFilter === 'all' || p.notebookId === notebookFilter
    );
    const ordered = [...scoped].sort((a, b) => a.editedOrder - b.editedOrder);
    return {
      Today: ordered.filter((p) => p.recentGroup === 'Today'),
      Yesterday: ordered.filter((p) => p.recentGroup === 'Yesterday'),
      'Earlier this week': ordered.filter((p) => p.recentGroup === 'Earlier this week'),
    };
  }, [pages, notebookFilter]);

  return (
    <WorkspaceShell
      breadcrumbs={[{ label: tab === 'favorites' ? 'Favorites' : 'Recent Documents' }]}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">
              {tab === 'favorites' ? 'Favorites' : 'Recent History'}
            </h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              {tab === 'favorites'
                ? 'Pages you starred for rapid everyday reference.'
                : 'Chronological log of documents you opened or edited recently.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setTab('favorites')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  tab === 'favorites'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-muted hover:text-on-surface'
                )}
              >
                <Star className="h-3.5 w-3.5" />
                Favorites ({pages.filter((p) => p.favorite).length})
              </button>
              <button
                type="button"
                onClick={() => setTab('recent')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  tab === 'recent'
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-muted hover:text-on-surface'
                )}
              >
                <Clock className="h-3.5 w-3.5" />
                Recent
              </button>
            </div>
          </div>
        </div>

        {/* Filter & View Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by notebook"
              value={notebookFilter}
              onChange={(e) => setNotebookFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-on-surface"
            >
              <option value="all">All Notebooks</option>
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.name}
                </option>
              ))}
            </select>

            {tab === 'favorites' && (
              <select
                aria-label="Sort favorites"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'alpha')}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-on-surface"
              >
                <option value="recent">Recently Edited</option>
                <option value="alpha">Alphabetical</option>
              </select>
            )}
          </div>

          {tab === 'favorites' && (
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={cn(
                  'rounded-md p-1.5',
                  viewMode === 'grid'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted'
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={cn(
                  'rounded-md p-1.5',
                  viewMode === 'list'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted'
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Favorites Body */}
        {tab === 'favorites' && (
          favoritePages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-12 text-center">
              <Star className="mx-auto h-8 w-8 text-on-surface-muted" />
              <h2 className="mt-3 text-sm font-semibold text-on-surface">No starred pages</h2>
              <p className="mt-1 text-xs text-on-surface-muted">
                Click the star icon on any page card or document header to bookmark it here.
              </p>
              <Link
                href="/pages"
                className="mt-4 inline-flex rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary"
              >
                Browse All Pages
              </Link>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoritePages.map((page) => (
                <PageCard
                  key={page.id}
                  page={page}
                  onMoveClick={(target) => setMoveTarget(target)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
              {favoritePages.map((page) => (
                <div key={page.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                  <Link href={`/editor/${page.id}`} className="flex items-center gap-3 min-w-0 flex-1">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-on-surface truncate hover:text-primary">
                        {page.title}
                      </p>
                      <p className="text-[11px] text-on-surface-muted truncate">
                        {page.notebookName} · {page.folderName} · {page.editedLabel}
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        toggleFavoritePage(page.id);
                        pushToast(`Removed "${page.title}" from favorites`);
                      }}
                      aria-label="Remove from favorites"
                      className="rounded p-1.5 text-warning hover:bg-surface-subtle"
                    >
                      <Star className="h-3.5 w-3.5 fill-warning" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveTarget(page)}
                      aria-label="Move page"
                      className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle"
                    >
                      <FolderInput className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(page)}
                      aria-label="Delete page"
                      className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* Recent Chronological Groups */}
        {tab === 'recent' && (
          <div className="space-y-6">
            {(['Today', 'Yesterday', 'Earlier this week'] as const).map((group) => {
              const items = recentGroups[group];
              if (items.length === 0) return null;
              return (
                <section key={group} className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                    {group}
                  </h2>
                  <div className="rounded-xl border border-border bg-surface divide-y divide-border-subtle">
                    {items.map((page) => (
                      <div
                        key={page.id}
                        className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                      >
                        <Link
                          href={`/editor/${page.id}`}
                          className="flex items-center gap-3 min-w-0 flex-1"
                        >
                          <FileText className="h-4 w-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface truncate hover:text-primary">
                              {page.title}
                            </p>
                            <p className="text-[11px] text-on-surface-muted truncate">
                              {page.notebookName} · {page.folderName}
                            </p>
                          </div>
                        </Link>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline text-[11px] text-on-surface-muted tabular-nums">
                            Opened {page.lastOpenedLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFavoritePage(page.id)}
                            aria-label="Toggle favorite"
                            className="rounded p-1.5 text-on-surface-muted hover:text-warning"
                          >
                            <Star
                              className={cn(
                                'h-3.5 w-3.5',
                                page.favorite && 'fill-warning text-warning'
                              )}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy = duplicatePage(page.id);
                              if (copy) pushToast(`Duplicated "${page.title}"`, 'success');
                            }}
                            aria-label="Duplicate page"
                            className="rounded p-1.5 text-on-surface-muted hover:text-on-surface"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {moveTarget && (
        <MovePageModal
          open={true}
          onClose={() => setMoveTarget(null)}
          pageIds={[moveTarget.id]}
          initialNotebookId={moveTarget.notebookId}
        />
      )}

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.title ?? ''}"?`}
        description="This permanently deletes the page from your workspace."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!deleteTarget) return;
              deletePages([deleteTarget.id]);
              pushToast(`Deleted "${deleteTarget.title}"`);
              setDeleteTarget(null);
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Delete Page
          </button>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
