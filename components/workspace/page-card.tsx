'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Copy,
  FileText,
  FolderInput,
  MoreHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { cn } from '@/lib/utils';
import type { PageDocument } from '@/types/blocera';

interface PageCardProps {
  page: PageDocument;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onMoveClick?: (page: PageDocument) => void;
}

export function PageCard({
  page,
  selectable = false,
  selected = false,
  onToggleSelect,
  onMoveClick,
}: PageCardProps) {
  const toggleFavoritePage = useWorkspaceStore((state) => state.toggleFavoritePage);
  const duplicatePage = useWorkspaceStore((state) => state.duplicatePage);
  const deletePages = useWorkspaceStore((state) => state.deletePages);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  return (
    <article
      className={cn(
        'group relative flex flex-col justify-between rounded-xl border bg-surface p-4 transition-colors',
        selected
          ? 'border-primary ring-1 ring-primary/30'
          : 'border-border hover:border-primary/40'
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {selectable && (
              <input
                type="checkbox"
                checked={selected}
                onChange={() => onToggleSelect?.(page.id)}
                aria-label={`Select ${page.title}`}
                className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
              />
            )}
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-container text-primary">
              <FileText className="h-3.5 w-3.5" />
            </span>
            <span className="truncate text-[11px] font-medium text-on-surface-muted">
              {page.notebookName} · {page.folderName}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                toggleFavoritePage(page.id);
                pushToast(
                  page.favorite
                    ? `Removed "${page.title}" from favorites`
                    : `Added "${page.title}" to favorites`
                );
              }}
              aria-label={page.favorite ? 'Remove from favorites' : 'Add to favorites'}
              className="rounded-md p-1 text-on-surface-muted hover:bg-surface-subtle hover:text-warning transition-colors"
            >
              <Star
                className={cn(
                  'h-3.5 w-3.5',
                  page.favorite && 'fill-warning text-warning'
                )}
              />
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-label={`Actions for ${page.title}`}
                className="rounded-md p-1 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-border bg-surface p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      const copy = duplicatePage(page.id);
                      setMenuOpen(false);
                      if (copy) pushToast(`Duplicated "${page.title}"`, 'success');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                  >
                    <Copy className="h-3.5 w-3.5 text-on-surface-muted" />
                    Duplicate
                  </button>
                  {onMoveClick && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onMoveClick(page);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-on-surface hover:bg-surface-subtle"
                    >
                      <FolderInput className="h-3.5 w-3.5 text-on-surface-muted" />
                      Move to...
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      deletePages([page.id]);
                      pushToast(`Deleted "${page.title}"`);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-danger hover:bg-surface-subtle"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <Link href={`/editor/${page.id}`} className="mt-3 block group/link">
          <h3 className="text-[15px] font-semibold text-on-surface group-hover/link:text-primary transition-colors line-clamp-1">
            {page.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-on-surface-muted line-clamp-2">
            {page.preview}
          </p>
        </Link>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[11px] text-on-surface-muted">
        <span className="truncate font-medium">
          {page.tags.slice(0, 2).join(' · ') || page.pageType}
        </span>
        <span className="shrink-0 tabular-nums">{page.editedLabel}</span>
      </div>
    </article>
  );
}
