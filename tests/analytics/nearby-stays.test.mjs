import assert from 'node:assert/strict';
import test from 'node:test';
import {freeDomes, nearbyStays} from '../../lib/nearby-stays.ts';

test('requires one dome throughout, permits turnover and keeps length at month boundary', () => {
  const stock = [{id:'a',nombre:'A'},{id:'b',nombre:'B'}];
  const rows = [
    {domo_id:'a',fecha_inicio:'2026-11-30',fecha_fin:'2026-12-01'},
    {domo_id:'b',fecha_inicio:'2026-12-01',fecha_fin:'2026-12-02'},
  ];
  const stay = {entrada:'2026-11-30',salida:'2026-12-02'};
  assert.equal(freeDomes(stock, rows, stay).length,0);
  const options = nearbyStays(stay, '2026-11-30', stock, rows);
  assert.deepEqual(options[0], {entrada:'2026-12-01',salida:'2026-12-03'});
  for (const option of options) {
    assert.ok(option.entrada >= '2026-11-30' && freeDomes(stock,rows,option).length);
    assert.equal(Date.parse(option.salida)-Date.parse(option.entrada), 2*86400000);
  }
});
