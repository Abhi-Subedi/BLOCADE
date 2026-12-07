'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Copy,
  Download,
  Edit3,
  FileText,
  FolderInput,
  FolderOpen,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { PageCard } from '@/components/workspace/page-card';
import { NewPageModal } from '@/components/dialogs/new-page-modal';
import { MovePageModal } from '@/components/dialogs/move-page-modal';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

export default function FolderDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();

  const folders = useWorkspaceStore((state) => state.folders);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const pages = useWorkspaceStore((state) => state.pages);
  const activity = useWorkspaceStore((state) => state.activity);
  const renameFolder = useWorkspaceStore((state) => state.renameFolder);
  const moveFolder = useWorkspaceStore((state) => state.moveFolder);
  const deleteFolder = useWorkspaceStore((state) => state.deleteFolder);
  const toggleFavoritePage = useWorkspaceStore((state) => state.toggleFavoritePage);
  const bulkFavoritePages = useWorkspaceStore((state) => state.bulkFavoritePages);
  const deletePages = useWorkspaceStore((state) => state.deletePages);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const folder = folders.find((f) => f.slug === slug);
  const parentNotebook = notebooks.find((n) => n.id === folder?.notebookId);

  const [tab, setTab] = useState<'overview' | 'pages' | 'activity'>('pages');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'alpha'>('recent');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  const [newPageOpen, setNewPageOpen] = useState(false);
  const [moveIds, setMoveIds] = useState<string[] | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState(folder?.name ?? '');
  const [moveFolderOpen, setMoveFolderOpen] = useState(false);
  const [targetNbId, setTargetNbId] = useState(parentNotebook?.id ?? notebooks[0]?.id ?? '');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const folderPages = useMemo(() => {
    if (!folder) return [];
    const q = search.trim().toLowerCase();
    return pages
      .filter((p) => {
        if (p.folderId !== folder.id) return false;
        if (typeFilter !== 'all' && p.pageType !== typeFilter) return false;
        if (q && !p.title.toLowerCase().includes(q) && !p.preview.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === 'alpha' ? a.title.localeCompare(b.title) : a.editedOrder - b.editedOrder
      );
  }, [pages, folder, typeFilter, search, sortBy]);

  const folderActivity = useMemo(
    () => (folder ? activity.filter((a) => a.folderId === folder.id) : []),
    [activity, folder]
  );

  if (!folder) {
    return (
      <WorkspaceShell breadcrumbs={[{ label: 'Folders', href: '/folders' }, { label: 'Not Found' }]}>
        <div className="p-12 text-center">
          <h1 className="text-lg font-semibold text-on-surface">Folder not found</h1>
          <Link href="/folders" className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">
            Return to Folders
          </Link>
        </div>
      </WorkspaceShell>
    );
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExportFolderSummary = () => {
    const md = `# ${folder.name}\n\n${folder.description}\n\n` +
      folderPages.map((p) => `- **${p.title}** (${p.pageType}) — ${p.preview}`).join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${folder.slug}-index.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${folder.name} Markdown index`, 'success');
  };

  return (
    <WorkspaceShell
      breadcrumbs={[
        { label: 'Notebooks', href: '/notebooks' },
        ...(parentNotebook
          ? [{ label: parentNotebook.name, href: `/notebooks/${parentNotebook.slug}` }]
          : []),
        { label: folder.name },
      ]}
      defaultNotebookId={folder.notebookId}
      defaultFolderId={folder.id}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Folder Header */}
        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                <FolderOpen className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-on-surface">
                  {folder.name}
                </h1>
                <p className="mt-1 text-sm text-on-surface-muted max-w-2xl">
                  {folder.description}
                </p>
                <p className="mt-2 text-xs text-on-surface-muted tabular-nums">
                  {folderPages.length} {folderPages.length === 1 ? 'page' : 'pages'} · Last edited {folder.lastEdited}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNewPageOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                New Page
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="Folder context actions"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
                >
                  <MoreHorizontal className="h-4 w-4" />
                  <span>Folder Actions</span>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-border bg-surface p-1 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setNewPageOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <Plus className="h-3.5 w-3.5 text-on-surface-muted" />
                      New Page in Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setRenameVal(folder.name);
                        setRenameOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-on-surface-muted" />
                      Rename Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setTargetNbId(folder.notebookId);
                        setMoveFolderOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <FolderInput className="h-3.5 w-3.5 text-on-surface-muted" />
                      Move to Notebook
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        handleExportFolderSummary();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <Download className="h-3.5 w-3.5 text-on-surface-muted" />
                      Export Markdown Index
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigator.clipboard?.writeText(window.location.href);
                        pushToast('Folder link copied to clipboard', 'success');
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <Copy className="h-3.5 w-3.5 text-on-surface-muted" />
                      Copy Folder Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setDeleteOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-danger hover:bg-surface-subtle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Folder
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Tabs & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-1">
            {(['pages', 'overview', 'activity'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                  tab === key
                    ? 'bg-primary-container text-on-primary-container font-semibold'
                    : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                )}
              >
                {key}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search in folder..."
                className="w-44 rounded-lg border border-border bg-surface pl-8 pr-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by document type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-on-surface"
            >
              <option value="all">All Types</option>
              <option value="Lecture">Lecture</option>
              <option value="Practical">Practical</option>
              <option value="Reference">Reference</option>
              <option value="Notes">Notes</option>
              <option value="Strategy">Strategy</option>
            </select>

            <select
              aria-label="Sort folder pages"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'alpha')}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-on-surface"
            >
              <option value="recent">Recently Edited</option>
              <option value="alpha">Alphabetical</option>
            </select>

            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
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
            </div>
          </div>
        </div>

        {/* Bulk Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary-container px-4 py-2.5 text-xs">
            <span className="font-semibold text-on-primary-container tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMoveIds(selectedIds)}
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
              >
                Move
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkFavoritePages(selectedIds, true);
                  pushToast(`Starred ${selectedIds.length} pages`, 'success');
                }}
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
              >
                Favorite
              </button>
              <button
                type="button"
                onClick={() => {
                  deletePages(selectedIds);
                  setSelectedIds([]);
                  pushToast('Deleted selected pages');
                }}
                className="rounded-md bg-danger px-2.5 py-1.5 font-medium text-on-danger"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {tab === 'overview' && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs text-on-surface-muted">Documents</p>
              <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
                {folderPages.length}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs text-on-surface-muted">Starred Pages</p>
              <p className="mt-1 text-2xl font-bold text-on-surface tabular-nums">
                {folderPages.filter((p) => p.favorite).length}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs text-on-surface-muted">Parent Notebook</p>
              <p className="mt-1 text-lg font-semibold text-on-surface">
                {parentNotebook?.name ?? 'Workspace'}
              </p>
            </div>
          </section>
        )}

        {(tab === 'pages' || tab === 'overview') && (
          folderPages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-on-surface-muted" />
              <p className="mt-3 text-sm font-semibold text-on-surface">No pages in {folder.name}</p>
              <button
                type="button"
                onClick={() => setNewPageOpen(true)}
                className="mt-3 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary"
              >
                + New Page in {folder.name}
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {folderPages.map((page) => (
                <PageCard
                  key={page.id}
                  page={page}
                  selectable
                  selected={selectedIds.includes(page.id)}
                  onToggleSelect={toggleSelect}
                  onMoveClick={(target: PageDocument) => setMoveIds([target.id])}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all folder pages"
                        checked={
                          folderPages.length > 0 &&
                          folderPages.every((p) => selectedIds.includes(p.id))
                        }
                        onChange={() => {
                          const all = folderPages.every((p) => selectedIds.includes(p.id));
                          setSelectedIds(all ? [] : folderPages.map((p) => p.id));
                        }}
                        className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3">Page</th>
                    <th className="hidden sm:table-cell px-4 py-3">Type</th>
                    <th className="px-4 py-3">Last Edited</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {folderPages.map((page) => (
                    <tr key={page.id} className="hover:bg-surface-subtle/60 transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(page.id)}
                          onChange={() => toggleSelect(page.id)}
                          aria-label={`Select ${page.title}`}
                          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/editor/${page.id}`}
                          className="font-semibold text-on-surface hover:text-primary"
                        >
                          {page.title}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-on-surface-muted line-clamp-1">
                          {page.preview}
                        </p>
                      </td>
                      <td className="hidden sm:table-cell px-4 py-3 text-on-surface-muted">
                        {page.pageType}
                      </td>
                      <td className="px-4 py-3 text-on-surface-muted tabular-nums">
                        {page.editedLabel}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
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
                          onClick={() => setMoveIds([page.id])}
                          aria-label="Move page"
                          className="rounded p-1.5 text-on-surface-muted hover:text-on-surface"
                        >
                          <FolderInput className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'activity' && (
          <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Activity className="h-4 w-4 text-primary" />
              Folder Activity
            </h2>
            {folderActivity.length === 0 ? (
              <p className="text-xs text-on-surface-muted">No recent edits logged in this folder.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {folderActivity.map((entry) => (
                  <li key={entry.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span>
                      {entry.actionText} <strong>{entry.targetName}</strong>
                    </span>
                    <span className="text-on-surface-muted">{entry.timeLabel}</span>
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
        defaultNotebookId={folder.notebookId}
        defaultFolderId={folder.id}
      />
      {moveIds && (
        <MovePageModal
          open={true}
          onClose={() => setMoveIds(null)}
          pageIds={moveIds}
          initialNotebookId={folder.notebookId}
        />
      )}

      {/* Rename Folder Modal */}
      <Modal open={renameOpen} onClose={() => setRenameOpen(false)} title="Rename Folder">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameVal.trim()) return;
            renameFolder(folder.id, renameVal);
            pushToast(`Renamed folder to "${renameVal.trim()}"`, 'success');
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
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Move Folder Modal */}
      <Modal open={moveFolderOpen} onClose={() => setMoveFolderOpen(false)} title="Move Folder to Notebook">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            moveFolder(folder.id, targetNbId);
            pushToast(`Moved "${folder.name}"`, 'success');
            setMoveFolderOpen(false);
          }}
          className="space-y-4"
        >
          <select
            value={targetNbId}
            onChange={(e) => setTargetNbId(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMoveFolderOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Move Folder
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Folder Confirm */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete "${folder.name}"?`}
        description="Pages inside this folder will be kept under the notebook root."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDeleteOpen(false)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              deleteFolder(folder.id);
              pushToast(`Deleted folder "${folder.name}"`);
              setDeleteOpen(false);
              router.push(parentNotebook ? `/notebooks/${parentNotebook.slug}` : '/notebooks');
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Delete Folder
          </button>
        </div>
      </Modal>
    </WorkspaceShell>
  );
}
