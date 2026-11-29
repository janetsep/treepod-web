import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as attribution from '../../lib/booking-attribution.mjs';
function load(file,mocks,globals={}) {
  const code=ts.transpileModule(fs.readFileSync(new URL('../../'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:k=>{assert(k in mocks,k);return mocks[k]},Response,Date,URL,Intl,console,process:{env:{}},...globals});
  return exports;
}
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', operation='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('registered transfers and retries keep one review per destination and make no external request',async()=>{
  const rows=new Map();
  let confirmed=false;
  const client={rpc:async()=>{const repetido=confirmed;confirmed=true;return {data:{saldo:285000,monto_pagado:285000,repetido}}},from(table){
    if(table==='reservas')return {select(){return this},eq(){return this},single:async()=>({data:null})};
    assert.equal(table,'analytics_entregas');
    return {upsert(items,opts){assert.equal(opts.ignoreDuplicates,true);for(const item of items) rows.set(item.reserva_id+item.destino,item);return {error:null}}};
  }};
  const common={'@/lib/supabase-admin':{supabaseAdmin:client},'next/server':{NextResponse:{json:Response.json}},'@/services/NotificationService':{},'@/lib/admin-auth':{getVerifiedAdmin:()=>({rol:'admin'})}};
  const helper=load('lib/purchase-delivery.ts',{...common,'@/lib/purchase-policy':{},'@/lib/server-analytics':{},'@/lib/meta-capi':{},'./booking-attribution.mjs':attribution});
  const {POST}=load('app/api/admin/reservas/registrar-pago/route.ts',{...common,'@/lib/purchase-delivery':helper});
  for(let i=0;i<2;i++)assert.equal((await POST(new Request('http://localhost',{method:'POST',body:JSON.stringify({reservaId:id,operacionId:operation,metodo:'transferencia',monto:285000})}))).status,200);
  assert.equal(rows.size,2);
  for(const item of rows.values()){assert.equal(item.detalle,'verified_transfer');assert.equal(item.estado,'pending');assert.equal(item.valor,570000);}
});
test('quotation retains permitted source only and returns a booking link without personal or click IDs',async()=>{
  for(const choice of ['allow','deny']){
    const writes=[],emails=[];
    const client={from(){const q={select(){return q},eq(){return q},gte(){return q},limit(){return q},maybeSingle:async()=>({data:null}),insert:async o=>{writes.push(o);return {error:null}}};return q}};
    const {POST}=load('app/api/cotizacion/enviar/route.ts',{'@/lib/supabase-admin':{supabaseAdmin:client},'@/lib/booking-attribution.mjs':attribution,
      '@/lib/rate-limit':{rateLimit:()=>true,clientIp:()=>'fixture'},'next/server':{NextResponse:{json:Response.json}},
      resend:{Resend:class {emails={send:async o=>{emails.push(o);return {data:{id:'fixture'}}}}}}},
      {fetch:async()=>Response.json({total:570000}),process:{env:{RESEND_API_KEY:'fixture'}}});
    const response=await POST(new Request('http://localhost',{method:'POST',headers:{cookie:'treepod_medicion_v1='+choice},body:JSON.stringify({email:'guest@example.invalid',fecha_inicio:'2099-12-07',fecha_fin:'2099-12-13',adultos:2,gclid:'synthetic-click',utm_source:'spring',landing_page:'/?email=private'})}));
    assert.equal(response.status,200);assert.equal(writes.length,1);assert.equal(writes[0].landing_page,null);
    assert.equal(writes[0].gclid,choice==='allow'?'synthetic-click':null);
    assert.equal(emails.length,1);assert(!emails[0].html.includes('synthetic-click'));
  }
});
