import { cookies } from 'next/headers';

const COOKIE = 'pkb_uid';

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Resolve (and lazily create) the user id from a cookie.
 * Server-only — uses next/headers.
 */
export async function currentUserId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE)?.value;
  if (existing && /^u_[a-f0-9]{32}$/.test(existing)) return existing;

  const fresh = 'u_' + randomId();
  store.set(COOKIE, fresh, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365 * 2,
  });
  return fresh;
}
