import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUserId } from '@/lib/user';
import { loadEmbeddedNotes, getNoteById, fullTextSearch } from '@/lib/db';
import { embedText, cosine } from '@/lib/embed';

export const runtime = 'nodejs';

const BodySchema = z.object({
  query: z.string().min(2),
  limit: z.number().int().positive().max(30).default(10),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const userId = await currentUserId();
  let body: ReturnType<typeof BodySchema.parse>;
  try {
    body = BodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  // Hybrid: union of FTS hits and top semantic matches, ranked by max(score, similarity)
  const fts = fullTextSearch(userId, body.query, body.limit).map((n) => ({
    id: n.id,
    title: n.title,
    excerpt: n.content.slice(0, 180),
    score: 0.5, // FTS hits get a baseline rank
  }));

  const embedded = loadEmbeddedNotes(userId);
  let semantic: Array<{ id: number; title: string; excerpt: string; score: number }> = [];
  if (embedded.length > 0) {
    const qVec = await embedText(body.query);
    const scored = embedded
      .map((n) => ({ id: n.id, title: n.title, score: cosine(qVec, n.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, body.limit);

    semantic = scored.map((s) => {
      const note = getNoteById(s.id, userId);
      return {
        id: s.id,
        title: s.title,
        excerpt: note?.content.slice(0, 180) ?? '',
        score: Number(s.score.toFixed(3)),
      };
    });
  }

  // Merge by id, keep best score
  const merged = new Map<number, { id: number; title: string; excerpt: string; score: number }>();
  for (const r of [...fts, ...semantic]) {
    const existing = merged.get(r.id);
    if (!existing || r.score > existing.score) merged.set(r.id, r);
  }

  const ranked = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, body.limit);

  return NextResponse.json({ results: ranked });
}
