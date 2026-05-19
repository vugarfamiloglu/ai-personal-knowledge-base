/**
 * Sample notes used when the user clicks "Load sample notes" on an empty library.
 * Chosen to demonstrate AI features:
 *   - Tag clustering (multiple "engineering" notes, multiple "people" notes)
 *   - Semantic relatedness (the two HTTP framework notes will be marked as related)
 *   - Cross-topic chat ("what did I decide about persistence?")
 */
export const SAMPLE_NOTES: Array<{ title: string; content: string }> = [
  {
    title: 'Postgres vs Mongo for v2',
    content: `# Postgres vs Mongo for v2

After spending two weeks evaluating both for the rewrite, we are going with **Postgres**.

The deciding factors were:
- Relational queries are 80% of our access pattern; we kept reaching for joins in Mongo
- The team is more confident operating Postgres in production
- pgvector means we can co-locate embeddings without a separate vector DB

We will use JSONB for the few flexible-shape columns (audit metadata, plugin settings). That gives us the schema-on-read flexibility we liked from Mongo, without the operational complexity.

See also: [[API design principles]]`,
  },
  {
    title: 'API design principles',
    content: `# API design principles

A short rulebook so the next REST endpoint we ship looks like all the others.

1. **Verb-driven URLs are evil.** \`/users/123/deactivate\` is wrong. Use PATCH with state change.
2. **Always paginate list endpoints.** Default 20, max 100. Cursor pagination, not offset.
3. **Return the resource on POST.** No \`{ ok: true, id: 42 }\`. Return the full created object.
4. **Errors are JSON.** Even 4xx and 5xx. Shape: \`{ error: { code, message, details? } }\`.
5. **Idempotency keys on every mutating endpoint** that costs money or sends notifications.

Most of these were learned the hard way during the [[Postgres vs Mongo for v2]] migration.`,
  },
  {
    title: 'Fastify vs Express decision',
    content: `# Fastify vs Express decision

Picked **Fastify** for the new HTTP service.

Reasons:
- First-class TypeScript types from the schema definitions
- Built-in JSON schema validation — we delete ajv setup boilerplate
- Hooks model is cleaner than Express middleware chains
- Faster, though that wasn't the deciding factor

Migration plan: new services on Fastify, existing Express services stay until they need significant work.`,
  },
  {
    title: 'Standup template',
    content: `# Standup template

Three questions, in order. No tangents allowed.

1. **What did I ship since yesterday?** ("Ship" = merged to main.)
2. **What am I shipping today?**
3. **What is blocking me?** — name a person, not a system.

Anti-patterns:
- "Yesterday I worked on X" — what did you ship?
- "I'm planning to look into Y" — what will you ship?
- "I'm a bit stuck" — who do you need help from?`,
  },
  {
    title: '1-on-1 questions',
    content: `# 1-on-1 questions

Default opener: "What's on your mind?"

If they have nothing:
- "What are you most proud of from the past two weeks?"
- "Is there anything I should be doing more or less of?"
- "What does the next 6 months look like for you here?"
- "What's the dumbest thing about how we work?"

Always end with: "What do you want me to do differently?"`,
  },
  {
    title: 'Sleep optimization notes',
    content: `# Sleep optimization notes

Things that demonstrably worked over the last 30 days:

- No screens for the 60 minutes before sleep. Read paper books.
- Cool room (18-19°C). Heavy blanket.
- Last coffee by 13:00. Caffeine half-life is ~6 hours.
- Same wake time every day, weekends included. Hard for 2 weeks, then trivial.

Things that did NOT help:
- Sleep tracking gadgets (made me anxious about scores)
- Melatonin (caused vivid weird dreams)`,
  },
  {
    title: 'Marketing funnel basics',
    content: `# Marketing funnel basics

Five stages, narrow at each step:

1. **Awareness** — they know you exist
2. **Interest** — they read your landing page
3. **Consideration** — they sign up or compare
4. **Conversion** — they pay
5. **Retention** — they keep using it

The mistake every new founder makes: optimizing **Conversion** before fixing leaks earlier in the funnel. If only 5% of visitors read your landing page through to the CTA, no checkout optimisation will save you.

Also: **Retention is part of the funnel.** A churn rate of 8%/month means LTV is unfixable unless you fix retention first.`,
  },
  {
    title: 'OKR vs KPI quick note',
    content: `# OKR vs KPI quick note

Easy to confuse, very different jobs.

**KPI** = a metric you track. Examples: MRR, NPS, time-to-first-response. They tell you the temperature.

**OKR** = a goal with measurable success. Example: O = "Make the onboarding experience world-class"; KR = "Median time to first 'aha' moment drops from 4 days to 1 day."

A good team has BOTH:
- KPIs as the always-on dashboard
- OKRs each quarter to point energy at things that need to change

If your OKR key result is just "MRR ↑ 10%", that's a KPI, not an OKR.`,
  },
];
