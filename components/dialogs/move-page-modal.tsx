'use client';

import { useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';

interface MovePageModalProps {
  open: boolean;
  onClose: () => void;
  pageIds: string[];
  initialNotebookId?: string;
}

export function MovePageModal({
  open,
  onClose,
  pageIds,
  initialNotebookId,
}: MovePageModalProps) {
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const movePage = useWorkspaceStore((state) => state.movePage);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [notebookId, setNotebookId] = useState(initialNotebookId || notebooks[0]?.id || 'nb-university');
  const [folderId, setFolderId] = useState<string>('');

  const scopedFolders = folders.filter((f) => f.notebookId === notebookId);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    pageIds.forEach((id) => movePage(id, notebookId, folderId || null));
    pushToast(
      `Moved ${pageIds.length} ${pageIds.length === 1 ? 'page' : 'pages'}`,
      'success'
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Move ${pageIds.length} ${pageIds.length === 1 ? 'Page' : 'Pages'}`}
      description="Choose the destination notebook and optional folder."
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div>
          <label htmlFor="move-nb" className="block text-xs font-medium text-on-surface mb-1.5">
            Notebook
          </label>
          <select
            id="move-nb"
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
          <label htmlFor="move-folder" className="block text-xs font-medium text-on-surface mb-1.5">
            Folder
          </label>
          <select
            id="move-folder"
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

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-95"
          >
            Move Here
          </button>
        </div>
      </form>
    </Modal>
  );
}
