import {beforeEach,afterEach} from 'node:test';
beforeEach(()=>{globalThis.document={cookie:'treepod_medicion_v1=allow'};});
afterEach(()=>{delete globalThis.document;});
import assert from 'node:assert/strict';
import test from 'node:test';
import {bookingTraffic, trackEvent} from '../../app/lib/analytics.ts';

test('guest WhatsApp click keeps its own event; staff and preview steps stay local', () => {
  const store = new Map();
  const diagnostics = [];
  globalThis.window = {
    location: new URL('https://domostreepod.cl/disponibilidad'),
    sessionStorage: {setItem:(key,value) => store.set(key,value), getItem:key => store.get(key)},
    dispatchEvent: e => diagnostics.push(e.detail), dataLayer: [],
  };
  try {
    assert.equal(bookingTraffic(), 'guest');
    trackEvent('click_whatsapp_reserva');
    assert.deepEqual(window.dataLayer.map(x=>x.event), ['click_whatsapp_reserva']);
    window.location.pathname = '/admin/embudo';
    assert.equal(bookingTraffic(), 'admin');
    window.location.pathname = '/disponibilidad';
    trackEvent('click_reservar');
    assert.deepEqual(diagnostics,[{event:'click_reservar',traffic:'admin'}]);
    window.location = new URL('http://127.0.0.1:3519/');
    trackEvent('booking_dates_completed');
    assert.equal(diagnostics.at(-1).traffic,'test');
    assert.equal(window.dataLayer.length,1);
  } finally { delete globalThis.window; }
});

import {arrivalSearch} from '../../lib/booking-attribution.mjs';
test('an ad click from the first page survives a later consent on another page', () => {
  assert.equal(arrivalSearch('', '?gclid=Abc_123'), '?gclid=Abc_123');
  assert.equal(arrivalSearch('?page=2', '?gclid=Abc_123'), '?gclid=Abc_123');
  assert.equal(arrivalSearch('?gclid=New_1', '?gclid=Old_1'), '?gclid=New_1');
  assert.equal(arrivalSearch('?page=2', null), '?page=2');
  assert.equal(arrivalSearch('?gclid=bad<x>', null), '?gclid=bad<x>');
});
