import OpenAI from 'openai';

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.EMBEDDING_MODEL ?? 'text-embedding-3-small';

export async function embedText(text: string): Promise<number[]> {
  const cleaned = text.trim();
  if (!cleaned) throw new Error('Cannot embed empty text');
  const response = await client.embeddings.create({ model: MODEL, input: cleaned });
  const vector = response.data[0]?.embedding;
  if (!vector) throw new Error('OpenAI returned no embedding');
  return vector;
}

/** Tight cosine-similarity loop. Inputs assumed equal length. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}
