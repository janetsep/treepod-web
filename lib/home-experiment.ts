import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { consentFrom } from './booking-attribution.mjs';

export const cookieName = 'treepod_portada_v2';
export const previousCookieName = 'treepod_portada_v1';
type Edition = 1 | 2;
export const lifetime = 30 * 86400;

function signature(payload: string, edition: Edition) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Experiment signing unavailable');
  return createHmac('sha256', secret).update('home-film-v' + edition + ':' + payload).digest('base64url');
}

export function makeTicket(previousArm?: 'A' | 'B') {
  let id = randomUUID();
  while (previousArm && armFor(id) !== previousArm) id = randomUUID();
  const payload = id + '.' + Math.floor(Date.now() / 1000);
  return payload + '.' + signature(payload, 2);
}

function armFor(id: string): 'A' | 'B' {
  return parseInt(id[0], 16) % 2 === 0 ? 'A' : 'B';
}

export function readTicket(value?: string, edition: Edition = 2) {
  if (!value || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.\d{10}\.[\w-]{43}$/.test(value)) return null;
  const [id, timestamp, mac] = value.split('.');
  const age = Date.now() / 1000 - Number(timestamp);
  if (age < 0 || age >= lifetime || !timingSafeEqual(Buffer.from(mac), Buffer.from(signature(id + '.' + timestamp, edition)))) return null;
  return { id, variant: armFor(id), edicion: edition };
}

export function bookingExposure(cookie: string, traffic?: string, edition?: Edition) {
  if (consentFrom(cookie) !== 'granted' || (traffic && traffic !== 'guest') || /(?:^|;\s*)sb-[^=]+-auth-token(?:\.|=)/.test(cookie)) return null;
  const cookies = cookie.split(/;\s*/);
  const value = (name: string) => cookies.find(s => s.startsWith(name + '='))?.slice(name.length + 1);
  if (edition === 1) return readTicket(value(previousCookieName), 1);
  const current = readTicket(value(cookieName));
  return current || (edition === 2 ? null : readTicket(value(previousCookieName), 1));
}
