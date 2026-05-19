'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownView } from './MarkdownView';
import { cn, formatRelativeTime } from '@/lib/utils';
import { firstLineTitle } from '@/lib/markdown';

export interface NoteForEditor {
  id: number;
  title: string;
  content: string;
  tags: string[];
  updated_at: string;
}

interface Props {
  note: NoteForEditor;
  titleIndex: Map<string, number>;
  onSave: (content: string) => Promise<NoteForEditor | null>;
  onAfterAutoMeta: () => void;
  onBacklinkClick: (noteId: number) => void;
  onDelete: () => void;
}

type Mode = 'split' | 'write' | 'preview';

export function NoteEditor({ note, titleIndex, onSave, onAfterAutoMeta, onBacklinkClick, onDelete }: Props) {
  const [content, setContent] = useState(note.content);
  const [mode, setMode] = useState<Mode>('split');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'analyzing'>('idle');
  const [localNote, setLocalNote] = useState(note);
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Reset when a different note is opened
  useEffect(() => {
    setContent(note.content);
    setLocalNote(note);
    setStatus('idle');
  }, [note.id, note.content, note]);

  const triggerAutoMeta = useCallback(async () => {
    setStatus('analyzing');
    try {
      const r = await fetch('/api/auto-meta', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ noteId: note.id }),
      });
      if (r.ok) {
        const data = await r.json();
        if (data.title && data.tags) {
          setLocalNote((prev) => ({ ...prev, title: data.title, tags: data.tags }));
        }
        onAfterAutoMeta();
      }
    } finally {
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 800);
    }
  }, [note.id, onAfterAutoMeta]);

  const performSave = useCallback(
    async (toSave: string) => {
      setStatus('saving');
      const updated = await onSave(toSave);
      if (updated) {
        setLocalNote(updated);
        setStatus('saved');
        // Auto-meta in the background; don't block save UX
        triggerAutoMeta();
      } else {
        setStatus('idle');
      }
    },
    [onSave, triggerAutoMeta],
  );

  // Debounced auto-save
  useEffect(() => {
    if (content === note.content) return; // no change yet
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void performSave(content);
    }, 1500);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [content, note.content, performSave]);

  const displayTitle = useMemo(
    () => localNote.title || firstLineTitle(content) || 'Untitled',
    [localNote.title, content],
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-6 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-bold leading-tight text-text">{displayTitle}</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted">
            <StatusBadge status={status} updatedAt={localNote.updated_at} />
            {localNote.tags.length > 0 && <span>·</span>}
            {localNote.tags.map((t) => (
              <span key={t} className="rounded bg-surface2 px-1.5 py-0.5 font-medium text-text">
                #{t}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          <ModeButton mode="write" current={mode} onClick={() => setMode('write')}>Edit</ModeButton>
          <ModeButton mode="split" current={mode} onClick={() => setMode('split')}>Split</ModeButton>
          <ModeButton mode="preview" current={mode} onClick={() => setMode('preview')}>Preview</ModeButton>
          <button
            onClick={onDelete}
            className="ml-1 rounded-md p-1.5 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
            aria-label="Delete note"
            title="Delete"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            </svg>
          </button>
        </div>
      </header>

      {/* Editor body */}
      <div className={cn('flex flex-1 overflow-hidden', mode === 'split' ? 'flex-col md:flex-row' : 'flex-col')}>
        {mode !== 'preview' && (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={'Write a markdown note...\n\nTry [[Other note title]] for backlinks.'}
            className={cn(
              'flex-1 resize-none border-0 bg-surface px-6 py-5 text-[14px] leading-relaxed text-text outline-none placeholder:text-muted',
              mode === 'split' ? 'md:border-r md:border-border' : '',
              'font-mono',
            )}
            spellCheck={false}
          />
        )}

        {mode !== 'write' && (
          <div className="flex-1 overflow-y-auto bg-bg px-8 py-5">
            <MarkdownView
              content={content}
              titleIndex={titleIndex}
              onBacklinkClick={onBacklinkClick}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status, updatedAt }: { status: string; updatedAt: string }) {
  if (status === 'saving') {
    return <span className="text-muted">Saving…</span>;
  }
  if (status === 'analyzing') {
    return (
      <span className="inline-flex items-center gap-1 text-brand">
        <span className="inline-block h-1.5 w-1.5 animate-pulse-soft rounded-full bg-brand" />
        Auto-tagging…
      </span>
    );
  }
  if (status === 'saved') {
    return <span className="text-success">✓ Saved</span>;
  }
  return <span className="text-muted">{formatRelativeTime(updatedAt)}</span>;
}

function ModeButton({
  mode,
  current,
  onClick,
  children,
}: {
  mode: string;
  current: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
        mode === current ? 'bg-surface2 text-text' : 'text-muted hover:text-text',
      )}
    >
      {children}
    </button>
  );
}
