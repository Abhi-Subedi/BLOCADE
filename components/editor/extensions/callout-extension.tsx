'use client';

import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

function CalloutNodeView({ node, updateAttributes }: NodeViewProps) {
  const tone = (node.attrs.tone as 'info' | 'warning' | 'success') || 'info';
  const title = (node.attrs.title as string) || 'Callout Note';

  const Icon =
    tone === 'warning' ? AlertTriangle : tone === 'success' ? CheckCircle2 : Info;

  return (
    <NodeViewWrapper
      className={cn(
        'my-3 rounded-xl border p-3.5 transition-colors',
        tone === 'info' && 'border-primary/30 bg-primary-container/60',
        tone === 'warning' && 'border-warning/35 bg-warning/10',
        tone === 'success' && 'border-success/35 bg-success/10'
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2" contentEditable={false}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Icon
            className={cn(
              'h-4 w-4 shrink-0',
              tone === 'info' && 'text-primary',
              tone === 'warning' && 'text-warning',
              tone === 'success' && 'text-success'
            )}
          />
          <input
            type="text"
            value={title}
            aria-label="Callout title"
            onChange={(e) => updateAttributes({ title: e.target.value })}
            className="w-full bg-transparent text-xs font-semibold text-on-surface focus:outline-none"
          />
        </div>
        <select
          aria-label="Callout tone"
          value={tone}
          onChange={(e) => updateAttributes({ tone: e.target.value })}
          className="rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] text-on-surface-muted focus:outline-none"
        >
          <option value="info">Info</option>
          <option value="warning">Warning</option>
          <option value="success">Success</option>
        </select>
      </div>
      <div className="pl-6 text-sm text-on-surface">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}

export const CalloutExtension = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: 'info',
      },
      title: {
        default: 'Callout Note',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'callout' }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});
