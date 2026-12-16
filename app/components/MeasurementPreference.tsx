'use client';
import { editions, editionCookie } from '@/lib/home-editions.mjs';
import {useEffect, useState} from 'react';
import {usePathname} from 'next/navigation';
import Script from 'next/script';
import {bookingTraffic} from '../lib/analytics';
import {consentFrom, preferenceCookie} from '../../lib/booking-attribution.mjs';

export default function MeasurementPreference() {
  const path = usePathname();
  const [choice,setChoice] = useState('unknown');
  const [edit,setEdit] = useState(false);
  const [ready,setReady] = useState(false);
  useEffect(()=>{try {setEdit(false);setChoice(consentFrom(document.cookie));} catch {setChoice('denied');} setReady(true);},[path]);
  useEffect(() => {
    function refresh() {
      const saved = consentFrom(document.cookie);
      if (choice === 'granted' && saved !== 'granted') location.reload();
      else setChoice(saved);
    }
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('treepod:privacy');
    channel?.addEventListener('message', refresh);
    window.addEventListener('focus', refresh);
    return () => { channel?.close(); window.removeEventListener('focus', refresh); };
  }, [choice]);
  function choose(allow:boolean) {
    try {document.cookie = preferenceCookie+'='+(allow?'allow':'deny')+'; Path=/; Max-Age=15552000'+(location.protocol==='https:'?'; SameSite=None; Secure':'; SameSite=Lax');} catch {setChoice('denied');setEdit(false);return;}
    if (!allow) {
      for (const name of editions.map(editionCookie)) {
        const ticket = document.cookie.split(/;\s*/).find(c => c.startsWith(name+'='))?.split('=')[1];
        if (ticket) {
          void fetch('/api/portada/visita', {method:'DELETE', body:ticket, keepalive:true}).catch(() => {});
          document.cookie = name+'=; Path=/; Max-Age=0';
        }
      }
      // Remove first-party vendor IDs for both host-only and domain cookies.
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.trim().split('=')[0];
        if (!/^(_ga(?:_|$)|_gid$|_gat(?:_|$)|_gcl_|_fb[pc]$|_cl(?:ck|sk)$)/.test(name)) continue;
        for (const domain of ['', '; Domain='+location.hostname, '; Domain=domostreepod.cl']) {
          document.cookie = name+'=; Path=/; Max-Age=0'+domain;
        }
      }
      try {localStorage.removeItem('treepod_campaign_v1');localStorage.removeItem('treepod_utms');localStorage.removeItem('treepod_landing_page');sessionStorage.removeItem('treepod_ga_client_v1');} catch {}
    }
    const saved=consentFrom(document.cookie);
    setChoice(saved==='unknown'?'denied':saved);setEdit(false);
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('treepod:privacy');
      channel.postMessage('changed');
      channel.close();
    }
    window.dispatchEvent(new Event('treepod:consent'));
    if (!allow && choice==='granted') location.reload();
  }
  // Only the payment callback can report a purchase. Old receipt links may carry payment details.
  const isReceipt = /^\/confirmacion\/?$/.test(path ?? '');
  const enabled=choice==='granted' && !isReceipt && bookingTraffic()==='guest';
  return <>
    {enabled && <Script id="treepod-measurement-tags" strategy="afterInteractive">{`
      window.dataLayer=window.dataLayer||[];
      window.gtag=window.gtag||function(){dataLayer.push(arguments)};
      gtag('consent','default',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'granted',ad_personalization:'denied'});
      window.dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});
      var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=GTM-KFDWNCT';document.head.appendChild(s);
      if(!window.fbq){var q=window.fbq=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};q.queue=[];q.version='2.0';q.loaded=true;window._fbq=q;
        var f=document.createElement('script');f.async=true;f.src='https://connect.facebook.net/en_US/fbevents.js';document.head.appendChild(f);fbq('init','2854221251389085');fbq('track','PageView');}
    `}</Script>}
    {/* Celular: franja compacta arriba, para no tapar el formulario ni las barras de pago fijas abajo. */}
    {ready && choice==='unknown' && !path?.startsWith('/admin') && <aside aria-label="Medición opcional"
      className="fixed inset-x-0 top-0 z-[110] border-b border-stone-200 bg-white px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] text-xs text-stone-800 shadow-md lg:inset-x-3 lg:top-auto lg:bottom-3 lg:z-[70] lg:mx-auto lg:mb-[env(safe-area-inset-bottom)] lg:max-w-xl lg:rounded-lg lg:border lg:p-4 lg:text-sm lg:shadow-lg">
      <p>¿Nos permites medir cómo llegaste y si reservaste? Usamos Google Analytics, Google Ads, Clarity y Meta. Para medir compras en Meta compartimos una huella de tu correo.</p>
      <p className="mt-1 text-stone-600">Puedes reservar con cualquiera de las dos opciones y cambiarla después en «Preferencias de privacidad», al pie de la página. <a href="/privacidad" className="underline underline-offset-2 lg:hidden">Más información</a></p>
      <div className="mt-2 grid grid-cols-2 gap-2 lg:mt-3 lg:gap-3">
        <button type="button" onClick={()=>choose(true)} className="rounded border border-stone-400 px-2 py-1.5 font-medium lg:px-3 lg:py-2">Permitir medición</button>
        <button type="button" onClick={()=>choose(false)} className="rounded border border-stone-400 px-2 py-1.5 font-medium lg:px-3 lg:py-2">Continuar sin medir</button>
      </div>
      <a href="/privacidad" className="mt-2 hidden text-xs underline underline-offset-2 lg:inline-block">Más información</a>
    </aside>}
    <div className="self-start text-sm text-white/80">
      <button type="button" aria-expanded={edit} aria-controls="privacy-options"
        className="underline underline-offset-2" onClick={()=>setEdit(!edit)}>Preferencias de privacidad</button>
      {edit && <section id="privacy-options" aria-label="Preferencias de privacidad" className="mt-3 max-w-xl space-y-3 rounded border border-white/25 p-4">
        <p>Medición {choice==='granted'?'activada':'desactivada'}. Puedes reservar con cualquiera de las dos opciones.</p>
        <p>Si la permites, usamos Google Analytics, Google Ads, Clarity y Meta para medir visitas y reservas. Para medir compras en Meta compartimos una huella de tu correo.</p>
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={()=>choose(true)} className="underline">Permitir medición</button>
          <button type="button" onClick={()=>choose(false)} className="underline">{choice==='granted'?'Retirar permiso':'Continuar sin medir'}</button>
          <button type="button" onClick={()=>setEdit(false)} className="underline">Cerrar</button>
        </div>
      </section>}
    </div>
  </>;
}
