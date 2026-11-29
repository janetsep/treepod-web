type Entry = { id: string; created_at: string; fuente: string; estado: string; monto_pagado: number; total: number;
  fecha_inicio: string; fecha_fin: string; adultos: number; email?: string; webpay_intentos?: {estado: string}[] };

export function reservationRetries<T extends Entry>(entries: T[]) {
  const byStay = new Map<string, T[]>();
  const children = new Map<string,T[]>();
  const nested = new Set<string>();
  for (const r of entries) {
    if (r.fuente !== 'WEB_NEW_PRICING' || !r.email?.trim() || !r.webpay_intentos?.length) continue;
    const key = JSON.stringify([r.email.trim().toLowerCase(),r.fecha_inicio,r.fecha_fin,r.adultos,r.total]);
    if (!byStay.has(key)) byStay.set(key, []);
    byStay.get(key)!.push(r);
  }
  for (const group of byStay.values()) {
    const confirmed = group.filter(r=>r.estado==='pagado' && r.monto_pagado>0 && r.webpay_intentos?.some(a=>a.estado==='registrado'));
    if (confirmed.length!==1) continue;
    const paid = confirmed[0];
    const earlier = group.filter(r=>{
      const age = Date.parse(paid.created_at)-Date.parse(r.created_at);
      return r.estado==='expirada' && Number(r.monto_pagado)===0 && age>0 && age<=30*60_000
        && !r.webpay_intentos?.some(a=>a.estado==='registrado');
    }).sort((a,b)=>a.created_at.localeCompare(b.created_at));
    if (earlier.length) children.set(paid.id,earlier);
    earlier.forEach(r=>nested.add(r.id));
  }
  return {children,nested};
}
