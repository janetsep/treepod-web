import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {trackMetaConversion} from '../../lib/meta-capi.ts';

test('one consented Webpay deposit produces a single Meta event with the reservation ID', async t => {
  const saved = {...process.env};
  t.after(() => {
    for (const k of ['NEXT_PUBLIC_PIXEL_ID', 'META_CONVERSIONS_API_TOKEN']) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  });
  process.env.NEXT_PUBLIC_PIXEL_ID = '12345';
  process.env.META_CONVERSIONS_API_TOKEN = 'test-only';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({url, options});
    return Response.json({events_received: 1});
  });
  const sale = {transaction_id: 'synthetic-reservation', value: 570000, paymentAmount: 285000,
    currency: 'CLP', email: ' QA@example.invalid ', userAgent: 'SyntheticBrowser/1.0'};
  assert.deepEqual(await trackMetaConversion(sale), {status:'http_accepted'});
  assert.equal(calls.length, 1);
  const {data} = JSON.parse(calls[0].options.body);
  assert.equal(data.length, 1);
  assert.equal(data[0].event_name, 'Purchase');
  assert.equal(data[0].event_id, sale.transaction_id);
  assert.equal(data[0].action_source, 'website');
  assert.equal(data[0].custom_data.value, 570000);
  assert.equal(data[0].custom_data.payment_amount, 285000);
  assert.deepEqual(data[0].user_data.em, [createHash('sha256').update('qa@example.invalid').digest('hex')]);
  assert.equal(data[0].event_source_url, 'https://domostreepod.cl/confirmacion');
  assert.equal((await trackMetaConversion({...sale,userAgent:null})).status, 'excluded');
  process.env.META_CONVERSIONS_API_TOKEN = '';
  assert.equal((await trackMetaConversion(sale)).status, 'missing_configuration');
  assert.equal(calls.length, 1);
});
