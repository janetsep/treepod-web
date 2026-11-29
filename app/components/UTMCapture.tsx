'use client';
import {useEffect} from 'react';
import {useSearchParams} from 'next/navigation';
import {campaignFields,measurementAllowed} from '../../lib/booking-attribution.mjs';
import {captureGaIdentity} from '../lib/analytics';

export interface UTMParams {utm_source?:string;utm_medium?:string;utm_campaign?:string;utm_content?:string;utm_term?:string;gclid?:string;fbclid?:string}
const key='treepod_campaign_v1';
function read():{fields?:UTMParams;landing?:string;clickAt?:string} {
  if (!measurementAllowed()) return {};
  try {const row=JSON.parse(localStorage.getItem(key)||'null');return row?.until>Date.now()?row:{};} catch {return {};}
}
export function getStoredUTMs():UTMParams & {click_id_captured_at?:string} {
  const row=read();
  return {...row.fields,...(row.clickAt?{click_id_captured_at:row.clickAt}:{})};
}
export function getStoredLandingPage() {return read().landing || null;}
export default function UTMCapture() {
  const search=useSearchParams();
  useEffect(()=>{
    function capture() {
      if (!measurementAllowed() || location.pathname.startsWith('/admin')) return;
      const current=read();
      const fields:UTMParams=campaignFields(Object.fromEntries(new URLSearchParams(location.search)));
      // Keep a tagged arrival together; an untagged navigation preserves it.
      // The quote's own return link is navigation within this journey.
      const internalQuote=fields.utm_source==='cotizacion' && fields.utm_medium==='email' && !fields.gclid && !fields.fbclid;
      if (!current.landing || (Object.keys(fields).length && !(internalQuote && Object.keys(current.fields||{}).length))) {
        const sameClick = (fields.gclid || fields.fbclid) && fields.gclid===current.fields?.gclid && fields.fbclid===current.fields?.fbclid;
        const clickAt = fields.gclid || fields.fbclid ? (sameClick && current.clickAt || new Date().toISOString()) : undefined;
        try {localStorage.setItem(key,JSON.stringify({landing:location.pathname, fields,clickAt,until:Date.now()+30*86400000}));} catch {}
      }
      void captureGaIdentity();
    }
    capture();window.addEventListener('treepod:consent',capture);return ()=>window.removeEventListener('treepod:consent',capture);
  },[search]);
  return null;
}
