'use client';
import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/admin-fetch';

type Result = { variante: string; navegadores: number; compradores: number; reservas_pagadas: number };

export default function HomeExperimentReport() {
  const [rows, setRows] = useState<Result[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    adminFetch('/api/admin/portadas', {cache:'no-store'}).then(async r => {
      if (!r.ok) throw new Error();
      setRows(await r.json());
    }).catch(() => setError(true));
  }, []);
  return <section className="rounded-xl border bg-white p-5">
    <h2 className="text-xl font-semibold">¿Qué portada consigue más reservas pagadas?</h2>
    <p className="my-2 text-sm">Desde el 29 de noviembre de 2026. Cada navegador con permiso se asigna al azar a una portada durante 30 días. Cada reserva cuenta una vez al verificar su abono por Webpay o transferencia.</p>
    {rows ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
      {['Portada','Navegadores que la vieron','Navegadores que pagaron','Reservas con abono','Conversión'].map(s => <th key={s} className="p-2">{s}</th>)}
    </tr></thead><tbody>{rows.map(row => <tr key={row.variante} className="border-t">
      <th className="p-2">{row.variante==='A'?'A · Recorrido actual':'B · Bosque desde el aire'}</th>
      <td className="p-2">{row.navegadores}</td><td className="p-2">{row.compradores}</td><td className="p-2">{row.reservas_pagadas}</td>
      <td className="p-2">{row.navegadores ? (row.compradores/row.navegadores).toLocaleString('es-CL',{style:'percent',maximumFractionDigits:2}) : '—'}</td>
    </tr>)}</tbody></table></div> : <p role="status">{error?'No se pudieron consultar los resultados. Recarga para reintentar.':'Consultando resultados…'}</p>}
    <p className="mt-3 text-sm">Compara el porcentaje de navegadores que pagaron. Con pocos abonos, la diferencia puede deberse al azar.</p>
  </section>;
}
