'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { createFolderSchema } from '@/lib/validations';

interface NewFolderModalProps {
  open: boolean;
  onClose: () => void;
  defaultNotebookId?: string;
}

export function NewFolderModal({
  open,
  onClose,
  defaultNotebookId,
}: NewFolderModalProps) {
  const router = useRouter();
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const createFolder = useWorkspaceStore((state) => state.createFolder);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [name, setName] = useState('');
  const [notebookId, setNotebookId] = useState(defaultNotebookId || notebooks[0]?.id || 'nb-university');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createFolderSchema.safeParse({ name, description, notebookId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid folder details');
      return;
    }

    const folder = createFolder(parsed.data);
    pushToast(`Folder "${folder.name}" created`, 'success');
    setName('');
    setDescription('');
    setError(null);
    onClose();
    router.push(`/folders/${folder.slug}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Folder"
      description="Organize pages into a dedicated subject or sprint folder."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="folder-name" className="block text-xs font-medium text-on-surface mb-1.5">
            Folder Name
          </label>
          <input
            id="folder-name"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Quantum Mechanics"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="folder-nb" className="block text-xs font-medium text-on-surface mb-1.5">
            Parent Notebook
          </label>
          <select
            id="folder-nb"
            value={notebookId}
            onChange={(e) => setNotebookId(e.target.value)}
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
          <label htmlFor="folder-desc" className="block text-xs font-medium text-on-surface mb-1.5">
            Description (optional)
          </label>
          <textarea
            id="folder-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary of what lives in this folder..."
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none resize-none"
          />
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
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95 transition-opacity"
          >
            Create Folder
          </button>
        </div>
      </form>
    </Modal>
  );
}
