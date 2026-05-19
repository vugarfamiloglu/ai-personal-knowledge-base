import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { currentUserId } from '@/lib/user';
import {
  createNote,
  listNotes,
  listTagsWithCounts,
  fullTextSearch,
} from '@/lib/db';
import { SAMPLE_NOTES } from '@/lib/seed';

export const runtime = 'nodejs';

const CreateSchema = z.object({
  title: z.string().max(80).optional(),
  content: z.string().default(''),
});

const SeedSchema = z.object({ action: z.literal('seed') });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const userId = await currentUserId();
  const q = req.nextUrl.searchParams.get('q') ?? '';

  if (q.trim().length >= 2) {
    return NextResponse.json({
      notes: fullTextSearch(userId, q.trim(), 30).map((n) => ({
        id: n.id,
        title: n.title,
        tags: n.tags,
        content_preview: n.content.slice(0, 160),
        updated_at: n.updated_at,
      })),
      tags: listTagsWithCounts(userId),
    });
  }

  return NextResponse.json({
    notes: listNotes(userId).map((n) => ({
      id: n.id,
      title: n.title,
      tags: n.tags,
      content_preview: n.content.slice(0, 160),
      updated_at: n.updated_at,
    })),
    tags: listTagsWithCounts(userId),
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const userId = await currentUserId();
  const body = await req.json().catch(() => ({}));

  // Two POST modes: bulk seed, or create-one
  const seed = SeedSchema.safeParse(body);
  if (seed.success) {
    const created: number[] = [];
    for (const s of SAMPLE_NOTES) {
      const id = createNote({ user_id: userId, title: s.title, content: s.content, tags: [] });
      created.push(id);
    }
    return NextResponse.json({ ok: true, created }, { status: 201 });
  }

  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const id = createNote({
    user_id: userId,
    title: parsed.data.title ?? '',
    content: parsed.data.content,
    tags: [],
  });
  return NextResponse.json({ id }, { status: 201 });
}
