import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';

const MODEL = process.env.CLAUDE_MODEL ?? 'claude-sonnet-4-6';

export const AutoMetaSchema = z.object({
  title: z
    .string()
    .min(4)
    .max(80)
    .describe(
      'A clear, specific 4-8 word title for this note in the language it was written. NOT "Untitled" or "Note 1". Do NOT wrap in quotes.',
    ),
  tags: z
    .array(z.string().min(2).max(24))
    .min(2)
    .max(6)
    .describe(
      '3-5 lowercase, hyphenated topical tags. Short and concrete: "decision-log", "auth", "react", "1-on-1". No generic tags like "notes" or "ideas".',
    ),
});

export type AutoMeta = z.infer<typeof AutoMetaSchema>;

const SYSTEM = [
  'You add metadata to a user\'s personal note. You see ONLY the note content; do not invent extra context.',
  '',
  'Title rules:',
  '  - 4-8 words; specific, not generic',
  '  - Same language as the note',
  '  - Sentence case ("Postgres vs Mongo decision"), not Title Case',
  '  - No quotes around the title',
  '',
  'Tag rules:',
  '  - 3-5 tags, lowercase, hyphenated',
  '  - Topical and concrete (technologies, projects, topics)',
  '  - NEVER generic: do NOT use "notes", "ideas", "random", "general"',
  '',
  'Return ONLY the structured object.',
].join('\n');

export async function generateAutoMeta(content: string, existingTitle?: string): Promise<AutoMeta> {
  const promptParts: string[] = [];
  if (existingTitle && existingTitle.trim().length >= 4) {
    promptParts.push(
      `The user already set a title: "${existingTitle.trim()}". Keep it unchanged.`,
      '',
    );
  }
  promptParts.push('── NOTE CONTENT ──', content.trim());

  const result = await generateObject({
    model: anthropic(MODEL),
    schema: AutoMetaSchema,
    system: SYSTEM,
    prompt: promptParts.join('\n'),
    maxTokens: 256,
    temperature: 0.2,
  });

  return result.object;
}
