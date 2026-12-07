'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { createNotebookSchema } from '@/lib/validations';
import type { Notebook } from '@/types/blocera';

interface NewNotebookModalProps {
  open: boolean;
  onClose: () => void;
}

export function NewNotebookModal({ open, onClose }: NewNotebookModalProps) {
  const router = useRouter();
  const createNotebook = useWorkspaceStore((state) => state.createNotebook);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<Notebook['icon']>('book-open');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createNotebookSchema.safeParse({ name, description, icon });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid notebook details');
      return;
    }

    const nb = createNotebook(parsed.data);
    pushToast(`Notebook "${nb.name}" created`, 'success');
    setName('');
    setDescription('');
    setError(null);
    onClose();
    router.push(`/notebooks/${nb.slug}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Notebook"
      description="Group related folders and documents under a top-level notebook."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="nb-name" className="block text-xs font-medium text-on-surface mb-1.5">
            Notebook Name
          </label>
          <input
            id="nb-name"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Design Engineering"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="nb-icon" className="block text-xs font-medium text-on-surface mb-1.5">
            Notebook Category Icon
          </label>
          <select
            id="nb-icon"
            value={icon}
            onChange={(e) => setIcon(e.target.value as Notebook['icon'])}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="graduation-cap">Academic / University</option>
            <option value="code-2">Engineering / Development</option>
            <option value="video">Content / Studio</option>
            <option value="book-open">Reading / Personal</option>
            <option value="briefcase">Business / Operations</option>
          </select>
        </div>

        <div>
          <label htmlFor="nb-desc" className="block text-xs font-medium text-on-surface mb-1.5">
            Description (optional)
          </label>
          <textarea
            id="nb-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What topics or projects belong in this notebook?"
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
            Create Notebook
          </button>
        </div>
      </form>
    </Modal>
  );
}
