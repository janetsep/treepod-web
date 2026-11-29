import test from 'node:test';
import assert from 'node:assert/strict';
import {captureGaIdentity} from '../../app/lib/analytics.ts';
test('checkout recovers original tag ID without _ga, preserves it on navigation and stops on refusal',async()=>{
  const store=new Map(), storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  globalThis.sessionStorage=storage;
  globalThis.document={cookie:'treepod_medicion_v1=allow'};
  const env=process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID='G-TEST';
  globalThis.window={location:new URL('https://domostreepod.cl/disponibilidad'),sessionStorage:storage,gtag:(_c,_id,key,cb)=>cb(key==='client_id'?'100.200':321)};
  try {
    assert.deepEqual(await captureGaIdentity(),{ga_client_id:'100.200',ga_session_id:321});
    window.gtag=(_c,_id,_key,cb)=>cb(undefined);
    assert.deepEqual(await captureGaIdentity(),{ga_client_id:'100.200',ga_session_id:undefined});
    document.cookie='treepod_medicion_v1=deny; _ga=GA1.1.333.444';
    assert.deepEqual(await captureGaIdentity(),{});
  } finally {delete globalThis.window;delete globalThis.document;delete globalThis.sessionStorage;
    if(env===undefined)delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;else process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID=env;}
});
