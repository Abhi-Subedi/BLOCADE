'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  FolderInput,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { PageCard } from '@/components/workspace/page-card';
import { NewPageModal } from '@/components/dialogs/new-page-modal';
import { MovePageModal } from '@/components/dialogs/move-page-modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

const PAGE_SIZE = 9;

export default function AllPagesPage() {
  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const toggleFavoritePage = useWorkspaceStore((state) => state.toggleFavoritePage);
  const duplicatePage = useWorkspaceStore((state) => state.duplicatePage);
  const deletePages = useWorkspaceStore((state) => state.deletePages);
  const bulkFavoritePages = useWorkspaceStore((state) => state.bulkFavoritePages);
  const bulkAddTagToPages = useWorkspaceStore((state) => state.bulkAddTagToPages);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [notebookFilter, setNotebookFilter] = useState<string>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'alpha' | 'created'>('recent');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [moveIds, setMoveIds] = useState<string[] | null>(null);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [tagPromptOpen, setTagPromptOpen] = useState(false);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    pages.forEach((p) => p.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [pages]);

  const scopedFolders = useMemo(
    () =>
      notebookFilter === 'all'
        ? folders
        : folders.filter((f) => f.notebookId === notebookFilter),
    [folders, notebookFilter]
  );

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = pages.filter((p) => {
      if (notebookFilter !== 'all' && p.notebookId !== notebookFilter) return false;
      if (folderFilter !== 'all' && p.folderId !== folderFilter) return false;
      if (tagFilter !== 'all' && !p.tags.includes(tagFilter)) return false;
      if (q) {
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.preview.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return a.createdOrder - b.createdOrder;
      return a.editedOrder - b.editedOrder;
    });
  }, [pages, notebookFilter, folderFilter, tagFilter, search, sortBy]);

  const totalPagesCount = Math.max(1, Math.ceil(filteredPages.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPagesCount);
  const paginatedPages = filteredPages.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    const visibleIds = paginatedPages.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleBulkDelete = () => {
    const count = selectedIds.length;
    deletePages(selectedIds);
    setSelectedIds([]);
    pushToast(`Deleted ${count} ${count === 1 ? 'page' : 'pages'}`);
  };

  const handleBulkTagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkTagInput.trim()) return;
    bulkAddTagToPages(selectedIds, bulkTagInput);
    pushToast(`Tagged ${selectedIds.length} pages with "${bulkTagInput.trim()}"`, 'success');
    setBulkTagInput('');
    setTagPromptOpen(false);
  };

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'All Pages' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">All Pages</h1>
            <p className="mt-1 text-xs sm:text-sm text-on-surface-muted tabular-nums">
              {filteredPages.length} of {pages.length} workspace documents
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={cn(
                  'rounded-md p-1.5 transition-colors',
                  viewMode === 'list'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:text-on-surface'
                )}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={cn(
                  'rounded-md p-1.5 transition-colors',
                  viewMode === 'grid'
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:text-on-surface'
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setNewPageOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Page
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-border bg-surface p-3.5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter pages by title, content, or tag..."
              className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by notebook"
            value={notebookFilter}
            onChange={(e) => {
              setNotebookFilter(e.target.value);
              setFolderFilter('all');
              setCurrentPage(1);
            }}
            className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="all">All Notebooks</option>
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by folder"
            value={folderFilter}
            onChange={(e) => {
              setFolderFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="all">All Folders</option>
            {scopedFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="all">All Tags</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort pages"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="recent">Recently Edited</option>
              <option value="alpha">Title (A–Z)</option>
              <option value="created">Newest Created</option>
            </select>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary-container px-4 py-2.5 text-xs">
            <span className="font-semibold text-on-primary-container tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMoveIds(selectedIds)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
              >
                <FolderInput className="h-3.5 w-3.5" />
                Move
              </button>
              <button
                type="button"
                onClick={() => setTagPromptOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
              >
                <Tag className="h-3.5 w-3.5" />
                Add Tag
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkFavoritePages(selectedIds, true);
                  pushToast(`Starred ${selectedIds.length} pages`, 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface hover:bg-surface-subtle"
              >
                <Star className="h-3.5 w-3.5" />
                Favorite
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="inline-flex items-center gap-1.5 rounded-md bg-danger px-2.5 py-1.5 font-medium text-on-danger hover:opacity-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-on-primary-container hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {tagPromptOpen && selectedIds.length > 0 && (
          <form
            onSubmit={handleBulkTagSubmit}
            className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3"
          >
            <input
              type="text"
              value={bulkTagInput}
              onChange={(e) => setBulkTagInput(e.target.value)}
              placeholder="Enter tag label (e.g. Exam Prep)"
              className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Apply Tag
            </button>
          </form>
        )}

        {/* Content List / Grid */}
        {paginatedPages.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-12 text-center">
            <FileText className="mx-auto h-8 w-8 text-on-surface-muted" />
            <h2 className="mt-3 text-sm font-semibold text-on-surface">No matching pages found</h2>
            <p className="mt-1 text-xs text-on-surface-muted">
              Try clearing your filters or create a new page in this workspace.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setNotebookFilter('all');
                setFolderFilter('all');
                setTagFilter('all');
              }}
              className="mt-4 rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedPages.map((page) => (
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
                      aria-label="Select all pages on current page"
                      checked={
                        paginatedPages.length > 0 &&
                        paginatedPages.every((p) => selectedIds.includes(p.id))
                      }
                      onChange={toggleSelectAllOnPage}
                      className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Title</th>
                  <th className="hidden md:table-cell px-4 py-3">Location</th>
                  <th className="hidden sm:table-cell px-4 py-3">Tags</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {paginatedPages.map((page) => (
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
                        className="font-semibold text-on-surface hover:text-primary transition-colors"
                      >
                        {page.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-on-surface-muted line-clamp-1">
                        {page.preview}
                      </p>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-on-surface-muted whitespace-nowrap">
                      {page.notebookName} · {page.folderName}
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 text-on-surface-muted">
                      {page.tags.slice(0, 2).join(', ') || page.pageType}
                    </td>
                    <td className="px-4 py-3 text-on-surface-muted tabular-nums whitespace-nowrap">
                      {page.editedLabel}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleFavoritePage(page.id)}
                          aria-label={page.favorite ? 'Remove favorite' : 'Add favorite'}
                          className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-warning"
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
                          aria-label={`Duplicate ${page.title}`}
                          className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMoveIds([page.id])}
                          aria-label={`Move ${page.title}`}
                          className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
                        >
                          <FolderInput className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deletePages([page.id]);
                            pushToast(`Deleted "${page.title}"`);
                          }}
                          aria-label={`Delete ${page.title}`}
                          className="rounded p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPagesCount > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-on-surface-muted">
            <span className="tabular-nums">
              Page {safePage} of {totalPagesCount}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface disabled:opacity-40 hover:bg-surface-subtle"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPagesCount}
                onClick={() => setCurrentPage((p) => Math.min(totalPagesCount, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 font-medium text-on-surface disabled:opacity-40 hover:bg-surface-subtle"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <NewPageModal open={newPageOpen} onClose={() => setNewPageOpen(false)} />
      {moveIds && (
        <MovePageModal open={true} onClose={() => setMoveIds(null)} pageIds={moveIds} />
      )}
    </WorkspaceShell>
  );
}
