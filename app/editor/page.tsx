'use client';

import Link from 'next/link';
import { BloceraEditor } from '@/components/editor/blocera-editor';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function DefaultEditorPage() {
  const pages = useWorkspaceStore((state) => state.pages);
  const page = pages.find((p) => p.id === 'p1') ?? pages[0];

  if (!page) {
    return (
      <WorkspaceShell breadcrumbs={[{ label: 'Editor' }]}>
        <div className="p-12 text-center">
          <h1 className="text-lg font-semibold text-on-surface">No pages available</h1>
          <Link href="/" className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">
            Return to Dashboard
          </Link>
        </div>
      </WorkspaceShell>
    );
  }

  return <BloceraEditor page={page} />;
}
