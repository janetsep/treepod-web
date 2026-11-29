import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { consentFrom } from './booking-attribution.mjs';

export const cookieName = 'treepod_portada_v1';
export const lifetime = 30 * 86400;

function signature(payload: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Experiment signing unavailable');
  return createHmac('sha256', secret).update('home-film-v1:' + payload).digest('base64url');
}

export function makeTicket() {
  const id = randomUUID();
  const payload = id + '.' + Math.floor(Date.now() / 1000);
  return payload + '.' + signature(payload);
}

export function readTicket(value?: string) {
  if (!value || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.\d{10}\.[\w-]{43}$/.test(value)) return null;
  const [id, timestamp, mac] = value.split('.');
  const age = Date.now() / 1000 - Number(timestamp);
  if (age < 0 || age >= lifetime || !timingSafeEqual(Buffer.from(mac), Buffer.from(signature(id + '.' + timestamp)))) return null;
  const variant: 'A' | 'B' = parseInt(id[0], 16) % 2 === 0 ? 'A' : 'B';
  return { id, variant };
}

export function bookingExposure(cookie: string, traffic?: string) {
  if (consentFrom(cookie) !== 'granted' || (traffic && traffic !== 'guest') || /(?:^|;\s*)sb-[^=]+-auth-token(?:\.|=)/.test(cookie)) return null;
  const raw = cookie.split(/;\s*/).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  return readTicket(raw);
}
