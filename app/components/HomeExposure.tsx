'use client';
import { currentEdition, editionCookie } from '@/lib/home-editions.mjs';
import { useEffect } from 'react';
import { bookingTraffic } from '../lib/analytics';
import { measurementAllowed } from '@/lib/booking-attribution.mjs';

export default function HomeExposure({ticket, variant}: {ticket: string; variant: 'A' | 'B'}) {
  useEffect(() => {
    const hero = document.querySelector('#portada-domos video');
    if (!hero || !measurementAllowed() || bookingTraffic() !== 'guest') return;
    let sent = false;
    let visible = false;
    function expose() {
      if (sent || !visible || document.visibilityState !== 'visible' || !measurementAllowed() || bookingTraffic() !== 'guest') return;
      const key = editionCookie(currentEdition) + '=';
      const existing = document.cookie.split(/;\s*/).find(c => c.startsWith(key))?.slice(key.length);
      // Another tab can enroll this browser between rendering and hydration.
      if (existing && existing !== ticket && Number(existing.split('.')[1]) > Date.now()/1000 - 30*86400) return;
      const expires = Number(ticket.split('.')[1]) + 30*86400 - Math.ceil(Date.now()/1000);
      document.cookie = key+ticket+'; Path=/; SameSite=Lax; Max-Age='+expires+(location.protocol==='https:'?'; Secure':'');
      sent = true;
      void fetch('/api/portada/visita', {method:'POST', body:`${currentEdition}:${variant}`, keepalive:true}).then(r => {if (!r.ok) sent=false;}).catch(() => {sent=false;});
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; expose(); });
    observer.observe(hero);
    document.addEventListener('visibilitychange', expose);
    window.addEventListener('online', expose);
    return () => {observer.disconnect(); document.removeEventListener('visibilitychange', expose); window.removeEventListener('online', expose);};
  }, [ticket, variant]);
  return null;
}
