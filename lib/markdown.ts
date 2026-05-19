import { marked } from 'marked';

/**
 * Configure marked once. We keep it loose since the user is writing
 * their own notes — there's no untrusted input.
 */
marked.setOptions({
  gfm: true,
  breaks: true,
});

/**
 * Extract `[[Title]]` backlinks from a note body.
 * Returns an array of de-duplicated titles, in the order they appeared.
 */
export function extractBacklinkTitles(content: string): string[] {
  const matches = content.matchAll(/\[\[([^\[\]\n]{1,80})\]\]/g);
  const seen = new Set<string>();
  for (const m of matches) {
    const title = m[1]!.trim();
    if (title) seen.add(title);
  }
  return Array.from(seen);
}

/**
 * Render markdown to HTML with backlink resolution.
 *
 * `[[Title]]` becomes:
 *   - `<a class="backlink" data-note-id="42">Title</a>` if Title resolves
 *   - `<span class="backlink-missing" data-note-title="Title">Title</span>` otherwise
 *
 * Click handlers in the React layer pick up the `data-*` attributes.
 */
export function renderMarkdown(
  content: string,
  resolveBacklink: (title: string) => number | null,
): string {
  // Replace [[X]] BEFORE markdown so marked doesn't try to interpret them.
  const pre = content.replace(/\[\[([^\[\]\n]{1,80})\]\]/g, (_, raw: string) => {
    const title = raw.trim();
    const noteId = resolveBacklink(title);
    const safe = escapeHtml(title);
    if (noteId != null) {
      return `<a href="#" class="backlink" data-note-id="${noteId}">${safe}</a>`;
    }
    return `<span class="backlink-missing" data-note-title="${escapeAttr(title)}">${safe}</span>`;
  });
  const html = marked.parse(pre, { async: false }) as string;
  return html;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return c;
    }
  });
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/`/g, '&#96;');
}

/**
 * Quick first-line heuristic for displaying a note title before the
 * AI auto-meta runs.
 */
export function firstLineTitle(content: string): string {
  const first = content.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  return first.replace(/^#+\s*/, '').slice(0, 80).trim();
}
