import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUserId } from '@/lib/user';
import { getNoteById, updateNoteContent, deleteNote } from '@/lib/db';

export const runtime = 'nodejs';

const PatchSchema = z.object({
  content: z.string(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await currentUserId();
  const { id } = await params;
  const note = getNoteById(Number(id), userId);
  if (!note) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ note });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await currentUserId();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });

  const ok = updateNoteContent(Number(id), userId, parsed.data.content);
  if (!ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  // We return the note so the client can refresh its local copy.
  return NextResponse.json({ note: getNoteById(Number(id), userId) });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const userId = await currentUserId();
  const { id } = await params;
  const ok = deleteNote(Number(id), userId);
  if (!ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
