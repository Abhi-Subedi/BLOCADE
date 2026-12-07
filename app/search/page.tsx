'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Clock,
  FileText,
  FolderOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const regex = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={i}
            className="rounded bg-primary-container px-0.5 text-on-primary-container font-semibold"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function GlobalSearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';

  const pages = useWorkspaceStore((state) => state.pages);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const recentSearches = useWorkspaceStore((state) => state.recentSearches);
  const addRecentSearch = useWorkspaceStore((state) => state.addRecentSearch);
  const removeRecentSearch = useWorkspaceStore((state) => state.removeRecentSearch);
  const clearRecentSearches = useWorkspaceStore((state) => state.clearRecentSearches);

  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<'all' | 'pages' | 'content' | 'notebooks' | 'folders'>('all');
  const [notebookFilter, setNotebookFilter] = useState('all');

  const q = query.trim().toLowerCase();

  const matches = useMemo(() => {
    const matchedPages = pages.filter((p) => {
      if (notebookFilter !== 'all' && p.notebookId !== notebookFilter) return false;
      if (!q) return false;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    const matchedContent = pages.filter((p) => {
      if (notebookFilter !== 'all' && p.notebookId !== notebookFilter) return false;
      if (!q) return false;
      return (
        p.preview.toLowerCase().includes(q) ||
        JSON.stringify(p.content).toLowerCase().includes(q)
      );
    });

    const matchedNotebooks = notebooks.filter((n) =>
      q ? n.name.toLowerCase().includes(q) || n.description.toLowerCase().includes(q) : false
    );

    const matchedFolders = folders.filter((f) =>
      q ? f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) : false
    );

    return { matchedPages, matchedContent, matchedNotebooks, matchedFolders };
  }, [pages, notebooks, folders, notebookFilter, q]);

  const totalHits =
    matches.matchedPages.length +
    matches.matchedContent.length +
    matches.matchedNotebooks.length +
    matches.matchedFolders.length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) addRecentSearch(query.trim());
  };

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Global Search' }]}>
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">Global Search</h1>
          <p className="mt-1 text-sm text-on-surface-muted">
            Search across page titles, block text, tags, notebooks, and folders.
          </p>
        </div>

        {/* Search Input + Notebook Scope */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-3 rounded-xl border border-border bg-surface p-3.5"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Electromagnetism, Kirchhoff, JavaScript, Physics..."
              className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <select
            aria-label="Scope notebook"
            value={notebookFilter}
            onChange={(e) => setNotebookFilter(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
          >
            <option value="all">All Notebooks</option>
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
          >
            Search
          </button>
        </form>

        {/* Empty Query: Recent Searches + Suggestions */}
        {!q ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  Recent Searches
                </h2>
                {recentSearches.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-[11px] font-medium text-on-surface-muted hover:text-danger"
                  >
                    Clear all
                  </button>
                )}
              </div>
              {recentSearches.length === 0 ? (
                <p className="text-xs text-on-surface-muted">No recent search history.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => (
                    <span
                      key={term}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setQuery(term)}
                        className="font-medium text-on-surface hover:text-primary"
                      >
                        {term}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecentSearch(term)}
                        aria-label={`Remove ${term}`}
                        className="text-on-surface-muted hover:text-danger"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Suggested Topics
              </h2>
              <div className="flex flex-wrap gap-2">
                {['Physics', 'Maxwell', 'JavaScript', 'AI', 'Product', 'YouTube'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setQuery(chip);
                      addRecentSearch(chip);
                    }}
                    className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <>
            {/* Result Category Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: 'all', label: `All (${totalHits})` },
                  { id: 'pages', label: `Pages (${matches.matchedPages.length})` },
                  { id: 'content', label: `Block Content (${matches.matchedContent.length})` },
                  { id: 'notebooks', label: `Notebooks (${matches.matchedNotebooks.length})` },
                  { id: 'folders', label: `Folders (${matches.matchedFolders.length})` },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id as typeof tab)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      tab === item.id
                        ? 'bg-primary-container text-on-primary-container font-semibold'
                        : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {totalHits === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-12 text-center">
                <Search className="mx-auto h-8 w-8 text-on-surface-muted" />
                <h2 className="mt-3 text-sm font-semibold text-on-surface">
                  No results for &ldquo;{query}&rdquo;
                </h2>
                <p className="mt-1 text-xs text-on-surface-muted">
                  Check spelling, broaden your notebook filter, or search for &ldquo;Physics&rdquo; or &ldquo;AI&rdquo;.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {(tab === 'all' || tab === 'pages') && matches.matchedPages.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      Matching Pages
                    </h2>
                    <div className="space-y-2">
                      {matches.matchedPages.map((p) => (
                        <Link
                          key={p.id}
                          href={`/editor/${p.id}`}
                          className="flex items-start justify-between gap-4 rounded-xl border border-border bg-surface p-4 hover:border-primary/40 transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <FileText className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface">
                                <HighlightText text={p.title} query={query} />
                              </p>
                              <p className="mt-0.5 text-xs text-on-surface-muted line-clamp-1">
                                <HighlightText text={p.subtitle || p.preview} query={query} />
                              </p>
                              <p className="mt-1.5 text-[11px] text-on-surface-muted">
                                {p.notebookName} · {p.folderName} · {p.tags.join(', ')}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] text-on-surface-muted shrink-0">
                            {p.editedLabel}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'content') && matches.matchedContent.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      In-Document Block Matches
                    </h2>
                    <div className="space-y-2">
                      {matches.matchedContent.map((p) => (
                        <Link
                          key={`content-${p.id}`}
                          href={`/editor/${p.id}`}
                          className="block rounded-xl border border-border bg-surface p-4 hover:border-primary/40 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-on-surface">{p.title}</span>
                            <span className="text-[11px] text-on-surface-muted">{p.notebookName}</span>
                          </div>
                          <p className="mt-1 text-xs text-on-surface-muted">
                            <HighlightText text={p.preview} query={query} />
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'notebooks') && matches.matchedNotebooks.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      Notebooks
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {matches.matchedNotebooks.map((nb) => (
                        <Link
                          key={nb.id}
                          href={`/notebooks/${nb.slug}`}
                          className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 hover:border-primary/40"
                        >
                          <BookOpen className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-on-surface">
                              <HighlightText text={nb.name} query={query} />
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-muted line-clamp-1">
                              {nb.description}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {(tab === 'all' || tab === 'folders') && matches.matchedFolders.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-on-surface-muted">
                      Folders
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {matches.matchedFolders.map((folder) => (
                        <Link
                          key={folder.id}
                          href={`/folders/${folder.slug}`}
                          className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 hover:border-primary/40"
                        >
                          <FolderOpen className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-on-surface">
                              <HighlightText text={folder.name} query={query} />
                            </p>
                            <p className="mt-0.5 text-xs text-on-surface-muted line-clamp-1">
                              {folder.description}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}

export default function GlobalSearchPage() {
  return (
    <Suspense
      fallback={
        <WorkspaceShell breadcrumbs={[{ label: 'Global Search' }]}>
          <div className="p-8 text-xs text-on-surface-muted">Loading search...</div>
        </WorkspaceShell>
      }
    >
      <GlobalSearchContent />
    </Suspense>
  );
}
