'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { createPageSchema } from '@/lib/validations';
import type { PageDocument } from '@/types/blocera';

interface NewPageModalProps {
  open: boolean;
  onClose: () => void;
  defaultNotebookId?: string;
  defaultFolderId?: string | null;
}

export function NewPageModal({
  open,
  onClose,
  defaultNotebookId,
  defaultFolderId = null,
}: NewPageModalProps) {
  const router = useRouter();
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const createPage = useWorkspaceStore((state) => state.createPage);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const initialNb = defaultNotebookId || notebooks[0]?.id || 'nb-university';
  const [title, setTitle] = useState('');
  const [notebookId, setNotebookId] = useState(initialNb);
  const [folderId, setFolderId] = useState<string>(defaultFolderId ?? '');
  const [pageType, setPageType] = useState<PageDocument['pageType']>('Notes');
  const [tagsRaw, setTagsRaw] = useState('');
  const [error, setError] = useState<string | null>(null);

  const scopedFolders = folders.filter((f) => f.notebookId === notebookId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createPageSchema.safeParse({
      title,
      notebookId,
      folderId: folderId || null,
      pageType,
      tags: tagsRaw,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid page details');
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const created = createPage({
      title: parsed.data.title,
      notebookId: parsed.data.notebookId,
      folderId: parsed.data.folderId,
      pageType: parsed.data.pageType,
      tags,
    });
    pushToast(`Created "${created.title}"`, 'success');
    setTitle('');
    setTagsRaw('');
    setError(null);
    onClose();
    router.push(`/editor/${created.id}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Page"
      description="Add a structured block document to any notebook or folder."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-page-title" className="block text-xs font-medium text-on-surface mb-1.5">
            Page Title
          </label>
          <input
            id="new-page-title"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Thermodynamics — Entropy & Carnot Cycle"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="new-page-notebook" className="block text-xs font-medium text-on-surface mb-1.5">
              Notebook
            </label>
            <select
              id="new-page-notebook"
              value={notebookId}
              onChange={(e) => {
                setNotebookId(e.target.value);
                setFolderId('');
              }}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="new-page-folder" className="block text-xs font-medium text-on-surface mb-1.5">
              Folder (optional)
            </label>
            <select
              id="new-page-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">General (Notebook Root)</option>
              {scopedFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="new-page-type" className="block text-xs font-medium text-on-surface mb-1.5">
              Document Type
            </label>
            <select
              id="new-page-type"
              value={pageType}
              onChange={(e) => setPageType(e.target.value as PageDocument['pageType'])}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="Notes">Notes</option>
              <option value="Lecture">Lecture</option>
              <option value="Practical">Practical</option>
              <option value="Reference">Reference</option>
              <option value="Strategy">Strategy</option>
            </select>
          </div>

          <div>
            <label htmlFor="new-page-tags" className="block text-xs font-medium text-on-surface mb-1.5">
              Tags (comma separated)
            </label>
            <input
              id="new-page-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="Physics, Exam"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95 transition-opacity whitespace-nowrap"
          >
            Create & Open Editor
          </button>
        </div>
      </form>
    </Modal>
  );
}
