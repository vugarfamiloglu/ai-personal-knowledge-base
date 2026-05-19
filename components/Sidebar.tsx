'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { cn, formatRelativeTime, truncate } from '@/lib/utils';

export interface NoteSummary {
  id: number;
  title: string;
  tags: string[];
  content_preview: string;
  updated_at: string;
}

export interface TagCount {
  tag: string;
  count: number;
}

interface Props {
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCreate: () => void;
  onSeed: () => void;
  refreshKey: number;
}

export function Sidebar({ selectedId, onSelect, onCreate, onSeed, refreshKey }: Props) {
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [tagCounts, setTagCounts] = useState<TagCount[]>([]);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim().length >= 2) params.set('q', query.trim());
    try {
      const r = await fetch('/api/notes?' + params, { cache: 'no-store' });
      const data = await r.json();
      setNotes(data.notes ?? []);
      setTagCounts(data.tags ?? []);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes, refreshKey]);

  // Debounce search
  useEffect(() => {
    const id = setTimeout(fetchNotes, 200);
    return () => clearTimeout(id);
  }, [query, fetchNotes]);

  const filtered = useMemo(() => {
    if (!tagFilter) return notes;
    return notes.filter((n) => n.tags.includes(tagFilter));
  }, [notes, tagFilter]);

  return (
    <aside className="flex h-full flex-col border-r border-border bg-surface/50">
      {/* Header */}
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-border px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-white">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
          </svg>
        </div>
        <div className="flex-1">
          <div className="text-[14px] font-semibold leading-tight text-text">Second Brain</div>
          <div className="text-[11px] text-muted">{notes.length} notes</div>
        </div>
        <button
          onClick={onCreate}
          className="rounded-lg bg-brand px-2 py-1 text-[12px] font-semibold text-white hover:bg-brand/90"
          title="New note"
        >
          + New
        </button>
      </header>

      {/* Search */}
      <div className="flex-shrink-0 border-b border-border p-3">
        <div className="relative">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes…"
            className="w-full rounded-lg border border-border bg-surface2 py-1.5 pl-8 pr-2 text-[13px] text-text outline-none placeholder:text-muted focus:border-brand"
          />
        </div>
      </div>

      {/* Tag filter */}
      {tagCounts.length > 0 && (
        <div className="flex-shrink-0 border-b border-border px-3 py-2">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
            Tags
          </div>
          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
            {tagCounts.slice(0, 25).map((tc) => {
              const active = tagFilter === tc.tag;
              return (
                <button
                  key={tc.tag}
                  onClick={() => setTagFilter(active ? null : tc.tag)}
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                    active
                      ? 'border-brand bg-brand/15 text-brand'
                      : 'border-border bg-surface2 text-muted hover:text-text',
                  )}
                >
                  #{tc.tag}
                  <span className="ml-1 opacity-60">{tc.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto p-2">
        {loading && filtered.length === 0 && (
          <div className="px-3 py-6 text-center text-[12px] text-muted">Loading…</div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="px-3 py-8 text-center">
            <p className="text-[13px] font-medium text-text">No notes yet</p>
            <p className="mt-1 text-[11.5px] text-muted">Start writing, or load a few samples.</p>
            <button
              onClick={onSeed}
              className="mt-3 rounded-lg border border-border bg-surface2 px-3 py-1.5 text-[12px] font-medium text-text hover:bg-surface"
            >
              Load sample notes
            </button>
          </div>
        )}
        <ul className="space-y-1">
          {filtered.map((note) => (
            <li key={note.id}>
              <button
                onClick={() => onSelect(note.id)}
                className={cn(
                  'block w-full rounded-lg border border-transparent px-3 py-2 text-left transition-all',
                  selectedId === note.id
                    ? 'border-brand/40 bg-brand/8'
                    : 'hover:border-border hover:bg-surface2',
                )}
              >
                <div className="truncate text-[13px] font-semibold leading-tight text-text">
                  {note.title || <span className="italic text-muted">Untitled</span>}
                </div>
                <div className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted">
                  {truncate(note.content_preview || '(empty)', 90)}
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-[10px] text-muted">{formatRelativeTime(note.updated_at)}</span>
                  {note.tags.slice(0, 3).map((t) => (
                    <span
                      key={t}
                      className="rounded bg-surface2 px-1 py-0.5 text-[9.5px] font-medium text-muted"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
