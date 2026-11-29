import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTicket,readTicket,bookingExposure} from '../../lib/home-experiment.ts';

test('home arms persist only with a valid ticket and consent, excluding staff and previews', () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key';
  const ticket = makeTicket();
  const cookie = 'treepod_portada_v3=' + ticket;
  const grant = 'treepod_medicion_v1=allow; ' + cookie;
  assert.deepEqual(bookingExposure(grant, 'guest'), readTicket(ticket));
  assert.match(readTicket(ticket).variant, /^[AB]$/);
  assert.equal(bookingExposure(cookie), null);
  assert.equal(bookingExposure('treepod_medicion_v1=deny; '+cookie), null);
  assert.equal(bookingExposure(grant, 'test'), null);
  assert.equal(bookingExposure(grant+'; sb-example-auth-token.0=fixture'), null);
  assert.equal(readTicket(ticket.slice(0,-1)+(ticket.endsWith('x')?'y':'x')),null);
  const now = Date.now;
  try {
    Date.now = () => now() + 31*86400000;
    assert.equal(readTicket(ticket),null);
  } finally { Date.now = now; }
});

test('the previous cut keeps late payments, the new cut starts its own cohort in the same arm', async () => {
  const {createHmac, randomUUID} = await import('node:crypto');
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key';
  const payload = randomUUID() + '.' + Math.floor(Date.now()/1000);
  const old = payload + '.' + createHmac('sha256','fixture-key').update('home-film-v1:'+payload).digest('base64url');
  const first = readTicket(old, 1);
  const current = makeTicket(first.variant);
  const cookie = 'treepod_medicion_v1=allow; treepod_portada_v1='+old;
  const both = cookie+'; treepod_portada_v3='+current;
  assert.equal(bookingExposure(cookie).edicion,1);
  assert.equal(bookingExposure(cookie, 'guest', 2),null);
  assert.equal(bookingExposure(both, 'guest', 1).id,first.id);
  assert.equal(bookingExposure(both).edicion,3);
  assert.equal(bookingExposure(both).variant,first.variant);
  assert.notEqual(bookingExposure(both).id,first.id);
  const middle = payload + '.' + createHmac('sha256','fixture-key').update('home-film-v2:'+payload).digest('base64url');
  const oldAndMiddle = cookie+'; treepod_portada_v2='+middle;
  assert.equal(bookingExposure(oldAndMiddle).edicion,2);
  assert.equal(bookingExposure(oldAndMiddle, 'guest', 3),null);
  assert.equal(bookingExposure(both+'; treepod_portada_v2='+middle).edicion,3);
  assert.equal(readTicket(old),null);
  assert.equal(readTicket(current,1),null);
});
