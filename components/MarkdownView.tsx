'use client';

import { useEffect, useMemo, useRef } from 'react';
import { renderMarkdown } from '@/lib/markdown';

interface Props {
  content: string;
  titleIndex: Map<string, number>; // lower-case title → note id
  onBacklinkClick: (noteId: number) => void;
  onMissingClick?: (title: string) => void;
}

export function MarkdownView({ content, titleIndex, onBacklinkClick, onMissingClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    const resolve = (title: string) => titleIndex.get(title.toLowerCase()) ?? null;
    return renderMarkdown(content, resolve);
  }, [content, titleIndex]);

  // Wire up click handlers for backlinks
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const linkEl = target.closest('.backlink') as HTMLElement | null;
      if (linkEl) {
        e.preventDefault();
        const id = Number(linkEl.dataset.noteId);
        if (Number.isFinite(id) && id > 0) onBacklinkClick(id);
        return;
      }
      const missingEl = target.closest('.backlink-missing') as HTMLElement | null;
      if (missingEl && onMissingClick) {
        e.preventDefault();
        const title = missingEl.dataset.noteTitle ?? '';
        if (title) onMissingClick(title);
      }
    };
    node.addEventListener('click', handler);
    return () => node.removeEventListener('click', handler);
  }, [onBacklinkClick, onMissingClick]);

  return (
    <div
      ref={containerRef}
      className="prose-pkb"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
