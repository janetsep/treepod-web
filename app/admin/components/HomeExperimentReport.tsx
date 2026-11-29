'use client';
import { currentEdition } from '@/lib/home-editions.mjs';
import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/admin-fetch';

type Result = { edicion: number; variante: string; navegadores: number; compradores: number; reservas_pagadas: number };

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
    {rows ? <>
      <h3 className="mb-2 font-semibold">Comparación actual</h3>
      <ResultsTable rows={rows.filter(row => row.edicion === currentEdition)} />
      <details className="mt-4"><summary className="cursor-pointer">Comparación anterior con los rótulos originales de A</summary>
        <ResultsTable rows={rows.filter(row => row.edicion === 2)} />
      </details>
      <details className="mt-4"><summary className="cursor-pointer">Comparación anterior con el video aéreo</summary>
        <ResultsTable rows={rows.filter(row => row.edicion === 1)} />
      </details>
    </> : <p role="status">{error?'No se pudieron consultar los resultados. Recarga para reintentar.':'Consultando resultados…'}</p>}
    <p className="mt-3 text-sm">Compara el porcentaje de navegadores que pagaron. Con pocos abonos, la diferencia puede deberse al azar.</p>
  </section>;
}

function ResultsTable({rows}: {rows: Result[]}) {
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
      {['Portada','Navegadores que la vieron','Navegadores que pagaron','Reservas con abono','Conversión'].map(s => <th key={s} className="p-2">{s}</th>)}
    </tr></thead><tbody>{rows.map(row => <tr key={row.variante} className="border-t">
      <th className="p-2">{row.variante==='A'?(row.edicion===3?'A · Recorrido con rótulos por escena':'A · Recorrido con rótulos originales'):row.edicion>=2?'B · Domo, quincho e invernadero (12 s)':'B · Bosque desde el aire'}</th>
      <td className="p-2">{row.navegadores}</td><td className="p-2">{row.compradores}</td><td className="p-2">{row.reservas_pagadas}</td>
      <td className="p-2">{row.navegadores ? (row.compradores/row.navegadores).toLocaleString('es-CL',{style:'percent',maximumFractionDigits:2}) : '—'}</td>
    </tr>)}</tbody></table></div>;
}
