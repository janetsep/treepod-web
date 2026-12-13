import { supabaseAdmin } from '@/lib/supabase-admin';
import { getVerifiedAdmin } from '@/lib/admin-auth';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { csvCell, isOfflineReviewCandidate, googleAdsUploadCsv } from '@/lib/offline-review';
import { GOOGLE_ADS_CLICK_WINDOW_MS } from '@/lib/google-ads-outbox';

export const dynamic = 'force-dynamic';

// Internal review template ONLY. Never join guest PII to guess a campaign.
// Not an upload-ready Google schema; consent, click age and deduplication require review.
export async function GET(request: Request) {
    const admin = await getVerifiedAdmin(request);
    if (!admin) return new Response('No autorizado', {status:401});
    if (!['admin','superadmin'].includes(admin.rol)) return new Response('Solo administradores', {status:403});
    const params = new URL(request.url).searchParams;
    if (params.get('formato') === 'google-ads') return googleAdsExport();
    const desde = params.get('desde') || '2026-01-01';
    const hasta = params.get('hasta') || new Date().toISOString().slice(0,10);
    const valid = (date:string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
    if (!valid(desde) || !valid(hasta) || desde>hasta) return new Response('Fechas inválidas',{status:400});
    const end = new Date(Date.parse(hasta)+86400000).toISOString();
    try {
        const rows = await fetchAllPages((from,to)=>supabaseAdmin.from('reservas')
            .select('id,estado,total,monto_pagado,pagado_at,gclid,deleted_at,fuente,metadata')
            .is('deleted_at',null).eq('estado','pagado').not('gclid','is',null)
            .gte('pagado_at',`${desde}T00:00:00Z`).lt('pagado_at',end).order('id').range(from,to));
        const eligible = rows.filter(isOfflineReviewCandidate);
        const csv = [
            ['Reserva ID','Fecha pago UTC','Valor reserva','Moneda','Fuente técnica','GCLID registrado','Estado revisión'],
            ...eligible.map(r=>[r.id,r.pagado_at,r.total,'CLP',r.fuente,r.gclid,'PENDIENTE: consentimiento, fecha clic y duplicados']),
        ].map(row=>row.map(csvCell).join(',')).join('\r\n');
        return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'private, no-store',
            'Content-Disposition':`attachment; filename="revision-interna-NO-CARGAR-${desde}-${hasta}.csv"`,
            'X-Revision-Requerida':'true','X-Candidatas':String(eligible.length)}});
    } catch {
        return new Response('No se pudo preparar una exportación completa',{status:503});
    }
}

// Approved rows not yet uploaded, still inside Google's 90-day click window.
async function googleAdsExport() {
    const since = new Date(Date.now()-GOOGLE_ADS_CLICK_WINDOW_MS).toISOString();
    const {data,error} = await supabaseAdmin.from('conversiones_offline_outbox')
        .select('id,click_id,click_id_tipo,fecha_pago,valor,moneda')
        .eq('estado','aprobada').is('enviada_at',null).eq('click_id_tipo','gclid')
        .gte('fecha_pago',since).order('fecha_pago');
    if (error) return new Response('No se pudo preparar el archivo para Google Ads',{status:503});
    const rows = data || [];
    return new Response(googleAdsUploadCsv(rows),{headers:{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'private, no-store',
        'Content-Disposition':`attachment; filename="google-ads-reservas-pagadas-${new Date().toISOString().slice(0,10)}.csv"`,
        'X-Filas':String(rows.length),'X-Ids':rows.map(r=>r.id).join(',')}});
}

/** After a successful upload in Google Ads, mark those rows so they are never sent twice. */
export async function POST(request: Request) {
    const admin = await getVerifiedAdmin(request);
    if (!admin) return new Response('No autorizado', {status:401});
    if (!['admin','superadmin'].includes(admin.rol)) return new Response('Solo administradores', {status:403});
    const body = await request.json().catch(()=>null);
    const ids: unknown = body?.ids;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!Array.isArray(ids) || !ids.length || ids.length>500 || !ids.every(id=>typeof id==='string' && uuid.test(id)))
        return new Response('Lista de filas inválida',{status:400});
    const {data,error} = await supabaseAdmin.from('conversiones_offline_outbox')
        .update({estado:'enviada',enviada_at:new Date().toISOString(),revisada_por:admin.email,revisada_at:new Date().toISOString()})
        .in('id',ids).eq('estado','aprobada').is('enviada_at',null).select('id');
    if (error) return new Response('No se pudo marcar como enviadas',{status:503});
    return Response.json({marcadas:(data||[]).length});
}
