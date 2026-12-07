'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Edit3,
  FileText,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { PageCard } from '@/components/workspace/page-card';
import { NewPageModal } from '@/components/dialogs/new-page-modal';
import { NewFolderModal } from '@/components/dialogs/new-folder-modal';
import { MovePageModal } from '@/components/dialogs/move-page-modal';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

export default function NotebookDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();

  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const pages = useWorkspaceStore((state) => state.pages);
  const activity = useWorkspaceStore((state) => state.activity);
  const renameNotebook = useWorkspaceStore((state) => state.renameNotebook);
  const deleteNotebook = useWorkspaceStore((state) => state.deleteNotebook);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const notebook = notebooks.find((n) => n.slug === slug);

  const [tab, setTab] = useState<'overview' | 'pages' | 'folders' | 'activity'>('overview');
  const [folderChip, setFolderChip] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'alpha'>('recent');
  const [menuOpen, setMenuOpen] = useState(false);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState(notebook?.name ?? '');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<PageDocument | null>(null);

  const nbFolders = useMemo(
    () => (notebook ? folders.filter((f) => f.notebookId === notebook.id) : []),
    [folders, notebook]
  );

  const nbPages = useMemo(() => {
    if (!notebook) return [];
    return pages
      .filter((p) => {
        if (p.notebookId !== notebook.id) return false;
        if (folderChip !== 'all' && p.folderId !== folderChip) return false;
        return true;
      })
      .sort((a, b) =>
        sortBy === 'alpha' ? a.title.localeCompare(b.title) : a.editedOrder - b.editedOrder
      );
  }, [pages, notebook, folderChip, sortBy]);

  const nbActivity = useMemo(
    () => (notebook ? activity.filter((a) => a.notebookId === notebook.id) : []),
    [activity, notebook]
  );

  if (!notebook) {
    return (
      <WorkspaceShell breadcrumbs={[{ label: 'Notebooks', href: '/notebooks' }, { label: 'Not Found' }]}>
        <div className="p-12 text-center">
          <h1 className="text-lg font-semibold text-on-surface">Notebook not found</h1>
          <Link href="/notebooks" className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">
            Return to Notebooks
          </Link>
        </div>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      breadcrumbs={[
        { label: 'Notebooks', href: '/notebooks' },
        { label: notebook.name },
      ]}
      defaultNotebookId={notebook.id}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Notebook Header */}
        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-on-surface">
                  {notebook.name}
                </h1>
                <p className="mt-1 text-sm text-on-surface-muted max-w-2xl">
                  {notebook.description}
                </p>
                <p className="mt-2 text-xs text-on-surface-muted">
                  Owner: {notebook.owner} · Created {notebook.createdAt} · Last activity {notebook.lastActivity}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                New Folder
              </button>
              <button
                type="button"
                onClick={() => setNewPageOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                New Page
              </button>
              <Link
                href="/shared"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="Notebook options"
                  className="rounded-lg border border-border bg-background p-2 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-border bg-surface p-1 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setRenameVal(notebook.name);
                        setRenameOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-on-surface-muted" />
                      Rename Notebook
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setDeleteConfirmOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-danger hover:bg-surface-subtle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Notebook
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Summary Stat Cards */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-[11px] font-medium text-on-surface-muted">Total Pages</p>
              <p className="mt-1 text-xl font-bold text-on-surface tabular-nums">
                {pages.filter((p) => p.notebookId === notebook.id).length}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-[11px] font-medium text-on-surface-muted">Folders</p>
              <p className="mt-1 text-xl font-bold text-on-surface tabular-nums">
                {nbFolders.length}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-[11px] font-medium text-on-surface-muted">Starred in Notebook</p>
              <p className="mt-1 text-xl font-bold text-on-surface tabular-nums">
                {pages.filter((p) => p.notebookId === notebook.id && p.favorite).length}
              </p>
            </div>
          </div>
        </section>

        {/* Tabs + Sorting */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-1">
            {(['overview', 'pages', 'folders', 'activity'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap',
                  tab === key
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                )}
              >
                {key}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort notebook pages"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'alpha')}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="recent">Recently Edited</option>
            <option value="alpha">Alphabetical</option>
          </select>
        </div>

        {/* Folders Section */}
        {(tab === 'overview' || tab === 'folders') && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-on-surface">Folders</h2>
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="text-xs font-semibold text-primary hover:underline"
              >
                + Add Folder
              </button>
            </div>

            {nbFolders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
                <FolderOpen className="mx-auto h-7 w-7 text-on-surface-muted" />
                <p className="mt-2 text-xs font-medium text-on-surface">No folders yet</p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  Create folders inside {notebook.name} to organize related subjects.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {nbFolders.map((folder) => {
                  const count = pages.filter((p) => p.folderId === folder.id).length;
                  return (
                    <Link
                      key={folder.id}
                      href={`/folders/${folder.slug}`}
                      className="rounded-xl border border-border bg-surface p-4 hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-primary">
                          <FolderOpen className="h-4 w-4" />
                        </span>
                        <span className="text-[11px] text-on-surface-muted tabular-nums">
                          {count} {count === 1 ? 'page' : 'pages'}
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-on-surface">{folder.name}</h3>
                      <p className="mt-1 text-xs text-on-surface-muted line-clamp-2">
                        {folder.description}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Pages Section */}
        {(tab === 'overview' || tab === 'pages') && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-on-surface">Pages in {notebook.name}</h2>
              {nbFolders.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFolderChip('all')}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      folderChip === 'all'
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-border bg-surface text-on-surface-muted hover:text-on-surface'
                    )}
                  >
                    All
                  </button>
                  {nbFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setFolderChip(folder.id)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        folderChip === folder.id
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-border bg-surface text-on-surface-muted hover:text-on-surface'
                      )}
                    >
                      {folder.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {nbPages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center">
                <FileText className="mx-auto h-7 w-7 text-on-surface-muted" />
                <p className="mt-2 text-xs font-medium text-on-surface">No pages in this selection</p>
                <button
                  type="button"
                  onClick={() => setNewPageOpen(true)}
                  className="mt-3 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary"
                >
                  Create Page
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {nbPages.map((page) => (
                  <PageCard
                    key={page.id}
                    page={page}
                    onMoveClick={(target) => setMoveTarget(target)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Activity Section */}
        {tab === 'activity' && (
          <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Activity className="h-4 w-4 text-primary" />
              Recent Activity in {notebook.name}
            </h2>
            {nbActivity.length === 0 ? (
              <p className="text-xs text-on-surface-muted">No recent activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {nbActivity.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <span className="text-on-surface">
                      {item.actionText} <strong className="font-semibold">{item.targetName}</strong>
                    </span>
                    <span className="text-on-surface-muted shrink-0">{item.timeLabel}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      <NewPageModal
        open={newPageOpen}
        onClose={() => setNewPageOpen(false)}
        defaultNotebookId={notebook.id}
      />
      <NewFolderModal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        defaultNotebookId={notebook.id}
      />
      {moveTarget && (
        <MovePageModal
          open={true}
          onClose={() => setMoveTarget(null)}
          pageIds={[moveTarget.id]}
          initialNotebookId={moveTarget.notebookId}
        />
      )}

      {/* Rename Modal */}
      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename Notebook"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameVal.trim()) return;
            renameNotebook(notebook.id, renameVal);
            pushToast(`Renamed notebook to "${renameVal.trim()}"`, 'success');
            setRenameOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={renameVal}
            onChange={(e) => setRenameVal(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Save Name
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title={`Delete "${notebook.name}"?`}
        description="This removes the notebook along with its folders and pages from your workspace."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(false)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              deleteNotebook(notebook.id);
              pushToast(`Deleted notebook "${notebook.name}"`);
              setDeleteConfirmOpen(false);
              router.push('/notebooks');
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Delete Notebook
          </button>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
