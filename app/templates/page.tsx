'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Eye,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { createTemplateSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';
import type { TemplateItem } from '@/types/blocera';

const CATEGORIES = [
  'All Templates',
  'Productivity',
  'Education',
  'Development',
  'Content Creation',
  'Business',
  'Personal',
] as const;

export default function TemplatesGalleryPage() {
  const router = useRouter();
  const templates = useWorkspaceStore((state) => state.templates);
  const customTemplates = useWorkspaceStore((state) => state.customTemplates);
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const toggleTemplateFavorite = useWorkspaceStore((state) => state.toggleTemplateFavorite);
  const createCustomTemplate = useWorkspaceStore((state) => state.createCustomTemplate);
  const deleteCustomTemplate = useWorkspaceStore((state) => state.deleteCustomTemplate);
  const applyTemplate = useWorkspaceStore((state) => state.useTemplate);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All Templates');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'alpha' | 'recent'>('popular');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [myTemplatesOnly, setMyTemplatesOnly] = useState(false);

  const [previewTarget, setPreviewTarget] = useState<TemplateItem | null>(null);
  const [useTargetId, setUseTargetId] = useState<string | null>(null);
  const [useTitle, setUseTitle] = useState('');
  const [useNotebookId, setUseNotebookId] = useState(notebooks[0]?.id ?? 'nb-university');
  const [useFolderId, setUseFolderId] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplCategory, setNewTplCategory] = useState<TemplateItem['category']>('Productivity');
  const [newTplDesc, setNewTplDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const featured = templates.find((t) => t.id === 'tpl-project-planner') ?? templates[0];

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates
      .filter((t) => {
        if (category !== 'All Templates' && t.category !== category) return false;
        if (favoritesOnly && !t.favorite) return false;
        if (
          q &&
          !t.name.toLowerCase().includes(q) &&
          !t.description.toLowerCase().includes(q) &&
          !t.category.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'alpha') return a.name.localeCompare(b.name);
        if (sortBy === 'recent') return a.recentAddedOrder - b.recentAddedOrder;
        return b.popularScore - a.popularScore;
      });
  }, [templates, category, favoritesOnly, search, sortBy]);

  const openUseModal = (id: string, defaultTitle: string) => {
    setUseTargetId(id);
    setUseTitle(defaultTitle);
    setUseNotebookId(notebooks[0]?.id ?? 'nb-university');
    setUseFolderId('');
  };

  const handleConfirmUseTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!useTargetId) return;
    const created = applyTemplate(useTargetId, useTitle, useNotebookId, useFolderId || null);
    if (created) {
      pushToast(`Created "${created.title}" from template`, 'success');
      setUseTargetId(null);
      router.push(`/editor/${created.id}`);
    }
  };

  const handleCreateCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createTemplateSchema.safeParse({
      name: newTplName,
      category: newTplCategory,
      description: newTplDesc,
    });
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? 'Invalid template fields');
      return;
    }
    createCustomTemplate(parsed.data);
    pushToast(`Saved "${parsed.data.name}" to My Templates`, 'success');
    setNewTplName('');
    setNewTplDesc('');
    setCreateError(null);
    setCreateOpen(false);
    setMyTemplatesOnly(true);
  };

  const scopedFolders = folders.filter((f) => f.notebookId === useNotebookId);

  return (
    <WorkspaceShell breadcrumbs={[{ label: 'Templates Gallery' }]}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">Templates Gallery</h1>
            <p className="mt-1 text-sm text-on-surface-muted">
              Start faster with structured layouts for study notes, specs, content calendars, and reviews.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMyTemplatesOnly((prev) => !prev)}
              className={cn(
                'rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                myTemplatesOnly
                  ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                  : 'border-border bg-surface text-on-surface hover:bg-surface-subtle'
              )}
            >
              My Templates ({customTemplates.length})
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:opacity-95 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Template
            </button>
          </div>
        </div>

        {/* Featured Banner */}
        {!myTemplatesOnly && featured && (
          <section className="rounded-xl border border-primary/30 bg-primary-container/50 p-5 sm:p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  Featured Template · {featured.category}
                </span>
                <h2 className="text-xl font-bold text-on-surface">{featured.name}</h2>
                <p className="text-xs sm:text-sm text-on-surface-muted">{featured.description}</p>
                <p className="text-[11px] font-medium text-on-surface-muted">
                  Includes: {featured.blockTypesSummary}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewTarget(featured)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => openUseModal(featured.id, featured.name)}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95"
                >
                  Use Template
                </button>
              </div>
            </div>
          </section>
        )}

        {/* My Templates View */}
        {myTemplatesOnly ? (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-on-surface">
                My Custom Templates ({customTemplates.length})
              </h2>
              <button
                type="button"
                onClick={() => setMyTemplatesOnly(false)}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Back to Public Gallery
              </button>
            </div>

            {customTemplates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface p-12 text-center">
                <LayoutTemplate className="mx-auto h-8 w-8 text-on-surface-muted" />
                <p className="mt-3 text-sm font-semibold text-on-surface">No custom templates yet</p>
                <p className="mt-1 text-xs text-on-surface-muted">
                  Create a reusable custom template or save any existing page from the editor.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
                >
                  Create Template
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {customTemplates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-on-surface-muted">
                        <span className="font-semibold text-primary">{tpl.category}</span>
                        <span className="tabular-nums">{tpl.uses} uses</span>
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-on-surface">{tpl.name}</h3>
                      <p className="mt-1 text-xs text-on-surface-muted">{tpl.description}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                      <span className="text-[11px] text-on-surface-muted">Updated {tpl.updatedLabel}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteCustomTemplate(tpl.id);
                            pushToast(`Deleted template "${tpl.name}"`);
                          }}
                          aria-label={`Delete ${tpl.name}`}
                          className="rounded p-1.5 text-on-surface-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openUseModal(tpl.id, tpl.name)}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                        >
                          Use
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Search + Category Tabs + Sort */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-muted" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search 15 templates (Study Notes, Developer Docs, OKR...)"
                    className="w-full rounded-lg border border-border bg-surface pl-8 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFavoritesOnly((prev) => !prev)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                    favoritesOnly
                      ? 'border-warning/60 bg-warning/10 text-on-surface'
                      : 'border-border bg-surface text-on-surface-muted hover:text-on-surface'
                  )}
                >
                  <Star className={cn('h-3.5 w-3.5', favoritesOnly && 'fill-warning text-warning')} />
                  Favorites
                </button>
                <select
                  aria-label="Sort templates"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-on-surface"
                >
                  <option value="popular">Most Popular</option>
                  <option value="recent">Recently Added</option>
                  <option value="alpha">Alphabetical</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                      category === cat
                        ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                        : 'border-border bg-surface text-on-surface-muted hover:text-on-surface'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* 3-Col Gallery */}
            {filteredTemplates.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-12 text-center">
                <p className="text-sm font-semibold text-on-surface">No templates match your filter</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All Templates');
                    setSearch('');
                    setFavoritesOnly(false);
                  }}
                  className="mt-3 rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTemplates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 hover:border-primary/40 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-primary">
                          {tpl.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleTemplateFavorite(tpl.id)}
                          aria-label={tpl.favorite ? 'Unstar template' : 'Star template'}
                          className="rounded p-1 text-on-surface-muted hover:text-warning"
                        >
                          <Star
                            className={cn(
                              'h-3.5 w-3.5',
                              tpl.favorite && 'fill-warning text-warning'
                            )}
                          />
                        </button>
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-on-surface">{tpl.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-on-surface-muted line-clamp-2">
                        {tpl.description}
                      </p>
                      <p className="mt-2.5 text-[11px] text-on-surface-muted">
                        {tpl.blockTypesSummary}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                      <span className="text-[11px] text-on-surface-muted">{tpl.author}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget(tpl)}
                          className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-subtle"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => openUseModal(tpl.id, tpl.name)}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:opacity-95"
                        >
                          Use
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Preview Modal */}
      <Modal
        open={!!previewTarget}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget?.name ?? 'Template Preview'}
        description={previewTarget ? `${previewTarget.category} · ${previewTarget.author}` : undefined}
      >
        {previewTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-background p-4 space-y-2">
              <p className="text-sm font-semibold text-on-surface">{previewTarget.previewHeading}</p>
              <p className="text-xs text-on-surface-muted">{previewTarget.description}</p>
              <p className="text-[11px] font-medium text-primary">
                Blocks included: {previewTarget.blockTypesSummary}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewTarget;
                  setPreviewTarget(null);
                  openUseModal(target.id, target.name);
                }}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
              >
                Use This Template
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Use Template Destination Modal */}
      <Modal
        open={!!useTargetId}
        onClose={() => setUseTargetId(null)}
        title="Create Page from Template"
        description="Choose a title and destination notebook for your new page."
      >
        <form onSubmit={handleConfirmUseTemplate} className="space-y-4">
          <div>
            <label htmlFor="use-tpl-title" className="block text-xs font-medium text-on-surface mb-1">
              New Page Title
            </label>
            <input
              id="use-tpl-title"
              type="text"
              value={useTitle}
              onChange={(e) => setUseTitle(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="use-tpl-nb" className="block text-xs font-medium text-on-surface mb-1">
                Notebook
              </label>
              <select
                id="use-tpl-nb"
                value={useNotebookId}
                onChange={(e) => {
                  setUseNotebookId(e.target.value);
                  setUseFolderId('');
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
              >
                {notebooks.map((nb) => (
                  <option key={nb.id} value={nb.id}>
                    {nb.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="use-tpl-folder" className="block text-xs font-medium text-on-surface mb-1">
                Folder (optional)
              </label>
              <select
                id="use-tpl-folder"
                value={useFolderId}
                onChange={(e) => setUseFolderId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
              >
                <option value="">General</option>
                {scopedFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUseTargetId(null)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Create & Open Editor
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Custom Template Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Template"
        description="Save a reusable structure into My Templates."
      >
        <form onSubmit={handleCreateCustomTemplate} className="space-y-4">
          <div>
            <label htmlFor="ctpl-name" className="block text-xs font-medium text-on-surface mb-1">
              Template Name
            </label>
            <input
              id="ctpl-name"
              type="text"
              value={newTplName}
              onChange={(e) => setNewTplName(e.target.value)}
              placeholder="e.g. Architecture Decision Brief"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface"
            />
          </div>
          <div>
            <label htmlFor="ctpl-cat" className="block text-xs font-medium text-on-surface mb-1">
              Category
            </label>
            <select
              id="ctpl-cat"
              value={newTplCategory}
              onChange={(e) => setNewTplCategory(e.target.value as TemplateItem['category'])}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface"
            >
              {CATEGORIES.filter((c) => c !== 'All Templates').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ctpl-desc" className="block text-xs font-medium text-on-surface mb-1">
              Description
            </label>
            <textarea
              id="ctpl-desc"
              rows={3}
              value={newTplDesc}
              onChange={(e) => setNewTplDesc(e.target.value)}
              placeholder="Describe when to use this template..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface resize-none"
            />
          </div>
          {createError && <p className="text-xs text-danger">{createError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Save Template
            </button>
          </div>
        </form>
      </Modal>
    </WorkspaceShell>
  );
}
