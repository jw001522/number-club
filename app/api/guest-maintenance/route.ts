import { env } from 'cloudflare:workers';
import { expireGuests, hashToken, releaseOtherNames } from '../../../lib/guest-account';

const respond = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function matchesKey(provided: string, secret: string) {
  const [a, b] = await Promise.all([hashToken(provided), hashToken(secret)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function POST(request: Request) {
  if (!env.DB) return respond({ ok: false }, 503);
  try {
    const key = request.headers.get('x-number-club-maintenance-key');
    if (key === null) return respond({ ok: true, expired: await expireGuests(env.DB) });
    if (!env.GUEST_RELEASE_KEY || !env.GUEST_KEEP_NICKNAME || !await matchesKey(key, env.GUEST_RELEASE_KEY)) {
      return respond({ ok: false }, 403);
    }
    const released = await releaseOtherNames(env.DB, env.GUEST_KEEP_NICKNAME);
    return released === null ? respond({ ok: false, reason: 'keeper-not-found' }, 409) : respond({ ok: true, released });
  } catch (error) {
    console.error('Guest maintenance failed', error instanceof Error ? error.message : 'unknown');
    return respond({ ok: false }, 503);
  }
}
