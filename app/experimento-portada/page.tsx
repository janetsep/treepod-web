import { currentEdition, editionCookie } from '@/lib/home-editions.mjs';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import HomeContent from '../components/HomeContent';
import { makeTicket, readTicket, bookingExposure } from '@/lib/home-experiment';

export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default async function ExperimentHome({searchParams}: {searchParams: Promise<{prueba_reserva?:string; portada?:string; desdePortada?:string}>}) {
  const query = await searchParams;
  if (query.desdePortada !== '1') redirect('/');
  if (query.prueba_reserva === '1') return <HomeContent variant={query.portada === 'B' ? 'B' : 'A'} />;
  const jar = await cookies();
  if (jar.getAll().some(({name}) => /^sb-.*-auth-token(?:\.|$)/.test(name))) return <HomeContent />;
  if (jar.get('treepod_medicion_v1')?.value !== 'allow') return <HomeContent />;
  const existing = jar.get(editionCookie(currentEdition))?.value;
  const ticket = existing && readTicket(existing) ? existing : makeTicket(bookingExposure(jar.toString())?.variant);
  return <HomeContent variant={readTicket(ticket)!.variant} ticket={ticket} />;
}
