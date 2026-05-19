# AI Personal Knowledge Base — "Second Brain"

A personal note-taking app that becomes more useful the more you write. Drop in markdown notes, web summaries, ideas, decisions, meeting takeaways — and an AI:

- **Auto-tags** every note on save
- **Auto-titles** the note from your content
- **Finds related notes** semantically (cosine similarity over embeddings)
- **Resolves `[[backlinks]]`** so notes link to each other naturally
- **Chats over your whole library** with citations (RAG)

It's the Notion + Obsidian + ChatGPT pattern, built clean from scratch — your data stays on your machine.

---

## What makes this different

Most note tools fall into one of two camps:

- **Pretty editors** with no AI — you still spend time tagging, linking, searching
- **AI wrappers** that take your data hostage and pretend "ask my notes" is a feature

This is built around a sharper claim: *the act of writing should be the only effort. Everything else — tags, titles, links, summaries, retrieval — should happen automatically.*

---

## Features

### Capture
- **Plain-markdown notes** in a textarea-first editor with live preview
- **`[[backlink]]` syntax** — type `[[`, AI completion is optional but resolved on save
- **Auto-save** — debounced; you never click "save"

### AI augmentation (runs on every save)
- **Auto title** if you left it blank — Claude generates a clear, specific 4–8 word title
- **Auto-tags** — 3-5 short topical tags (lowercase, hyphenated)
- **Embedding** — note content embedded into 1536-dim vector

### Exploration
- **Sidebar** — list of all notes, with tag filtering and full-text search
- **Related panel** — top semantic matches + explicit backlinks to the current note
- **Chat over notes** — ask anything; AI answers with `[1]` `[2]` citations linking back to the source notes

### Speed
- Local SQLite + JSON-stored vectors → semantic search returns in **< 200 ms** for libraries up to ~5,000 notes
- Cosine similarity done in JS, no external vector DB needed

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Framework | **Next.js 15** App Router |
| Language | TypeScript (strict) |
| Styling | **Tailwind CSS** |
| AI | **Vercel AI SDK** (`streamText` for chat, `generateObject` for auto-meta) |
| LLM | **Anthropic Claude** |
| Embeddings | **OpenAI** `text-embedding-3-small` |
| Storage | **SQLite** (better-sqlite3) with WAL + JSON vector columns |
| Markdown | `marked` |
| Validation | **Zod** |

---

## Architecture

```
                          ┌──────────────────────────────┐
                          │   Sidebar (left, 300px)       │
                          │   • Search                    │
                          │   • Tag filter                │
                          │   • Notes list                │
                          │   • New + sample buttons      │
                          └─────────────┬────────────────┘
                                        │
                                        ▼
                          ┌──────────────────────────────┐
                          │   Editor (centre)             │
                          │   • Title + tag chips         │
                          │   • Textarea ←→ Preview       │
                          │   • Auto-save (1.5s debounce) │
                          │   • Save → auto-meta API      │
                          └─────────────┬────────────────┘
                                        │
                                        ▼
                          ┌──────────────────────────────┐
                          │   Right panel (340px)         │
                          │   Tabs: Related | Chat        │
                          │   • Top-5 semantic matches    │
                          │   • Backlinks to this note    │
                          │   • RAG chat with citations   │
                          └──────────────────────────────┘
```

### Data flow on save

```
User pauses typing 1.5s
        │
        ▼
PATCH /api/notes/:id   (content)
        │
        ▼
SQLite UPDATE (content, updated_at)
        │
        ▼
Background: POST /api/auto-meta { content }
        │
        ├──▶ Claude generateObject  →  { title, tags }
        ├──▶ OpenAI embed           →  vector(1536)
        │
        ▼
SQLite UPDATE (title, tags, embedding)
        │
        ▼
Sidebar + related panel refresh
```

---

## How `[[backlinks]]` work

Anywhere in your note, `[[Some Note Title]]` is detected. On save:
- If a note with that title already exists, the link resolves to it
- If not, the link renders as a "missing" stub — clicking it creates a new note with that title

The renderer post-processes markdown HTML to add `<a>` tags with `data-note-id` so clicks navigate inside the SPA.

Backlinks are bidirectional — for any note A, the right panel shows every other note that links to A.

---

## Setup

```bash
cd "AI Personal Knowledge Base"
npm install
cp .env.example .env       # add ANTHROPIC_API_KEY and OPENAI_API_KEY
npm run db:setup
npm run dev
```

Open <http://localhost:3000>. Click **"Load sample notes"** to seed with ~8 demo notes and immediately try the related-notes and chat features.

---

## Folder structure

```
ai-personal-knowledge-base/
├── README.md
├── package.json
├── tsconfig.json
├── next.config.mjs
├── tailwind.config.ts
├── postcss.config.mjs
├── .env.example
├── .gitignore
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx                     # The 3-column app
│   └── api/
│       ├── notes/
│       │   ├── route.ts             # GET list, POST create, POST seed
│       │   └── [id]/route.ts        # GET, PATCH content, DELETE
│       ├── search/route.ts          # POST: semantic + text search
│       ├── related/[id]/route.ts    # GET: related + backlinks for a note
│       ├── auto-meta/route.ts       # POST: get AI title + tags for content
│       └── chat/route.ts            # POST: streaming RAG over notes
├── components/
│   ├── Sidebar.tsx                  # Search + tag filter + notes list
│   ├── NoteEditor.tsx               # Split editor + preview
│   ├── MarkdownView.tsx             # Rendered markdown with backlink resolution
│   └── RightPanel.tsx               # Tabbed: Related / Chat
├── lib/
│   ├── db.ts                        # SQLite schema + queries
│   ├── user.ts                      # Cookie user-id
│   ├── embed.ts                     # OpenAI embeddings + cosine
│   ├── markdown.ts                  # marked + backlink processor
│   ├── tagging.ts                   # Claude auto-meta (title + tags)
│   ├── seed.ts                      # Sample notes for first-run demos
│   └── utils.ts
└── scripts/
    └── setup-db.ts
```

---

## Performance notes

- All chunks (here: full notes) are loaded into memory ONCE per request and cosine-similarity is computed in a tight JS loop
- For ~5,000 notes × 1536 dimensions, this runs in **40–80 ms** on a laptop
- Beyond ~10,000 notes, switch to `sqlite-vec` (extension) or move to Postgres + `pgvector`. The schema is portable — same column names work in both
- Auto-save is debounced at 1.5 seconds to avoid spamming the AI on every keystroke
- Auto-meta runs in the background — it does NOT block the save acknowledgement

---

## Roadmap

- [x] Note CRUD with auto-save
- [x] Auto-title + auto-tags on save (Claude `generateObject`)
- [x] Embedding on every save
- [x] Semantic + text search
- [x] Related notes panel (semantic + backlinks)
- [x] `[[backlink]]` syntax with resolution
- [x] RAG chat over notes with citations
- [x] Tag filter in sidebar
- [x] Seed sample notes for demos
- [ ] **Markdown shortcuts** — `Cmd+B`, `Cmd+I`, list autocomplete
- [ ] **Graph view** — force-directed SVG of notes connected by tag + backlink
- [ ] **Web URL import** — paste a URL, AI summarises into a note
- [ ] **Screenshot OCR** — paste an image, OCR'd into a note
- [ ] **Daily notes** — `/today` opens or creates a YYYY-MM-DD note
- [ ] **Multi-user auth** — Clerk / Auth.js
- [ ] **Export** — `markdown.zip` of your entire library
- [ ] **Postgres + pgvector** migration

---

## Why this is a strong portfolio piece

- A complete 3-column productivity-app shell — designed, not just functional
- Auto-tagging on save is a one-shot `generateObject` call with a tight Zod schema → clean structured-output example
- Related notes + chat both exercise the same semantic-search backbone, with different presentations
- All the AI work is invisible to the user — they just write and the system does the rest
- Real-world value — most developers I know would actually use this for their daily notes

---

## License

MIT.
