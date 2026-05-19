'use client';

import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from '@/lib/utils';

interface RelatedNote {
  id: number;
  title: string;
  similarity: number;
}

interface Backlink {
  id: number;
  title: string;
}

interface Citation {
  index: number;
  id: number;
  title: string;
  excerpt: string;
  similarity: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  noteId: number | null;
  onOpenNote: (id: number) => void;
  refreshKey: number;
}

type Tab = 'related' | 'chat';

export function RightPanel({ noteId, onOpenNote, refreshKey }: Props) {
  const [tab, setTab] = useState<Tab>('related');
  const [related, setRelated] = useState<RelatedNote[]>([]);
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);

  const fetchRelated = useCallback(async () => {
    if (!noteId) return;
    setLoadingRelated(true);
    try {
      const r = await fetch(`/api/related/${noteId}`, { cache: 'no-store' });
      if (r.ok) {
        const data = await r.json();
        setRelated(data.related ?? []);
        setBacklinks(data.backlinks ?? []);
      }
    } finally {
      setLoadingRelated(false);
    }
  }, [noteId]);

  useEffect(() => {
    fetchRelated();
  }, [fetchRelated, refreshKey]);

  return (
    <aside className="flex h-full flex-col border-l border-border bg-surface/40">
      <div className="flex-shrink-0 border-b border-border px-3 py-2">
        <div className="inline-flex rounded-lg bg-surface2 p-0.5">
          <TabButton active={tab === 'related'} onClick={() => setTab('related')}>
            Related
          </TabButton>
          <TabButton active={tab === 'chat'} onClick={() => setTab('chat')}>
            Ask
          </TabButton>
        </div>
      </div>

      {tab === 'related' ? (
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {!noteId ? (
            <Empty>Select a note to see related notes.</Empty>
          ) : loadingRelated ? (
            <div className="text-[12px] text-muted">Loading…</div>
          ) : (
            <>
              <Group title="Semantically related" empty="No related notes yet — write more.">
                {related.map((r) => (
                  <Row
                    key={r.id}
                    title={r.title}
                    score={r.similarity}
                    onClick={() => onOpenNote(r.id)}
                  />
                ))}
              </Group>

              <Group title="Backlinks to this note" empty="Nothing links here yet.">
                {backlinks.map((b) => (
                  <Row key={b.id} title={b.title} onClick={() => onOpenNote(b.id)} />
                ))}
              </Group>
            </>
          )}
        </div>
      ) : (
        <ChatTab onOpenNote={onOpenNote} />
      )}
    </aside>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'rounded-md px-3 py-1 text-[12px] font-medium transition-colors',
        active ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text',
      )}
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-8 text-center text-[12px] text-muted">{children}</div>;
}

function Group({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  const isEmpty = items.length === 0 || items.every((c) => c == null || c === false);
  return (
    <div className="mb-5">
      <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">
        {title}
      </div>
      {isEmpty ? (
        <div className="text-[11.5px] italic text-muted">{empty}</div>
      ) : (
        <ul className="space-y-1">{children}</ul>
      )}
    </div>
  );
}

function Row({ title, score, onClick }: { title: string; score?: number; onClick: () => void }) {
  return (
    <li>
      <button
        onClick={onClick}
        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface2"
      >
        <span className="truncate text-[12.5px] font-medium text-text">{title || 'Untitled'}</span>
        {score != null && (
          <span className="flex-shrink-0 rounded bg-surface2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
            {score.toFixed(2)}
          </span>
        )}
      </button>
    </li>
  );
}

// ─────────────────────────── Chat tab ───────────────────────────

function ChatTab({ onOpenNote }: { onOpenNote: (id: number) => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [citationsById, setCitationsById] = useState<Record<string, Citation[]>>({});
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isStreaming) return;

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text };
    const assistantMsg: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', content: '' };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setIsStreaming(true);

    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg].map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!r.ok || !r.body) throw new Error(`Chat request failed (${r.status})`);

      const header = r.headers.get('x-citations');
      if (header) {
        try {
          const cits = JSON.parse(decodeURIComponent(header)) as Citation[];
          setCitationsById((prev) => ({ ...prev, [assistantMsg.id]: cits }));
        } catch {
          /* ignore */
        }
      }

      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const colon = line.indexOf(':');
          if (colon < 0) continue;
          if (line.slice(0, colon) === '0') {
            try {
              const delta = JSON.parse(line.slice(colon + 1)) as string;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsg.id ? { ...m, content: m.content + delta } : m)),
              );
            } catch {
              /* ignore */
            }
          }
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chat failed';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsg.id ? { ...m, content: `⚠ ${message}` } : m,
        ),
      );
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {messages.length === 0 ? (
          <div className="px-2 py-8 text-center">
            <h3 className="text-[13px] font-semibold text-text">Ask your notes</h3>
            <p className="mt-1 text-[11.5px] text-muted">
              Try: "What did I decide about Postgres?"
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'rounded-lg px-3 py-2 text-[12.5px] leading-relaxed',
                m.role === 'user'
                  ? 'bg-surface2 text-text'
                  : 'border border-brand/25 bg-brand/5 text-text',
              )}
            >
              {m.role === 'assistant' ? (
                <AssistantText
                  text={m.content}
                  citations={citationsById[m.id] ?? []}
                  onOpenNote={onOpenNote}
                />
              ) : (
                <span className="whitespace-pre-wrap">{m.content}</span>
              )}
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex-shrink-0 border-t border-border bg-surface p-2">
        <div className="flex items-end gap-1.5 rounded-lg border border-border bg-surface2 p-1">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask your notes…"
            rows={1}
            className="flex-1 resize-none bg-transparent px-2 py-1 text-[12.5px] text-text outline-none placeholder:text-muted"
            disabled={isStreaming}
          />
          <button
            type="submit"
            disabled={!input.trim() || isStreaming}
            className="rounded-md bg-brand p-1.5 text-white transition-colors hover:bg-brand/90 disabled:bg-surface disabled:text-muted"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" />
              <path d="M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );
}

function AssistantText({
  text,
  citations,
  onOpenNote,
}: {
  text: string;
  citations: Citation[];
  onOpenNote: (id: number) => void;
}) {
  const parts: Array<{ type: 'text'; value: string } | { type: 'cite'; n: number }> = [];
  const pattern = /\[(\d{1,2})\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: 'text', value: text.slice(last, m.index) });
    parts.push({ type: 'cite', n: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });

  return (
    <span className="whitespace-pre-wrap">
      {parts.map((p, i) => {
        if (p.type === 'text') return <Fragment key={i}>{p.value}</Fragment>;
        const c = citations.find((x) => x.index === p.n);
        if (!c) return <Fragment key={i}>[{p.n}]</Fragment>;
        return (
          <Fragment key={i}>
            {' '}
            <button
              onClick={() => onOpenNote(c.id)}
              title={c.title}
              className="inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-brand/40 bg-brand/15 px-1 align-baseline text-[10px] font-bold text-brand hover:bg-brand/25"
            >
              {c.index}
            </button>
          </Fragment>
        );
      })}
    </span>
  );
}
