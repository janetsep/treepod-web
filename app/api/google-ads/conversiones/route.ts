import { supabaseAdmin } from '@/lib/supabase-admin';
import { basicAuthMatches, googleAdsScheduledCsv } from '@/lib/offline-review';
import { GOOGLE_ADS_CLICK_WINDOW_MS } from '@/lib/google-ads-outbox';

export const dynamic = 'force-dynamic';

/**
 * File that Google Ads downloads by itself every day ("scheduled upload" of
 * "Import from clicks"). It lists every paid web booking that came from an ad,
 * still inside Google's 90-day window. Google ignores a row it already has
 * (same click, conversion name and time), so repeating rows is safe and a
 * failed day is recovered the next day. Nobody has to upload anything by hand.
 */
export async function GET(request: Request) {
    if (!basicAuthMatches(request.headers.get('authorization'),
        process.env.GOOGLE_ADS_IMPORT_USER, process.env.GOOGLE_ADS_IMPORT_PASSWORD)) {
        return new Response('No autorizado', {status:401, headers:{'WWW-Authenticate':'Basic realm="google-ads"'}});
    }
    const since = new Date(Date.now()-GOOGLE_ADS_CLICK_WINDOW_MS).toISOString();
    const {data,error} = await supabaseAdmin.from('conversiones_offline_outbox')
        .select('id,click_id,click_id_tipo,fecha_pago,valor,moneda,enviada_at')
        .in('estado',['aprobada','enviada']).eq('click_id_tipo','gclid')
        .gte('fecha_pago',since).order('fecha_pago');
    // An empty or partial file would hide sales: fail loudly so Google emails an upload error.
    if (error) return new Response('No se pudo preparar el archivo', {status:503});
    const rows = data || [];
    const firstTime = rows.filter(r=>!r.enviada_at).map(r=>r.id);
    if (firstTime.length) {
        const now = new Date().toISOString();
        await supabaseAdmin.from('conversiones_offline_outbox')
            .update({estado:'enviada', enviada_at:now, notas_revision:'automatica: entregada a la descarga programada de Google Ads'})
            .in('id',firstTime).is('enviada_at',null);
    }
    return new Response(googleAdsScheduledCsv(rows), {headers:{'Content-Type':'text/csv; charset=utf-8','Cache-Control':'private, no-store'}});
}
