import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTicket,readTicket,bookingExposure} from '../../lib/home-experiment.ts';

test('home arms persist only with a valid ticket and consent, excluding staff and previews', () => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-key';
  const ticket = makeTicket();
  const cookie = 'treepod_portada_v1=' + ticket;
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
