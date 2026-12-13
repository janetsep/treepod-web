import * as attribution from '../../lib/booking-attribution.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {confirmedPurchase} from '../../lib/purchase-policy.ts';

// Execute real route handlers with in-memory substitutes only: never use network or credentials.
function route(name, rows, rpcResult={data:null,error:null}) {
  const calls=[], effects=[];
  const client={
    from(table){
      const result=rows.shift();
      if(!result) throw new Error(`Unexpected query: ${table}`);
      const chain={then(resolve){return Promise.resolve(result).then(resolve);}};
      for(const method of ['select','eq','is','maybeSingle','upsert','insert','update']) chain[method]=(...args)=>{calls.push([table,method,...args]);return chain;};
      return chain;
    },
    async rpc(...args){calls.push(['rpc',...args]);return rpcResult;},
  };
  const receipt={status:'AUTHORIZED',response_code:0,amount:100,buy_order:'order',session_id:'order'};
  const provider={status:async()=>receipt,create:async()=>({token:'synthetic_created_token',url:'https://webpay3g.transbank.cl/pay'})};
  const mockEffect=async()=>{effects.push('called');};
  const mocks={
    'next/server':{NextResponse:{json:Response.json,redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}},
    '@/lib/supabase-admin':{supabaseAdmin:client},
    '@/lib/webpay-provider':{createWebpayProvider:()=>provider,resolveWebpayReturn:async()=>receipt,webpayApproved:r=>r.status==='AUTHORIZED'&&r.response_code===0},
    '@/services/NotificationService':{NotificationService:{sendWelcomeEmail:mockEffect,syncReservaToCalendar:mockEffect}},
    '@/lib/purchase-policy':{confirmedPurchase},
    '@/lib/booking-attribution.mjs':attribution,
    './booking-attribution.mjs':attribution,
    '@/lib/server-analytics':{trackServerPurchase:async()=>{effects.push('ga4');return {status:'http_accepted'};}},
    '@/lib/meta-capi':{trackMetaConversion:async()=>{effects.push('meta');return {status:'http_accepted'}}},
    '@/lib/track-conversion':{recordConversion:mockEffect,extractClientInfo:()=>({})},
    '@/lib/google-ads-outbox':{queueGoogleAdsConversion:async(b)=>{effects.push('google_ads:'+b.total+':'+b.monto_pagado);return 'queued';}},
  };
  const delivery={};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../../lib/purchase-delivery.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:delivery,require:k=>mocks[k],console,process:{env:{NODE_ENV:'production'}}});
  mocks['@/lib/purchase-delivery'] = delivery;
  const code=ts.transpileModule(readFileSync(new URL(`../../app/api/pagos/webpay/${name}/route.ts`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:key=>{if(!(key in mocks))throw new Error(`Unexpected module ${key}`);return mocks[key];},URL,Response,crypto,process:{env:{NODE_ENV:'production'}},console:{log(){},warn(){},error(){}}});
  return {handler:exports,calls,effects,provider};
}
const id='11111111-1111-4111-8111-111111111111';
const reservation={id,total:200,estado:'pendiente_pago',monto_pagado:0,payment_intent_id:null};
test('callback never uses user-supplied reservation id or reports success on persistence failure',async()=>{
  const r=route('retorno',[{data:{reserva_id:id}},{data:reservation}],{data:null,error:{message:'synthetic write failure'}});
  const response=await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123&reserva_id=untrusted'));
  assert.equal(response.headers.get('location'),'https://domostreepod.cl/pago-en-revision');
  assert.equal(r.effects.length,0);
  assert.equal(r.calls.some(call=>call.includes('untrusted')),false);
});
test('duplicate registered callback redirects successfully without repeated side effects',async()=>{
  const r=route('retorno',[{data:{reserva_id:id}},{data:reservation},{data:[]}],{data:{status:'registered',repetido:true,monto:100,total:200}});
  const response=await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  assert.equal(new URL(response.headers.get('location')).searchParams.get('status'),'SUCCESS');
  assert.equal(r.effects.length,0);
});
test('unknown callback token fails closed without confirmation RPC',async()=>{
  const r=route('retorno',[{data:null},{data:null}]);
  const response=await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  assert.match(response.headers.get('location'),/pago-en-revision$/);
  assert.equal(r.calls.some(c=>c[0]==='rpc'),false);
});
test('create does not disclose other reservations and never returns an unbound token',async()=>{
  const absent=route('crear',[{data:null}]);
  const req=()=>new Request('https://domostreepod.cl/api/pagos/webpay/crear',{method:'POST',body:JSON.stringify({reservaId:id})});
  const missing=await absent.handler.POST(req());
  assert.equal(missing.status,404);assert.deepEqual(await missing.json(),{error:'Reserva no encontrada'});
  const unbound=route('crear',[{data:reservation}],{error:{message:'synthetic CAS failure'}});
  const failed=await unbound.handler.POST(req());
  const body=await failed.json();
  assert.equal(failed.status,409);assert.equal(body.review,true);assert.equal(body.token,undefined);
});

test('confirmed first callback audits delivery without changing the payment redirect',async()=>{
  const r=route('retorno',[{data:{reserva_id:id}},{data:{...reservation,total:145000,ga_client_id:"123.456",metadata:{measurement_consent:"granted"}}},{data:[]},{error:null},{error:null},{error:null},{error:null}],
    {data:{status:'registered',repetido:false,monto:72500,total:145000}});
  const response=await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123',{headers:{cookie:'treepod_medicion_v1=allow'}}));
  assert.equal(new URL(response.headers.get('location')).searchParams.get('status'),'SUCCESS');
  assert.equal(r.effects.filter(e=>e==='ga4').length,1);
  const audit=r.calls.find(c=>c[0]==='analytics_entregas'&&c[1]==='insert')[2];
  assert.equal(audit.estado,'pending');
  assert(r.calls.some(c=>c[0]==='analytics_entregas' && c[1]==='update' && c[2].estado==='http_accepted'));
  assert.equal(audit.valor,145000);
  assert.equal(audit.monto_abonado,72500);
});
test('replaying the same paid Webpay return by GET and POST sends Meta only once', async () => {
  const paid = {data:{...reservation,total:570000,metadata:{measurement_consent:'granted'}}};
  const lookup = () => [{data:{reserva_id:id}}, paid, {data:[]}];
  const rpc = {data:{status:'registered', repetido:false, monto:285000, total:570000}};
  const r = route('retorno', [...lookup(), {error:null}, {error:null}, {error:null}, ...lookup(), ...lookup()], rpc);
  const url = 'https://domostreepod.cl/api/pagos/webpay/retorno';
  const token = 'qa_webpay_token_123';
  const headers = {cookie:'treepod_medicion_v1=allow','user-agent':'SyntheticBrowser/1.0'};
  for (const method of ['GET','POST','GET']) {
    const request = method==='GET' ? new Request(url+'?token_ws='+token,{headers})
      : new Request(url,{method, headers, body:new URLSearchParams({token_ws:token})});
    const response = await r.handler[method](request);
    assert.equal(new URL(response.headers.get('location')).searchParams.get('status'),'SUCCESS');
    rpc.data.repetido = true;
  }
  assert.equal(r.effects.filter(e => e==='meta').length, 1);
  assert.equal(r.calls.filter(c => c[0]==='analytics_entregas' && c[1]==='insert' && c[2].destino==='meta').length, 1);
});

test('test callback is excluded from GA4 while the authorized payment still succeeds',async()=>{
  const r=route('retorno',[{data:{reserva_id:id}},{data:{...reservation,total:500}},{data:[]},{error:null},{error:null},{error:null},{error:null}],
    {data:{status:'registered',repetido:false,monto:250,total:500}});
  const response=await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  assert.equal(new URL(response.headers.get('location')).searchParams.get('status'),'SUCCESS');
  assert.equal(r.effects.filter(e=>e==='ga4').length,0);
  const audit=r.calls.find(c=>c[0]==='analytics_entregas'&&c[1]==='insert')[2];
  assert.equal(audit.estado,'excluded');
});

test('missing consent or original visitor is visible per destination without blocking the receipt',async()=>{
 for(const [consent,idValue,reason,meta,cookie='allow'] of [['granted',null,'original_client_id_missing',1],['denied','100.200','consent_not_granted',0],['unknown',null,'consent_not_granted',0],['granted','100.200','consent_not_granted',0,'deny'],['granted','100.200','consent_not_granted',0,'']]){
   const rows=[{data:{reserva_id:id}},{data:{...reservation,total:570000,metadata:{measurement_consent:consent},ga_client_id:idValue}},{data:[]},{error:null},{error:null},{error:null}];
   const r=route('retorno',rows,{data:{status:'registered',repetido:false,monto:285000,total:570000}});
   const res=await r.handler.POST(new Request('https://domostreepod.cl/api/pagos/webpay/retorno',{method:'POST',headers:cookie?{cookie:'treepod_medicion_v1='+cookie}:{},body:new URLSearchParams({token_ws:'synthetic_token_123'})}));
   assert.equal(new URL(res.headers.get('location')).searchParams.get('status'),'SUCCESS');
   const audit=r.calls.find(c=>c[0]==='analytics_entregas'&&c[1]==='insert'&&c[2].destino==='ga4')[2];
   assert.equal(audit.detalle,reason);assert.equal(audit.transaction_id,id);
   assert.equal(r.effects.filter(e=>e==='ga4').length,0);assert.equal(r.effects.filter(e=>e==='meta').length,meta);
 }
});
test('an existing per-destination claim prevents a second external dispatch',async()=>{
 const rows=[{data:{reserva_id:id}},{data:{...reservation,total:570000,metadata:{measurement_consent:'granted'},ga_client_id:'100.200'}},{data:[]},{error:{code:'23505'}},{error:{code:'23505'}}];
 const r=route('retorno',rows,{data:{status:'registered',repetido:false,monto:285000,total:570000}});
 await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
 assert.equal(r.effects.filter(e=>['meta','ga4'].includes(e)).length,0);
});
test('a paid booking from a Google Ads click is queued once for Google Ads with the full sale value',async()=>{
  const ad={data:{...reservation,total:570000,gclid:'AbCdEfGhIj12345',metadata:{measurement_consent:'granted'}}};
  const rpc={data:{status:'registered',repetido:false,monto:285000,total:570000}};
  const r=route('retorno',[{data:{reserva_id:id}},ad,{data:[]},{error:null},{error:null},{error:null},{data:{reserva_id:id}},ad,{data:[]}],rpc);
  await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  rpc.data.repetido=true;
  await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  assert.deepEqual(r.effects.filter(e=>e.startsWith('google_ads')),['google_ads:570000:285000']);
});
test('a paid booking without an ad click is not sent to Google Ads',async()=>{
  const r=route('retorno',[{data:{reserva_id:id}},{data:{...reservation,total:570000,metadata:{measurement_consent:'granted'}}},{data:[]},{error:null},{error:null},{error:null}],
    {data:{status:'registered',repetido:false,monto:285000,total:570000}});
  await r.handler.GET(new Request('https://domostreepod.cl/api/pagos/webpay/retorno?token_ws=synthetic_token_123'));
  assert.equal(r.effects.filter(e=>e.startsWith('google_ads')).length,0);
});
