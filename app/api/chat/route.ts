import { NextRequest } from 'next/server';
import { z } from 'zod';
import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { currentUserId } from '@/lib/user';
import { getNoteById, loadEmbeddedNotes } from '@/lib/db';
import { embedText, cosine } from '@/lib/embed';

export const runtime = 'nodejs';
export const maxDuration = 60;

const BodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant', 'system']), content: z.string() }))
    .min(1),
});

const TOP_K = Number(process.env.CHAT_TOP_K ?? 8);

interface Hit {
  index: number;
  id: number;
  title: string;
  excerpt: string;
  similarity: number;
}

export async function POST(req: NextRequest): Promise<Response> {
  const userId = await currentUserId();

  let body: ReturnType<typeof BodySchema.parse>;
  try {
    body = BodySchema.parse(await req.json());
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Invalid body' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }

  const userMessage = [...body.messages].reverse().find((m) => m.role === 'user')?.content ?? '';

  // Retrieve top notes by semantic similarity
  const embedded = loadEmbeddedNotes(userId);
  let hits: Hit[] = [];
  if (embedded.length > 0 && userMessage.length > 0) {
    const qVec = await embedText(userMessage);
    const ranked = embedded
      .map((n) => ({ id: n.id, title: n.title, similarity: cosine(qVec, n.vector) }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, TOP_K);

    hits = ranked.map((r, i) => {
      const note = getNoteById(r.id, userId);
      return {
        index: i + 1,
        id: r.id,
        title: r.title,
        excerpt: (note?.content ?? '').slice(0, 700),
        similarity: Number(r.similarity.toFixed(3)),
      };
    });
  }

  const contextBlock =
    hits.length === 0
      ? '(no notes in this user\'s library matched)'
      : hits
          .map(
            (h) =>
              `[${h.index}] Note "${h.title}":\n${h.excerpt}`,
          )
          .join('\n\n');

  const system = [
    'You are a careful research assistant for the user\'s personal knowledge base.',
    '',
    'Rules:',
    ' 1. Answer ONLY using the numbered notes provided below. Treat anything else as unknown.',
    ' 2. Every factual sentence ends with one or more citations: [1] or [1][3].',
    ' 3. If the notes do not contain an answer, reply exactly: "I don\'t see this in your notes." Do NOT guess.',
    ' 4. Reply in the same language the user wrote in.',
    ' 5. Be concise. Two short paragraphs at most.',
    '',
    '── NOTES ──',
    contextBlock,
  ].join('\n');

  const result = streamText({
    model: anthropic(process.env.CLAUDE_MODEL ?? 'claude-sonnet-4-6'),
    system,
    messages: body.messages.map((m) => ({ role: m.role, content: m.content })),
    maxTokens: 800,
    temperature: 0.2,
  });

  return result.toDataStreamResponse({
    headers: {
      'x-citations': encodeURIComponent(JSON.stringify(hits)),
    },
  });
}
