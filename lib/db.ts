import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DB_PATH = resolve(process.env.DATABASE_PATH || './data/pkb.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

declare global {
  // Hot-reload safety in dev — avoid creating multiple connections
  // eslint-disable-next-line no-var
  var __pkb_db__: Database.Database | undefined;
}

function makeConnection(): Database.Database {
  const conn = new Database(DB_PATH);
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  conn.pragma('synchronous = NORMAL');
  return conn;
}

export const db = global.__pkb_db__ ?? makeConnection();
if (process.env.NODE_ENV !== 'production') global.__pkb_db__ = db;

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      TEXT    NOT NULL,
      title        TEXT    NOT NULL DEFAULT '',
      content      TEXT    NOT NULL DEFAULT '',
      tags         TEXT    NOT NULL DEFAULT '[]',  -- JSON array
      embedding    TEXT,                            -- JSON array (1536 floats)
      created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS notes_user_updated ON notes(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS notes_user_title   ON notes(user_id, title);

    CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts
      USING fts5(title, content, tags, content='notes', content_rowid='id');

    CREATE TRIGGER IF NOT EXISTS notes_ai_fts AFTER INSERT ON notes BEGIN
      INSERT INTO notes_fts(rowid, title, content, tags)
      VALUES (new.id, new.title, new.content, new.tags);
    END;
    CREATE TRIGGER IF NOT EXISTS notes_ad_fts AFTER DELETE ON notes BEGIN
      INSERT INTO notes_fts(notes_fts, rowid, title, content, tags)
      VALUES ('delete', old.id, old.title, old.content, old.tags);
    END;
    CREATE TRIGGER IF NOT EXISTS notes_au_fts AFTER UPDATE ON notes BEGIN
      INSERT INTO notes_fts(notes_fts, rowid, title, content, tags)
      VALUES ('delete', old.id, old.title, old.content, old.tags);
      INSERT INTO notes_fts(rowid, title, content, tags)
      VALUES (new.id, new.title, new.content, new.tags);
    END;
  `);
}

// ─────────────────────── Types ───────────────────────

export interface NoteRow {
  id: number;
  user_id: string;
  title: string;
  content: string;
  tags: string;       // JSON
  embedding: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: number;
  title: string;
  content: string;
  tags: string[];
  has_embedding: boolean;
  created_at: string;
  updated_at: string;
}

function rowToNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    tags: JSON.parse(row.tags),
    has_embedding: row.embedding != null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ─────────────────────── Queries ───────────────────────

const insertStmt = db.prepare(
  `INSERT INTO notes (user_id, title, content, tags) VALUES (?, ?, ?, ?)`,
);

const updateContentStmt = db.prepare(
  `UPDATE notes SET content = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
);

const updateMetaStmt = db.prepare(
  `UPDATE notes SET title = ?, tags = ?, embedding = ?, updated_at = datetime('now')
   WHERE id = ? AND user_id = ?`,
);

const deleteStmt = db.prepare(`DELETE FROM notes WHERE id = ? AND user_id = ?`);

const getByIdStmt = db.prepare(`SELECT * FROM notes WHERE id = ? AND user_id = ?`);

const getByTitleStmt = db.prepare(
  `SELECT * FROM notes WHERE user_id = ? AND lower(title) = lower(?)`,
);

const listByUserStmt = db.prepare(
  `SELECT id, user_id, title, content, tags,
          CASE WHEN embedding IS NULL THEN 0 ELSE 1 END AS has_embedding_flag,
          created_at, updated_at
   FROM notes WHERE user_id = ?
   ORDER BY updated_at DESC LIMIT ?`,
);

const searchFtsStmt = db.prepare(
  `SELECT n.* FROM notes n
   JOIN notes_fts f ON f.rowid = n.id
   WHERE n.user_id = ? AND notes_fts MATCH ?
   ORDER BY rank
   LIMIT ?`,
);

const allEmbeddingsStmt = db.prepare(
  `SELECT id, title, embedding FROM notes
   WHERE user_id = ? AND embedding IS NOT NULL`,
);

const backlinksStmt = db.prepare(
  `SELECT id, title FROM notes
   WHERE user_id = ?
     AND id <> ?
     AND content LIKE '%[[' || ? || ']]%'
   ORDER BY updated_at DESC
   LIMIT 20`,
);

// ─────────────────────── Public API ───────────────────────

export function createNote(input: {
  user_id: string;
  title: string;
  content: string;
  tags?: string[];
}): number {
  const r = insertStmt.run(input.user_id, input.title, input.content, JSON.stringify(input.tags ?? []));
  return Number(r.lastInsertRowid);
}

export function updateNoteContent(noteId: number, userId: string, content: string): boolean {
  return updateContentStmt.run(content, noteId, userId).changes > 0;
}

export function updateNoteMeta(
  noteId: number,
  userId: string,
  title: string,
  tags: string[],
  embedding: number[],
): boolean {
  return (
    updateMetaStmt.run(title, JSON.stringify(tags), JSON.stringify(embedding), noteId, userId)
      .changes > 0
  );
}

export function deleteNote(noteId: number, userId: string): boolean {
  return deleteStmt.run(noteId, userId).changes > 0;
}

export function getNoteById(noteId: number, userId: string): Note | null {
  const row = getByIdStmt.get(noteId, userId) as NoteRow | undefined;
  return row ? rowToNote(row) : null;
}

export function getNoteByTitle(title: string, userId: string): Note | null {
  const row = getByTitleStmt.get(userId, title) as NoteRow | undefined;
  return row ? rowToNote(row) : null;
}

export function listNotes(userId: string, limit = 200): Note[] {
  const rows = listByUserStmt.all(userId, limit) as Array<NoteRow & { has_embedding_flag: number }>;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    content: r.content,
    tags: JSON.parse(r.tags),
    has_embedding: r.has_embedding_flag === 1,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export function fullTextSearch(userId: string, query: string, limit = 10): Note[] {
  const sanitized = query.replace(/['"]/g, ' ').trim();
  if (!sanitized) return [];
  const rows = searchFtsStmt.all(userId, sanitized, limit) as NoteRow[];
  return rows.map(rowToNote);
}

export interface EmbeddedNote {
  id: number;
  title: string;
  vector: number[];
}

export function loadEmbeddedNotes(userId: string): EmbeddedNote[] {
  const rows = allEmbeddingsStmt.all(userId) as Array<{ id: number; title: string; embedding: string }>;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    vector: JSON.parse(r.embedding) as number[],
  }));
}

export function findBacklinks(noteId: number, userId: string, title: string): Array<{ id: number; title: string }> {
  return backlinksStmt.all(userId, noteId, title) as Array<{ id: number; title: string }>;
}

// Aggregated tag counts for the sidebar filter

const tagCountsStmt = db.prepare(`SELECT tags FROM notes WHERE user_id = ?`);

export function listTagsWithCounts(userId: string): Array<{ tag: string; count: number }> {
  const rows = tagCountsStmt.all(userId) as Array<{ tags: string }>;
  const counts = new Map<string, number>();
  for (const row of rows) {
    let arr: string[] = [];
    try {
      arr = JSON.parse(row.tags);
    } catch {
      /* ignore malformed */
    }
    for (const tag of arr) {
      const key = String(tag).trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}
