import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUserId } from '@/lib/user';
import { getNoteById, updateNoteMeta } from '@/lib/db';
import { generateAutoMeta } from '@/lib/tagging';
import { embedText } from '@/lib/embed';
import { firstLineTitle } from '@/lib/markdown';

export const runtime = 'nodejs';
export const maxDuration = 60;

const BodySchema = z.object({
  noteId: z.number().int().positive(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const userId = await currentUserId();

  let body: { noteId: number };
  try {
    body = BodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const note = getNoteById(body.noteId, userId);
  if (!note) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (note.content.trim().length < 30) {
    // Not enough content to do anything useful with — bail without erroring.
    return NextResponse.json({ skipped: true, reason: 'content too short' });
  }

  try {
    const meta = await generateAutoMeta(note.content, note.title || firstLineTitle(note.content));
    const vector = await embedText(`${meta.title}\n\n${note.content}`);
    updateNoteMeta(note.id, userId, meta.title, meta.tags, vector);
    return NextResponse.json({ ok: true, title: meta.title, tags: meta.tags });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'auto-meta failed';
    console.error('auto-meta failed', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
