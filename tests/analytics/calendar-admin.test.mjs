import test from 'node:test';
import assert from 'node:assert/strict';
import {occupiesCalendar} from '../../lib/calendar-occupancy.ts';
import {reservationRetries} from '../../lib/reservation-retries.ts';
const now=Date.parse('2026-11-29T15:05:00Z');
const stay={email:'guest@example.invalid',adultos:2,fecha_inicio:'2026-12-07',fecha_fin:'2026-12-13',total:570000,fuente:'WEB_NEW_PRICING'};
const rows=['11:49','11:56','11:59','12:01'].map((t,i)=>({...stay,id:String(i),created_at:'2026-11-29T'+t+':00-03:00',estado:i===3?'pagado':'expirada',monto_pagado:i===3?285000:0,webpay_intentos:[{estado:i===3?'registrado':'rechazado'}]}));
test('six nights, one paid dome, three expired attempts in the same inbox',()=>{
 assert.equal(rows.filter(r=>occupiesCalendar(r,now)).length,1);
 assert.deepEqual(reservationRetries(rows).children.get('3').map(r=>r.id),['0','1','2']);
 for(const estado of ['pendiente','bloqueado','pending_transfer_confirmation']) assert(occupiesCalendar({estado},now));
 assert(!occupiesCalendar({estado:'pendiente_pago',email:'test',expires_at:new Date(now).toISOString()},now));
 assert(occupiesCalendar({estado:'pendiente_pago',email:'test',expires_at:new Date(now+1).toISOString()},now));
 assert.equal(reservationRetries([...rows,{...rows[3],id:'other'}]).nested.size,0);
});
