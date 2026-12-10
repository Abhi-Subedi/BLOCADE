'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import Highlight from '@tiptap/extension-highlight';
import TiptapLink from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import TiptapImage from '@tiptap/extension-image';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Download,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Image as ImageIcon,
  Info,
  Italic,
  Keyboard,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  PanelRight,
  Plus,
  Quote,
  Redo2,
  RefreshCw,
  Save,
  Sigma,
  Sparkles,
  Star,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { CalloutExtension } from '@/components/editor/extensions/callout-extension';
import { EquationExtension } from '@/components/editor/extensions/equation-extension';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { AvatarBadge } from '@/components/ui/avatar-badge';
import { Modal } from '@/components/ui/modal';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { commentSchema } from '@/lib/validations';
import { sanitizeSafeUrl } from '@/lib/url-safety';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

interface SlashItem {
  id: string;
  label: string;
  description: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SLASH_ITEMS: SlashItem[] = [
  { id: 'paragraph', label: 'Paragraph', description: 'Plain body text block', keywords: 'text p body', icon: FileText },
  { id: 'h1', label: 'Heading 1', description: 'Large section title', keywords: 'h1 title heading', icon: Heading1 },
  { id: 'h2', label: 'Heading 2', description: 'Medium subsection heading', keywords: 'h2 heading', icon: Heading2 },
  { id: 'h3', label: 'Heading 3', description: 'Small subheading', keywords: 'h3 heading', icon: Heading3 },
  { id: 'bulletList', label: 'Bulleted List', description: 'Unordered list items', keywords: 'ul bullet list', icon: List },
  { id: 'orderedList', label: 'Numbered List', description: 'Sequential numbered list', keywords: 'ol number list', icon: ListOrdered },
  { id: 'taskList', label: 'Checklist', description: 'Interactive to-do checkboxes', keywords: 'todo check task', icon: CheckSquare },
  { id: 'blockquote', label: 'Quote', description: 'Highlighted quotation block', keywords: 'quote cite', icon: Quote },
  { id: 'callout', label: 'Callout', description: 'Info, warning, or success box', keywords: 'callout note alert', icon: Info },
  { id: 'equation', label: 'Equation', description: 'Mathematical formula block', keywords: 'math equation formula', icon: Sigma },
  { id: 'codeBlock', label: 'Code Block', description: 'Monospace syntax snippet', keywords: 'code snippet', icon: Code2 },
  { id: 'table', label: 'Table', description: '3×3 structured data table', keywords: 'table grid', icon: TableIcon },
  { id: 'image', label: 'Image Diagram', description: 'Embed diagram or image URL', keywords: 'image photo diagram', icon: ImageIcon },
  { id: 'divider', label: 'Divider', description: 'Horizontal visual separator', keywords: 'hr divider line', icon: Minus },
];

function extractHeadings(doc: JSONContent): { level: number; text: string; index: number }[] {
  const headings: { level: number; text: string; index: number }[] = [];
  let idx = 0;
  (doc.content ?? []).forEach((node) => {
    if (node.type === 'heading') {
      const text = (node.content ?? []).map((c) => c.text ?? '').join('').trim();
      if (text) {
        headings.push({
          level: Number(node.attrs?.level ?? 1),
          text,
          index: idx++,
        });
      }
    }
  });
  return headings;
}

function countWordsAndBlocks(doc: JSONContent): { words: number; chars: number; blocks: number } {
  const chunks: string[] = [];
  const walk = (n: JSONContent) => {
    if (n.text) chunks.push(n.text);
    if (n.content) n.content.forEach(walk);
  };
  walk(doc);
  const fullText = chunks.join(' ').trim();
  const words = fullText ? fullText.split(/\s+/).length : 0;
  return {
    words,
    chars: fullText.length,
    blocks: doc.content?.length ?? 0,
  };
}

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const DRAFT_MAX_BYTES = 200 * 1024;

interface StoredDraft {
  savedAt?: number;
  title?: string;
  subtitle?: string;
  content?: JSONContent;
}

function readDraft(key: string): StoredDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    if (raw.length > DRAFT_MAX_BYTES) {
      window.localStorage.removeItem(key);
      return null;
    }
    const parsed = JSON.parse(raw) as StoredDraft;
    if (typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore.
    }
    return null;
  }
}

function writeDraft(
  key: string,
  draft: Required<Pick<StoredDraft, 'title' | 'subtitle' | 'content'>>
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify({ ...draft, savedAt: Date.now() });
    if (payload.length > DRAFT_MAX_BYTES) {
      // A draft this large risks the localStorage quota; skip rather than persist unbounded content.
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, payload);
  } catch {
    // Ignore quota warnings.
  }
}

function removeDraft(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

function docToMarkdown(title: string, doc: JSONContent): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const node of doc.content ?? []) {
    const text = (node.content ?? []).map((c) => c.text ?? '').join('');
    switch (node.type) {
      case 'heading': {
        const lvl = Number(node.attrs?.level ?? 1);
        lines.push(`${'#'.repeat(lvl)} ${text}`, '');
        break;
      }
      case 'paragraph':
        if (text) lines.push(text, '');
        break;
      case 'bulletList':
        for (const item of node.content ?? []) {
          const itemText = (item.content ?? [])
            .flatMap((p) => p.content ?? [])
            .map((c) => c.text ?? '')
            .join('');
          lines.push(`- ${itemText}`);
        }
        lines.push('');
        break;
      case 'orderedList':
        (node.content ?? []).forEach((item, i) => {
          const itemText = (item.content ?? [])
            .flatMap((p) => p.content ?? [])
            .map((c) => c.text ?? '')
            .join('');
          lines.push(`${i + 1}. ${itemText}`);
        });
        lines.push('');
        break;
      case 'taskList':
        for (const item of node.content ?? []) {
          const checked = item.attrs?.checked ? 'x' : ' ';
          const itemText = (item.content ?? [])
            .flatMap((p) => p.content ?? [])
            .map((c) => c.text ?? '')
            .join('');
          lines.push(`- [${checked}] ${itemText}`);
        }
        lines.push('');
        break;
      case 'blockquote': {
        const qText = (node.content ?? [])
          .flatMap((p) => p.content ?? [])
          .map((c) => c.text ?? '')
          .join('');
        lines.push(`> ${qText}`, '');
        break;
      }
      case 'codeBlock':
        lines.push('```', text, '```', '');
        break;
      case 'equation':
        lines.push(`$$ ${String(node.attrs?.latex ?? '')} $$`, '');
        break;
      case 'callout': {
        const body = (node.content ?? [])
          .flatMap((p) => p.content ?? [])
          .map((c) => c.text ?? '')
          .join('');
        lines.push(`> **${String(node.attrs?.title ?? 'Note')}:** ${body}`, '');
        break;
      }
      case 'horizontalRule':
        lines.push('---', '');
        break;
      default:
        break;
    }
  }
  return lines.join('\n');
}

export function BloceraEditor({ page }: { page: PageDocument }) {
  const notebooks = useWorkspaceStore((state) => state.notebooks);
  const folders = useWorkspaceStore((state) => state.folders);
  const editorPrefs = useWorkspaceStore((state) => state.editorPrefs);
  const userId = useWorkspaceStore((state) => state.user.id);
  const updatePage = useWorkspaceStore((state) => state.updatePage);
  const toggleFavoritePage = useWorkspaceStore((state) => state.toggleFavoritePage);
  const addCommentToPage = useWorkspaceStore((state) => state.addCommentToPage);
  const createCustomTemplate = useWorkspaceStore((state) => state.createCustomTemplate);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const notebook = notebooks.find((n) => n.id === page.notebookId);
  const folder = page.folderId ? folders.find((f) => f.id === page.folderId) : null;

  const [title, setTitle] = useState(page.title);
  const [subtitle, setSubtitle] = useState(page.subtitle);
  const [newTag, setNewTag] = useState('');
  const [docSnapshot, setDocSnapshot] = useState<JSONContent>(page.content);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [hasUnsavedDraftBanner, setHasUnsavedDraftBanner] = useState(false);

  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<'outline' | 'comments' | 'details'>('outline');
  const [commentBody, setCommentBody] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashIndex, setSlashIndex] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('/images/electromagnetism-diagram.jpg');
  const [imageUrlError, setImageUrlError] = useState<string | null>(null);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('https://');
  const [linkUrlError, setLinkUrlError] = useState<string | null>(null);
  const [confirmDeleteBlockOpen, setConfirmDeleteBlockOpen] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const draftKey = `blocera-draft-${userId || 'guest'}-${page.id}`;

  const persistUpdate = useCallback(
    (nextTitle: string, nextSubtitle: string, nextContent: JSONContent) => {
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);

      // Save immediate local backup draft to prevent data loss on sudden close
      writeDraft(draftKey, { title: nextTitle, subtitle: nextSubtitle, content: nextContent });

      saveTimerRef.current = window.setTimeout(() => {
        try {
          updatePage(page.id, {
            title: nextTitle.trim() || 'Untitled Page',
            subtitle: nextSubtitle,
            content: nextContent,
          });
          removeDraft(draftKey);
          setSaveState('saved');
        } catch {
          setSaveState('error');
        }
      }, 450);
    },
    [draftKey, page.id, updatePage]
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Highlight,
      Underline,
      TiptapLink.configure({
        openOnClick: false,
        autolink: true,
        protocols: ['http', 'https', 'mailto'],
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
        },
      }),
      TiptapImage.configure({
        HTMLAttributes: {
          referrerPolicy: 'no-referrer',
        },
      }),
      Placeholder.configure({
        placeholder: 'Write notes, or type "/" to insert a block...',
      }),
      CalloutExtension,
      EquationExtension,
    ],
    content: page.content,
    editorProps: {
      attributes: {
        spellcheck: editorPrefs.spellcheck ? 'true' : 'false',
        class: 'focus:outline-none',
      },
      handleKeyDown: (_view, event) => {
        if (event.key === '/' && editorPrefs.enableSlashCommands) {
          setSlashQuery('');
          setSlashIndex(0);
          setSlashOpen(true);
        } else if (event.key === 'Escape' && slashOpen) {
          setSlashOpen(false);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: instance }) => {
      const json = instance.getJSON();
      setDocSnapshot(json);
      persistUpdate(title, subtitle, json);
    },
    onSelectionUpdate: ({ editor: instance }) => {
      const { from, to } = instance.state.selection;
      setHasSelection(to > from);
    },
  });

  // Check if an unpersisted (non-expired) draft exists in localStorage
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      if (readDraft(draftKey)) {
        setHasUnsavedDraftBanner(true);
      }
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [draftKey]);

  const restoreDraft = () => {
    try {
      const parsed = readDraft(draftKey);
      if (!parsed || !editor) return;
      if (parsed.title) setTitle(parsed.title);
      if (parsed.subtitle) setSubtitle(parsed.subtitle);
      if (parsed.content) {
        editor.commands.setContent(parsed.content);
        setDocSnapshot(parsed.content);
      }
      setHasUnsavedDraftBanner(false);
      pushToast('Recovered unsaved local draft', 'success');
    } catch {
      setHasUnsavedDraftBanner(false);
    }
  };

  const insertBlock = (blockId: string) => {
    if (!editor) return;
    // Remove trailing slash character if opened via '/'
    const { from } = editor.state.selection;
    const textBefore = editor.state.doc.textBetween(Math.max(0, from - 1), from);
    if (textBefore === '/') {
      editor.chain().focus().deleteRange({ from: from - 1, to: from }).run();
    } else {
      editor.chain().focus().run();
    }

    switch (blockId) {
      case 'paragraph':
        editor.chain().focus().setParagraph().run();
        break;
      case 'h1':
        editor.chain().focus().toggleHeading({ level: 1 }).run();
        break;
      case 'h2':
        editor.chain().focus().toggleHeading({ level: 2 }).run();
        break;
      case 'h3':
        editor.chain().focus().toggleHeading({ level: 3 }).run();
        break;
      case 'bulletList':
        editor.chain().focus().toggleBulletList().run();
        break;
      case 'orderedList':
        editor.chain().focus().toggleOrderedList().run();
        break;
      case 'taskList':
        editor.chain().focus().toggleTaskList().run();
        break;
      case 'blockquote':
        editor.chain().focus().toggleBlockquote().run();
        break;
      case 'codeBlock':
        editor.chain().focus().toggleCodeBlock().run();
        break;
      case 'divider':
        editor.chain().focus().setHorizontalRule().run();
        break;
      case 'table':
        editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
        break;
      case 'callout':
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'callout',
            attrs: { tone: 'info', title: 'Key Note' },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Write your callout summary here.' }] }],
          })
          .run();
        break;
      case 'equation':
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'equation',
            attrs: { latex: '∇ · E = ρ / ε₀', caption: 'Gauss’s Law in differential form' },
          })
          .run();
        break;
      case 'image':
        setImageModalOpen(true);
        break;
      default:
        break;
    }
    setSlashOpen(false);
  };

  // Block-level movement & actions for top-level ProseMirror blocks
  const moveActiveBlock = (direction: 'up' | 'down') => {
    if (!editor) return;
    const { state } = editor;
    const { $from } = state.selection;
    const depth = $from.depth >= 1 ? 1 : 0;
    if (depth === 0) return;

    const index = $from.index(0);
    const parent = state.doc;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index >= parent.childCount - 1) return;

    const json = editor.getJSON();
    const blocks = [...(json.content ?? [])];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const [moved] = blocks.splice(index, 1);
    blocks.splice(targetIdx, 0, moved);
    const nextJson = { ...json, content: blocks };
    editor.commands.setContent(nextJson);
    setDocSnapshot(nextJson);
    persistUpdate(title, subtitle, nextJson);
  };

  const duplicateActiveBlock = () => {
    if (!editor) return;
    const { $from } = editor.state.selection;
    if ($from.depth < 1) return;
    const index = $from.index(0);
    const json = editor.getJSON();
    const blocks = [...(json.content ?? [])];
    const target = blocks[index];
    if (!target) return;
    blocks.splice(index + 1, 0, JSON.parse(JSON.stringify(target)));
    const nextJson = { ...json, content: blocks };
    editor.commands.setContent(nextJson);
    setDocSnapshot(nextJson);
    persistUpdate(title, subtitle, nextJson);
    pushToast('Block duplicated');
  };

  const performDeleteActiveBlock = () => {
    if (!editor) return;
    const { $from } = editor.state.selection;
    if ($from.depth < 1) return;
    const index = $from.index(0);
    const json = editor.getJSON();
    const blocks = [...(json.content ?? [])];
    if (blocks.length <= 1) {
      editor.commands.clearContent(true);
      return;
    }
    blocks.splice(index, 1);
    const nextJson = { ...json, content: blocks };
    editor.commands.setContent(nextJson);
    setDocSnapshot(nextJson);
    persistUpdate(title, subtitle, nextJson);
  };

  const deleteActiveBlock = () => {
    if (editorPrefs.confirmBlockDelete) {
      setConfirmDeleteBlockOpen(true);
      return;
    }
    performDeleteActiveBlock();
  };

  const filteredSlashItems = useMemo(() => {
    const q = slashQuery.trim().toLowerCase();
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [slashQuery]);

  const headings = useMemo(() => extractHeadings(docSnapshot), [docSnapshot]);
  const stats = useMemo(() => countWordsAndBlocks(docSnapshot), [docSnapshot]);

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim();
    if (!clean || page.tags.includes(clean)) {
      setNewTag('');
      return;
    }
    updatePage(page.id, { tags: [...page.tags, clean] });
    setNewTag('');
  };

  const handleRemoveTag = (tag: string) => {
    updatePage(page.id, { tags: page.tags.filter((t) => t !== tag) });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = commentSchema.safeParse({ body: commentBody });
    if (!parsed.success) {
      setCommentError(parsed.error.issues[0]?.message ?? 'Enter a comment');
      return;
    }
    addCommentToPage(page.id, parsed.data.body);
    setCommentBody('');
    setCommentError(null);
    pushToast('Comment added to document', 'success');
  };

  const handleExportMarkdown = () => {
    const md = docToMarkdown(title, docSnapshot);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'document'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported Markdown file', 'success');
  };

  const handleSaveAsTemplate = () => {
    createCustomTemplate({
      name: `${title} Template`,
      category: 'Productivity',
      description: subtitle || `Reusable template created from "${title}".`,
      content: docSnapshot,
    });
    pushToast('Saved page to My Templates', 'success');
  };

  const fontSizeClass =
    editorPrefs.fontSize === 'small'
      ? 'text-[14px]'
      : editorPrefs.fontSize === 'large'
        ? 'text-[17px]'
        : 'text-[15px]';

  const fontFamilyClass =
    editorPrefs.textStyle === 'mono'
      ? 'font-mono'
      : editorPrefs.textStyle === 'serif'
        ? 'font-serif'
        : 'font-sans';

  const rightPanel = rightPanelOpen ? (
    <div className="flex h-full flex-col p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-2.5">
        <div className="flex items-center gap-1">
          {(['outline', 'comments', 'details'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPanelTab(key)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                panelTab === key
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-muted hover:text-on-surface'
              )}
            >
              {key}
              {key === 'comments' && page.comments.length > 0 ? ` (${page.comments.length})` : ''}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRightPanelOpen(false)}
          aria-label="Close contextual panel"
          className="rounded p-1 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {panelTab === 'outline' && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
            Document Outline
          </p>
          {headings.length === 0 ? (
            <p className="text-xs text-on-surface-muted">
              Add Heading 1–3 blocks to populate an interactive outline.
            </p>
          ) : (
            <ul className="space-y-1">
              {headings.map((h) => (
                <li key={`${h.index}-${h.text}`}>
                  <button
                    type="button"
                    onClick={() => editor?.chain().focus().run()}
                    className={cn(
                      'w-full rounded-md px-2 py-1 text-left text-xs text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors truncate',
                      h.level === 1 && 'font-semibold text-on-surface',
                      h.level === 2 && 'pl-4',
                      h.level === 3 && 'pl-7 text-[11px]'
                    )}
                  >
                    {h.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {panelTab === 'comments' && (
        <div className="flex flex-1 flex-col justify-between gap-4">
          <div className="space-y-3 overflow-y-auto">
            {page.comments.length === 0 ? (
              <div className="rounded-lg border border-border bg-background p-4 text-center">
                <MessageSquare className="mx-auto h-5 w-5 text-on-surface-muted" />
                <p className="mt-2 text-xs font-medium text-on-surface">No comments yet</p>
                <p className="mt-0.5 text-[11px] text-on-surface-muted">
                  Leave review feedback or study reminders below.
                </p>
              </div>
            ) : (
              page.comments.map((c) => (
                <div key={c.id} className="rounded-lg border border-border bg-background p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                      <AvatarBadge name={c.author} size="xs" />
                      {c.author}
                    </span>
                    <span className="text-[11px] text-on-surface-muted">{c.createdAt}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-on-surface-muted">{c.body}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddComment} className="space-y-2 border-t border-border pt-3">
            <textarea
              rows={2}
              value={commentBody}
              onChange={(e) => {
                setCommentBody(e.target.value);
                if (commentError) setCommentError(null);
              }}
              placeholder="Write a comment on this page..."
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none resize-none"
            />
            {commentError && <p className="text-[11px] text-danger">{commentError}</p>}
            <button
              type="submit"
              className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:opacity-95"
            >
              Post Comment
            </button>
          </form>
        </div>
      )}

      {panelTab === 'details' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-border bg-background p-2.5 text-center">
              <p className="text-[11px] text-on-surface-muted">Words</p>
              <p className="mt-0.5 text-sm font-bold text-on-surface tabular-nums">{stats.words}</p>
            </div>
            <div className="rounded-lg border border-border bg-background p-2.5 text-center">
              <p className="text-[11px] text-on-surface-muted">Blocks</p>
              <p className="mt-0.5 text-sm font-bold text-on-surface tabular-nums">{stats.blocks}</p>
            </div>
            <div className="rounded-lg border border-border bg-background p-2.5 text-center">
              <p className="text-[11px] text-on-surface-muted">Chars</p>
              <p className="mt-0.5 text-sm font-bold text-on-surface tabular-nums">{stats.chars}</p>
            </div>
          </div>

          <dl className="space-y-2 border-t border-border pt-3">
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">Notebook</dt>
              <dd className="font-medium text-on-surface">{page.notebookName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">Folder</dt>
              <dd className="font-medium text-on-surface">{page.folderName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">Created</dt>
              <dd className="font-medium text-on-surface">{page.createdAt}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-muted">Author</dt>
              <dd className="font-medium text-on-surface">{page.author}</dd>
            </div>
          </dl>

          <div className="space-y-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 py-2 font-medium text-on-surface hover:bg-surface-subtle"
            >
              <Download className="h-3.5 w-3.5" />
              Export Markdown (.md)
            </button>
            <button
              type="button"
              onClick={handleSaveAsTemplate}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 py-2 font-medium text-on-surface hover:bg-surface-subtle"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Save as Template
            </button>
          </div>
        </div>
      )}
    </div>
  ) : null;

  return (
    <WorkspaceShell
      breadcrumbs={[
        ...(notebook ? [{ label: notebook.name, href: `/notebooks/${notebook.slug}` }] : []),
        ...(folder ? [{ label: folder.name, href: `/folders/${folder.slug}` }] : []),
        { label: title || 'Untitled Page' },
      ]}
      rightPanel={rightPanel}
      defaultNotebookId={page.notebookId}
      defaultFolderId={page.folderId}
      headerActions={
        <div className="flex items-center gap-1.5">
          {/* Honest Autosave Indicator */}
          <div
            aria-live="polite"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-on-surface-muted whitespace-nowrap"
          >
            {saveState === 'saving' ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin text-primary" />
                <span>Saving locally...</span>
              </>
            ) : saveState === 'error' ? (
              <button
                type="button"
                onClick={() => persistUpdate(title, subtitle, docSnapshot)}
                className="inline-flex items-center gap-1 text-danger font-semibold"
              >
                <AlertCircle className="h-3 w-3" />
                <span>Save failed — Retry</span>
              </button>
            ) : (
              <>
                <Check className="h-3 w-3 text-success" />
                <span>Saved locally</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              toggleFavoritePage(page.id);
              pushToast(page.favorite ? 'Removed from favorites' : 'Added to favorites');
            }}
            aria-label="Toggle favorite"
            className="rounded-lg p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-warning"
          >
            <Star className={cn('h-4 w-4', page.favorite && 'fill-warning text-warning')} />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            className="rounded-lg p-1.5 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <Keyboard className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setRightPanelOpen((prev) => !prev)}
            aria-label="Toggle right inspector"
            className={cn(
              'hidden xl:inline-flex rounded-lg p-1.5 transition-colors',
              rightPanelOpen
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-muted hover:bg-surface-subtle'
            )}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div
        className={cn(
          'mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-5',
          editorPrefs.pageWidth === 'wide' ? 'max-w-5xl' : 'max-w-3xl'
        )}
      >
        {/* Unsaved Draft Recovery Banner */}
        {hasUnsavedDraftBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs">
            <span className="font-medium text-on-surface">
              An unsaved browser recovery draft was detected for this document.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={restoreDraft}
                className="rounded-md bg-primary px-2.5 py-1 font-semibold text-on-primary"
              >
                Recover Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  removeDraft(draftKey);
                  setHasUnsavedDraftBanner(false);
                }}
                className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-on-surface-muted"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Editor Canvas Surface */}
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-8 shadow-xs">
          {/* Document Title & Subtitle */}
          <div className="space-y-2 border-b border-border-subtle pb-5">
            <input
              type="text"
              value={title}
              aria-label="Document title"
              onChange={(e) => {
                const next = e.target.value;
                setTitle(next);
                persistUpdate(next, subtitle, docSnapshot);
              }}
              placeholder="Untitled Page"
              className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight text-on-surface placeholder:text-on-surface-muted focus:outline-none"
            />
            <input
              type="text"
              value={subtitle}
              aria-label="Document subtitle"
              onChange={(e) => {
                const next = e.target.value;
                setSubtitle(next);
                persistUpdate(title, next, docSnapshot);
              }}
              placeholder="Add a brief summary or context..."
              className="w-full bg-transparent text-sm text-on-surface-muted placeholder:text-on-surface-muted/70 focus:outline-none"
            />

            {/* Metadata + Tags */}
            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
              <span className="text-on-surface-muted">
                {notebook ? (
                  <Link href={`/notebooks/${notebook.slug}`} className="hover:text-primary hover:underline">
                    {notebook.name}
                  </Link>
                ) : (
                  page.notebookName
                )}
                {folder && (
                  <>
                    {' · '}
                    <Link href={`/folders/${folder.slug}`} className="hover:text-primary hover:underline">
                      {folder.name}
                    </Link>
                  </>
                )}
              </span>

              <span className="text-border">|</span>

              {page.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="text-on-surface-muted hover:text-danger"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}

              <form onSubmit={handleAddTag} className="inline-flex items-center">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="+ Add tag"
                  className="w-24 bg-transparent text-[11px] text-on-surface-muted placeholder:text-on-surface-muted focus:w-32 focus:text-on-surface focus:outline-none transition-all"
                />
              </form>
            </div>
          </div>

          {/* Sticky Block Formatting & Manipulation Toolbar */}
          <div className="sticky top-14 z-20 -mx-2 my-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/95 px-2.5 py-1.5 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-0.5">
              <button
                type="button"
                onClick={() => editor?.chain().focus().undo().run()}
                disabled={!editor?.can().undo()}
                aria-label="Undo"
                className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-on-surface disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().redo().run()}
                disabled={!editor?.can().redo()}
                aria-label="Redo"
                className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-on-surface disabled:opacity-35"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>

              <span className="mx-1 h-4 w-px bg-border" />

              <button
                type="button"
                onClick={() => setSlashOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md bg-primary-container px-2 py-1 text-[11px] font-semibold text-on-primary-container hover:opacity-90"
              >
                <Plus className="h-3 w-3" />
                Insert Block
              </button>

              <span className="mx-1 h-4 w-px bg-border" />

              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
                aria-label="Heading 1"
                className={cn(
                  'rounded p-1.5 text-xs',
                  editor?.isActive('heading', { level: 1 })
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Heading1 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                aria-label="Heading 2"
                className={cn(
                  'rounded p-1.5 text-xs',
                  editor?.isActive('heading', { level: 2 })
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleBold().run()}
                aria-label="Bold"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('bold')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                aria-label="Italic"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('italic')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleUnderline().run()}
                aria-label="Underline"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('underline')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <UnderlineIcon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleStrike().run()}
                aria-label="Strikethrough"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('strike')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHighlight().run()}
                aria-label="Highlight"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('highlight')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLinkModalOpen(true)}
                aria-label="Add link"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('link')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleTaskList().run()}
                aria-label="Checklist"
                className={cn(
                  'rounded p-1.5',
                  editor?.isActive('taskList')
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-muted hover:bg-surface hover:text-on-surface'
                )}
              >
                <CheckSquare className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Active Block Reorder & Actions */}
            {editorPrefs.showBlockHandles && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => moveActiveBlock('up')}
                  title="Move active block up"
                  aria-label="Move active block up"
                  className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-on-surface"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveActiveBlock('down')}
                  title="Move active block down"
                  aria-label="Move active block down"
                  className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-on-surface"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={duplicateActiveBlock}
                  title="Duplicate active block"
                  aria-label="Duplicate active block"
                  className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-on-surface"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={deleteActiveBlock}
                  title="Delete active block"
                  aria-label="Delete active block"
                  className="rounded p-1.5 text-on-surface-muted hover:bg-surface hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => persistUpdate(title, subtitle, docSnapshot)}
                  title="Save snapshot now"
                  aria-label="Save snapshot now"
                  className="rounded p-1.5 text-primary hover:bg-surface"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Floating Selection Bar when text is highlighted */}
          {hasSelection && (
            <div className="mb-3 inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-surface px-2 py-1 text-xs shadow-sm">
              <span className="px-1.5 text-[11px] font-medium text-on-surface-muted">
                Selection:
              </span>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleBold().run()}
                className="rounded px-1.5 py-0.5 font-semibold hover:bg-surface-subtle"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                className="rounded px-1.5 py-0.5 italic hover:bg-surface-subtle"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleHighlight().run()}
                className="rounded px-1.5 py-0.5 hover:bg-surface-subtle"
              >
                Highlight
              </button>
              <button
                type="button"
                onClick={() => editor?.chain().focus().toggleCode().run()}
                className="rounded px-1.5 py-0.5 font-mono hover:bg-surface-subtle"
              >
                Code
              </button>
            </div>
          )}

          {/* Slash Command Menu Popover */}
          {slashOpen && (
            <div className="mb-4 rounded-xl border border-border bg-surface p-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2 mb-2">
                <input
                  type="text"
                  autoFocus
                  value={slashQuery}
                  onChange={(e) => {
                    setSlashQuery(e.target.value);
                    setSlashIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSlashIndex((i) => Math.min(filteredSlashItems.length - 1, i + 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSlashIndex((i) => Math.max(0, i - 1));
                    } else if (e.key === 'Enter' && filteredSlashItems[slashIndex]) {
                      e.preventDefault();
                      insertBlock(filteredSlashItems[slashIndex].id);
                    } else if (e.key === 'Escape') {
                      setSlashOpen(false);
                    }
                  }}
                  placeholder="Filter blocks (heading, checklist, table, equation, callout)..."
                  className="w-full bg-transparent text-xs text-on-surface placeholder:text-on-surface-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSlashOpen(false)}
                  className="text-xs text-on-surface-muted hover:text-on-surface"
                >
                  Esc
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-60 overflow-y-auto">
                {filteredSlashItems.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => insertBlock(item.id)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                        idx === slashIndex
                          ? 'bg-primary-container text-on-primary-container'
                          : 'hover:bg-surface-subtle'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{item.label}</p>
                        <p className="truncate text-[11px] opacity-75">{item.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TipTap ProseMirror Editor Surface */}
          <div className={cn('blocera-editor pt-2', fontSizeClass, fontFamilyClass)}>
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Insert Image Modal */}
      <Modal
        open={imageModalOpen}
        onClose={() => {
          setImageUrlError(null);
          setImageModalOpen(false);
        }}
        title="Insert Image Block"
        description="Embed an https:// image URL or choose the workspace physics diagram."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const checked = sanitizeSafeUrl(imageUrlInput, { allowRelativeImage: true });
            if (!checked.valid) {
              setImageUrlError(checked.error ?? 'Invalid image URL');
              return;
            }
            editor?.chain().focus().setImage({ src: checked.normalized, alt: 'Document diagram' }).run();
            setImageUrlError(null);
            setImageModalOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={imageUrlInput}
            onChange={(e) => {
              setImageUrlInput(e.target.value);
              if (imageUrlError) setImageUrlError(null);
            }}
            placeholder="/images/electromagnetism-diagram.jpg"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          />
          {imageUrlError && <p role="alert" className="text-xs text-danger">{imageUrlError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setImageUrlError(null);
                setImageModalOpen(false);
              }}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Insert Image
            </button>
          </div>
        </form>
      </Modal>

      {/* Insert Link Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => {
          setLinkUrlError(null);
          setLinkModalOpen(false);
        }}
        title="Set Link URL"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const raw = linkUrlInput.trim();
            if (!raw) {
              editor?.chain().focus().unsetLink().run();
              setLinkUrlError(null);
              setLinkModalOpen(false);
              return;
            }
            const checked = sanitizeSafeUrl(raw, { allowMailto: true });
            if (!checked.valid) {
              setLinkUrlError(checked.error ?? 'Invalid URL');
              return;
            }
            editor?.chain().focus().setLink({ href: checked.normalized }).run();
            setLinkUrlError(null);
            setLinkModalOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="url"
            value={linkUrlInput}
            onChange={(e) => {
              setLinkUrlInput(e.target.value);
              if (linkUrlError) setLinkUrlError(null);
            }}
            placeholder="https://example.com"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          />
          {linkUrlError && <p role="alert" className="text-xs text-danger">{linkUrlError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                editor?.chain().focus().unsetLink().run();
                setLinkUrlError(null);
                setLinkModalOpen(false);
              }}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
            >
              Remove Link
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
            >
              Apply Link
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Block Delete Modal */}
      <Modal
        open={confirmDeleteBlockOpen}
        onClose={() => setConfirmDeleteBlockOpen(false)}
        title="Delete selected block?"
        description="You enabled block deletion confirmation in Editor Preferences."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteBlockOpen(false)}
            className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              performDeleteActiveBlock();
              setConfirmDeleteBlockOpen(false);
            }}
            className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-on-danger"
          >
            Delete Block
          </button>
        </div>
      </Modal>

      {/* Keyboard Shortcuts Modal */}
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Editor Keyboard Shortcuts"
        description="Write and structure documents rapidly without leaving the keyboard."
      >
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            ['/', 'Open block insert menu'],
            ['Ctrl + B / I / U', 'Bold, Italic, Underline'],
            ['Ctrl + Z / Y', 'Undo / Redo changes'],
            ['# + Space', 'Heading 1 (#, ##, ###)'],
            ['- + Space', 'Bulleted list item'],
            ['[ ] + Space', 'Interactive checklist item'],
            ['> + Space', 'Quote block'],
            ['``` + Space', 'Code snippet block'],
          ].map(([keys, desc]) => (
            <div key={keys} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
              <span className="text-on-surface-muted">{desc}</span>
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-on-surface">
                {keys}
              </kbd>
            </div>
          ))}
        </dl>
      </Modal>
    </WorkspaceShell>
  );
}
