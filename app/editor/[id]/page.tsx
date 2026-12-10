'use client';

import { use, useEffect } from 'react';
import Link from 'next/link';
import { BloceraEditor } from '@/components/editor/blocera-editor';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function EditorDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const pages = useWorkspaceStore((state) => state.pages);
  const markPageOpened = useWorkspaceStore((state) => state.markPageOpened);

  const page = pages.find((p) => p.id === id);

  useEffect(() => {
    if (page) markPageOpened(page.id);
  }, [page?.id, markPageOpened]); // eslint-disable-line react-hooks/exhaustive-deps

  if (authStatus === 'loading') {
    return (
      <WorkspaceShell breadcrumbs={[{ label: 'Editor' }, { label: 'Loading...' }]}>
        <div className="mx-auto max-w-3xl px-4 py-12 space-y-4 animate-pulse">
          <div className="h-8 w-64 rounded-lg bg-surface-subtle" />
          <div className="h-4 w-96 rounded bg-surface-subtle" />
          <div className="h-64 rounded-xl bg-surface-subtle" />
        </div>
      </WorkspaceShell>
    );
  }

  if (!page) {
    return (
      <WorkspaceShell breadcrumbs={[{ label: 'Editor' }, { label: 'Not Found' }]}>
        <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
          <h1 className="text-xl font-bold text-on-surface">Document not found</h1>
          <p className="text-xs text-on-surface-muted">
            This page may have been deleted or moved. Open another document from All Pages.
          </p>
          <Link
            href="/pages"
            className="inline-flex rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
          >
            Browse All Pages
          </Link>
        </div>
      </WorkspaceShell>
    );
  }

  return <BloceraEditor key={page.id} page={page} />;
}
