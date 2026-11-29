'use client';
import {useEffect, useState} from 'react';
import {usePathname} from 'next/navigation';
import Script from 'next/script';
import {bookingTraffic} from '../lib/analytics';
import {consentFrom, preferenceCookie} from '../../lib/booking-attribution.mjs';

export default function MeasurementPreference() {
  const path = usePathname();
  const [choice,setChoice] = useState('');
  const [edit,setEdit] = useState(false);
  useEffect(()=>{try {setChoice(consentFrom(document.cookie));} catch {setChoice('denied');}},[path]);
  if (!choice || path.startsWith('/admin')) return null;
  function choose(allow:boolean) {
    try {document.cookie = preferenceCookie+'='+(allow?'allow':'deny')+'; Path=/; SameSite=Lax; Max-Age=15552000'+(location.protocol==='https:'?'; Secure':'');} catch {setChoice('denied');setEdit(false);return;}
    if (!allow) {
      try {localStorage.removeItem('treepod_campaign_v1');localStorage.removeItem('treepod_utms');localStorage.removeItem('treepod_landing_page');sessionStorage.removeItem('treepod_ga_client_v1');} catch {}
    }
    const saved=consentFrom(document.cookie);
    setChoice(saved==='unknown'?'denied':saved);setEdit(false);
    window.dispatchEvent(new Event('treepod:consent'));
    if (!allow && choice==='granted') location.reload();
  }
  const enabled=choice==='granted' && bookingTraffic()==='guest';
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
    {(choice==='unknown'||edit) ? <aside aria-label="Medición opcional" className="fixed bottom-3 left-3 right-3 z-[210] mx-auto max-w-xl rounded border bg-white p-3 text-sm text-stone-800 shadow-md">
      <p>¿Permites cookies de medición para saber cómo llegaste y qué reservas se concretan? Usamos Google Analytics, Google Ads y Clarity. Para medir compras en Meta compartimos una huella de tu correo.</p>
      <div className="flex gap-4 mt-2"><button onClick={()=>choose(true)} className="underline">Permitir medición</button><button className="underline" onClick={()=>choose(false)}>Continuar sin medir</button></div>
    </aside> : <button onClick={()=>setEdit(true)} className="block p-3 text-xs underline">Preferencias de medición</button>}
  </>;
}
