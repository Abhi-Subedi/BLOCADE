'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, FileText, FolderOpen, Search, Star } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const recentSearches = useWorkspaceStore((state) => state.recentSearches);
  const addRecentSearch = useWorkspaceStore((state) => state.addRecentSearch);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        pages: pages.slice(0, 5),
        notebooks: notebooks.slice(0, 3),
        folders: folders.slice(0, 3),
      };
    }
    return {
      pages: pages
        .filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.preview.toLowerCase().includes(q) ||
            p.tags.some((t) => t.toLowerCase().includes(q))
        )
        .slice(0, 6),
      notebooks: notebooks.filter((n) => n.name.toLowerCase().includes(q)).slice(0, 3),
      folders: folders.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 3),
    };
  }, [query, pages, notebooks, folders]);

  const go = (href: string, searchTerm?: string) => {
    if (searchTerm) addRecentSearch(searchTerm);
    handleClose();
    router.push(href);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    if (clean) {
      addRecentSearch(clean);
      handleClose();
      router.push(`/search?q=${encodeURIComponent(clean)}`);
    } else {
      handleClose();
      router.push('/search');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Quick Search"
      description="Jump directly to any page, notebook, or folder across your workspace."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a page title, tag, notebook, or press Enter for full search..."
            className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2.5 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
          />
        </div>

        {!query.trim() && recentSearches.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted mb-1.5">
              Recent Searches
            </p>
            <div className="flex flex-wrap gap-1.5">
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => go(`/search?q=${encodeURIComponent(term)}`, term)}
                  className="rounded-md border border-border bg-surface-subtle px-2.5 py-1 text-xs text-on-surface hover:border-primary hover:text-primary transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {results.pages.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted mb-1">
                Pages
              </p>
              <div className="space-y-1">
                {results.pages.map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => go(`/editor/${page.id}`, query.trim() || undefined)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-subtle transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-on-surface">
                          {page.title}
                        </p>
                        <p className="truncate text-[11px] text-on-surface-muted">
                          {page.notebookName} · {page.folderName}
                        </p>
                      </div>
                    </div>
                    {page.favorite && <Star className="h-3.5 w-3.5 text-warning fill-warning shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.notebooks.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted mb-1">
                Notebooks
              </p>
              <div className="space-y-1">
                {results.notebooks.map((nb) => (
                  <button
                    key={nb.id}
                    type="button"
                    onClick={() => go(`/notebooks/${nb.slug}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-subtle transition-colors"
                  >
                    <span className="flex items-center gap-2 text-xs font-medium text-on-surface">
                      <BookOpen className="h-3.5 w-3.5 text-primary" />
                      {nb.name}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-on-surface-muted" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.folders.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted mb-1">
                Folders
              </p>
              <div className="space-y-1">
                {results.folders.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => go(`/folders/${folder.slug}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-subtle transition-colors"
                  >
                    <span className="flex items-center gap-2 text-xs font-medium text-on-surface">
                      <FolderOpen className="h-3.5 w-3.5 text-primary" />
                      {folder.name}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-on-surface-muted" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.pages.length === 0 &&
            results.notebooks.length === 0 &&
            results.folders.length === 0 && (
              <div className="rounded-lg border border-border bg-background p-6 text-center">
                <p className="text-xs font-medium text-on-surface">
                  No direct matches for &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1 text-[11px] text-on-surface-muted">
                  Press Enter to run a full-text search across page contents and tags.
                </p>
              </div>
            )}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-on-surface-muted">
          <span>Enter to open full search results</span>
          <button
            type="submit"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            Go to Global Search
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </form>
    </Modal>
  );
}
