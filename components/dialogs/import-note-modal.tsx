'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import type { JSONContent } from '@tiptap/core';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';

interface ImportNoteModalProps {
  open: boolean;
  onClose: () => void;
}

function markdownToTipTap(raw: string): JSONContent {
  const lines = raw.split(/\r?\n/);
  const content: JSONContent[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('### ')) {
      content.push({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: trimmed.slice(4) }] });
    } else if (trimmed.startsWith('## ')) {
      content.push({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: trimmed.slice(3) }] });
    } else if (trimmed.startsWith('# ')) {
      content.push({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: trimmed.slice(2) }] });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      content.push({
        type: 'bulletList',
        content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: trimmed.slice(2) }] }] }],
      });
    } else if (trimmed.startsWith('> ')) {
      content.push({
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: trimmed.slice(2) }] }],
      });
    } else {
      content.push({ type: 'paragraph', content: [{ type: 'text', text: trimmed }] });
    }
  }

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph', content: [{ type: 'text', text: raw }] }],
  };
}

export function ImportNoteModal({ open, onClose }: ImportNoteModalProps) {
  const router = useRouter();
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const createPage = useWorkspaceStore((state) => state.createPage);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [title, setTitle] = useState('');
  const [notebookId, setNotebookId] = useState(notebooks[0]?.id ?? 'nb-university');
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.(md|txt|markdown)$/i, ''));
    }
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rawText.trim()) {
      setError('Please provide a page title and Markdown or plain text content.');
      return;
    }

    const page = createPage({
      title: title.trim(),
      notebookId,
      folderId: null,
      pageType: 'Notes',
      tags: ['Imported'],
      content: markdownToTipTap(rawText),
      subtitle: 'Imported from Markdown / text source.',
    });
    pushToast(`Imported "${page.title}"`, 'success');
    setTitle('');
    setRawText('');
    setError(null);
    onClose();
    router.push(`/editor/${page.id}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Markdown or Text Note"
      description="Upload a .md / .txt file or paste notes below to convert into structured Blocera blocks."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background px-4 py-5 text-center hover:border-primary transition-colors">
          <Upload className="h-5 w-5 text-primary" />
          <span className="text-xs font-medium text-on-surface">
            Choose a .md or .txt file from your computer
          </span>
          <span className="text-[11px] text-on-surface-muted">
            Headings, bullets, and quotes are automatically converted to TipTap blocks.
          </span>
          <input
            type="file"
            accept=".md,.txt,.markdown"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="imp-title" className="block text-xs font-medium text-on-surface mb-1">
              Page Title
            </label>
            <input
              id="imp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Imported Study Note"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="imp-nb" className="block text-xs font-medium text-on-surface mb-1">
              Destination Notebook
            </label>
            <select
              id="imp-nb"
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
        </div>

        <div>
          <label htmlFor="imp-body" className="block text-xs font-medium text-on-surface mb-1">
            Markdown or Plain Text Content
          </label>
          <textarea
            id="imp-body"
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="# Key Takeaways&#10;- Item one&#10;- Item two"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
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
            Import & Open
          </button>
        </div>
      </form>
    </Modal>
  );
}
