import { NextRequest, NextResponse } from 'next/server';
import { currentUserId } from '@/lib/user';
import { getNoteById, loadEmbeddedNotes, findBacklinks } from '@/lib/db';
import { cosine } from '@/lib/embed';

export const runtime = 'nodejs';

const TOP_K = Number(process.env.RELATED_TOP_K ?? 5);

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await currentUserId();
  const { id } = await params;
  const noteId = Number(id);

  const note = getNoteById(noteId, userId);
  if (!note) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  // Semantic: cosine similarity over all embedded notes
  const allEmbedded = loadEmbeddedNotes(userId);
  const self = allEmbedded.find((n) => n.id === noteId);

  const related: Array<{ id: number; title: string; similarity: number }> = [];
  if (self) {
    const scored = allEmbedded
      .filter((n) => n.id !== noteId)
      .map((n) => ({
        id: n.id,
        title: n.title,
        similarity: cosine(self.vector, n.vector),
      }));
    scored.sort((a, b) => b.similarity - a.similarity);
    related.push(...scored.slice(0, TOP_K).map((s) => ({ ...s, similarity: Number(s.similarity.toFixed(3)) })));
  }

  const backlinks = findBacklinks(noteId, userId, note.title);

  return NextResponse.json({ related, backlinks });
}
