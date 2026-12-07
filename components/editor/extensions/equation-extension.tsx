'use client';

import { useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Check, Pencil, Sigma } from 'lucide-react';

function EquationNodeView({ node, updateAttributes }: NodeViewProps) {
  const latex = (node.attrs.latex as string) || 'E = mc^2';
  const caption = (node.attrs.caption as string) || '';
  const [editing, setEditing] = useState(false);

  return (
    <NodeViewWrapper
      contentEditable={false}
      className="my-3 rounded-xl border border-border bg-surface-subtle/60 p-4"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
          <Sigma className="h-3.5 w-3.5" />
          Equation Block
        </span>
        <button
          type="button"
          onClick={() => setEditing((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-on-surface hover:bg-surface-subtle"
        >
          {editing ? (
            <>
              <Check className="h-3 w-3 text-success" />
              Done
            </>
          ) : (
            <>
              <Pencil className="h-3 w-3" />
              Edit Formula
            </>
          )}
        </button>
      </div>

      {editing ? (
        <div className="space-y-2">
          <input
            type="text"
            value={latex}
            aria-label="Equation expression"
            onChange={(e) => updateAttributes({ latex: e.target.value })}
            placeholder="e.g. ℰ = -N · (dΦ_B / dt)"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-on-surface focus:border-primary focus:outline-none"
          />
          <input
            type="text"
            value={caption}
            aria-label="Equation caption"
            onChange={(e) => updateAttributes({ caption: e.target.value })}
            placeholder="Optional equation caption"
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-on-surface-muted focus:border-primary focus:outline-none"
          />
        </div>
      ) : (
        <div className="text-center py-2">
          <p className="font-mono text-base sm:text-lg font-medium text-on-surface tracking-wide overflow-x-auto">
            {latex}
          </p>
          {caption && (
            <p className="mt-1.5 text-xs text-on-surface-muted">{caption}</p>
          )}
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const EquationExtension = Node.create({
  name: 'equation',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: 'ℰ = -N · (dΦ_B / dt)',
      },
      caption: {
        default: '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="equation"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'equation' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EquationNodeView);
  },
});
