import {supabaseAdmin} from '@/lib/supabase-admin';
import {confirmedPurchase} from '@/lib/purchase-policy';
import {trackServerPurchase,type PurchaseDelivery} from '@/lib/server-analytics';
import {trackMetaConversion} from '@/lib/meta-capi';
import {validClientId} from './booking-attribution.mjs';

export async function auditWebpayPurchase(r: Parameters<typeof confirmedPurchase>[0] & {
  ga_client_id?: string; email?: string; metadata?: {measurement_consent?:string;ga_client_id?:string;ga_session_id?:number;analytics_test?:boolean}
}, revoked=false) {
  const sale=confirmedPurchase(r);
  const client=validClientId(r.ga_client_id || r.metadata?.ga_client_id);
  const base={reserva_id:r.id,transaction_id:r.id,valor:Number(r.total),monto_abonado:Number(r.monto_pagado),cliente_vinculado:Boolean(client)};
  const reason=!sale?'test_or_invalid_reservation':revoked || r.metadata?.measurement_consent!=='granted'?'consent_not_granted':
    process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production'?'non_production_deployment':null;
  await Promise.all((['ga4','meta'] as const).map(async destino=>{
    const excluded=reason || (destino==='ga4' && !client?'original_client_id_missing':null);
    // Only the winner of the unique (reservation,destination) insert may send.
    const {error}=await supabaseAdmin.from('analytics_entregas').insert({...base,destino,
      estado:excluded?'excluded':'pending',detalle:excluded || 'delivery_result_pending'});
    if (error) {
      if(error.code!=='23505') console.error('PURCHASE_AUDIT_INSERT_FAILED',{destino,reservaId:r.id});
      return;
    }
    if (excluded) return;
    let result: PurchaseDelivery;
    try {
      if (destino==='ga4') result=await trackServerPurchase({transaction_id:r.id,value:base.valor,currency:'CLP',client_id:client,session_id:r.metadata?.ga_session_id});
      else {
        const sent=await trackMetaConversion({transaction_id:r.id,value:base.valor,currency:'CLP',email:r.email});
        result=sent.success?{status:'http_accepted'}:{status:'failed',reason:'meta_delivery_unconfirmed'};
      }
    } catch {result={status:'failed',reason:'transport_error_or_timeout'};}
    const saved=await supabaseAdmin.from('analytics_entregas').update({estado:result.status,detalle:result.reason??null,
      actualizado_en:new Date().toISOString()}).eq('reserva_id',r.id).eq('destino',destino).eq('estado','pending');
    if(saved.error) console.error('PURCHASE_AUDIT_UPDATE_FAILED',{destino,reservaId:r.id});
  }));
}

/** A verified manual payment or recovered callback is kept for review only. */
export async function markDeliveryForReview(id:string,total:number,paid:number,reason:'verified_transfer'|'recovered_webpay') {
  if (!Number.isFinite(total) || total<=500 || !Number.isFinite(paid) || paid<=0 || paid>total) return;
  try {
    const {error}=await supabaseAdmin.from('analytics_entregas').upsert(['ga4','meta'].map(destino=>({
      reserva_id:id,destino,transaction_id:id,valor:total,monto_abonado:paid,estado:'pending',detalle:reason,
    })),{onConflict:'reserva_id,destino',ignoreDuplicates:true});
    if(error) console.warn('PURCHASE_REVIEW_RECORD_FAILED',{reservaId:id});
  } catch {console.warn('PURCHASE_REVIEW_RECORD_FAILED',{reservaId:id});}
}
