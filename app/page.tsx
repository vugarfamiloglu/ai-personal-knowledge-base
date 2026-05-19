'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sidebar, type NoteSummary } from '@/components/Sidebar';
import { NoteEditor, type NoteForEditor } from '@/components/NoteEditor';
import { RightPanel } from '@/components/RightPanel';

export default function Page() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeNote, setActiveNote] = useState<NoteForEditor | null>(null);
  const [allNotes, setAllNotes] = useState<NoteSummary[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [rightRefreshKey, setRightRefreshKey] = useState(0);

  // Index for backlink resolution (lowercase title → id)
  const titleIndex = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of allNotes) {
      if (n.title) map.set(n.title.toLowerCase(), n.id);
    }
    return map;
  }, [allNotes]);

  // Whenever the sidebar refreshes, sync our local note list
  useEffect(() => {
    fetch('/api/notes', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => setAllNotes(data.notes ?? []))
      .catch(() => {});
  }, [refreshKey]);

  // Load the active note
  useEffect(() => {
    if (!selectedId) {
      setActiveNote(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/notes/${selectedId}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.note) return;
        setActiveNote({
          id: data.note.id,
          title: data.note.title,
          content: data.note.content,
          tags: data.note.tags,
          updated_at: data.note.updated_at,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const handleCreate = useCallback(async () => {
    const r = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: '' }),
    });
    if (r.ok) {
      const data = await r.json();
      setRefreshKey((k) => k + 1);
      setSelectedId(data.id);
    }
  }, []);

  const handleSeed = useCallback(async () => {
    await fetch('/api/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'seed' }),
    });
    setRefreshKey((k) => k + 1);
    // Kick off auto-meta for each seeded note in the background
    const list = await fetch('/api/notes').then((r) => r.json());
    for (const note of (list.notes ?? []) as NoteSummary[]) {
      void fetch('/api/auto-meta', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ noteId: note.id }),
      }).then(() => setRefreshKey((k) => k + 1));
    }
  }, []);

  const handleSave = useCallback(
    async (content: string): Promise<NoteForEditor | null> => {
      if (!selectedId) return null;
      const r = await fetch(`/api/notes/${selectedId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      if (!r.ok) return null;
      const data = await r.json();
      setRefreshKey((k) => k + 1);
      return {
        id: data.note.id,
        title: data.note.title,
        content: data.note.content,
        tags: data.note.tags,
        updated_at: data.note.updated_at,
      };
    },
    [selectedId],
  );

  const handleDelete = useCallback(async () => {
    if (!selectedId) return;
    if (!confirm('Delete this note?')) return;
    await fetch(`/api/notes/${selectedId}`, { method: 'DELETE' });
    setSelectedId(null);
    setActiveNote(null);
    setRefreshKey((k) => k + 1);
  }, [selectedId]);

  const handleAfterAutoMeta = useCallback(() => {
    setRefreshKey((k) => k + 1);
    setRightRefreshKey((k) => k + 1);
  }, []);

  return (
    <main className="grid h-screen w-screen grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)_320px]">
      <Sidebar
        selectedId={selectedId}
        onSelect={setSelectedId}
        onCreate={handleCreate}
        onSeed={handleSeed}
        refreshKey={refreshKey}
      />

      <section className="flex h-screen flex-col overflow-hidden">
        {activeNote ? (
          <NoteEditor
            note={activeNote}
            titleIndex={titleIndex}
            onSave={handleSave}
            onAfterAutoMeta={handleAfterAutoMeta}
            onBacklinkClick={setSelectedId}
            onDelete={handleDelete}
          />
        ) : (
          <EmptyState onCreate={handleCreate} onSeed={handleSeed} hasNotes={allNotes.length > 0} />
        )}
      </section>

      <div className="hidden md:block">
        <RightPanel noteId={selectedId} onOpenNote={setSelectedId} refreshKey={rightRefreshKey + refreshKey} />
      </div>
    </main>
  );
}

function EmptyState({
  onCreate,
  onSeed,
  hasNotes,
}: {
  onCreate: () => void;
  onSeed: () => void;
  hasNotes: boolean;
}) {
  return (
    <div className="flex h-full items-center justify-center p-10 text-center">
      <div className="max-w-md">
        <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-text">Welcome to your Second Brain</h1>
        <p className="mt-2 text-sm text-muted">
          Write a note — the AI auto-tags it, links related ones, and lets you chat with everything.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={onCreate}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90"
          >
            + New note
          </button>
          {!hasNotes && (
            <button
              onClick={onSeed}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface2"
            >
              Load sample notes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
