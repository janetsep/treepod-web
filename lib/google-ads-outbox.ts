import { supabaseAdmin } from '@/lib/supabase-admin';
import { isOfflineReviewCandidate } from '@/lib/offline-review';

// Google Ads only accepts an imported click conversion up to 90 days after the click.
export const GOOGLE_ADS_CLICK_WINDOW_MS = 90 * 86400000;

type PaidBooking = Parameters<typeof isOfflineReviewCandidate>[0] & {
  click_id_captured_at?: string | null;
  utm_source?: string | null; utm_medium?: string | null; utm_campaign?: string | null;
  utm_content?: string | null; utm_term?: string | null;
  fuente?: string | null;
};

/**
 * Queue one verified Webpay payment that came from a Google Ads click.
 * The gclid is only stored on the reservation when the guest allowed measurement,
 * so this never adds tracking for guests who did not. The row is the single source
 * for the Google Ads upload (CSV export), deduplicated by (reserva_id, evento).
 */
export async function queueGoogleAdsConversion(booking: PaidBooking): Promise<'queued'|'skipped'|'failed'> {
  if (!isOfflineReviewCandidate(booking)) return 'skipped';
  const paidAt = Date.parse(booking.pagado_at as string);
  const clickAt = booking.click_id_captured_at ? Date.parse(booking.click_id_captured_at) : NaN;
  if (Number.isFinite(clickAt) && paidAt - clickAt > GOOGLE_ADS_CLICK_WINDOW_MS) return 'skipped';
  try {
    const { error } = await supabaseAdmin.from('conversiones_offline_outbox').upsert({
      reserva_id: booking.id,
      evento: 'purchase',
      fecha_pago: new Date(paidAt).toISOString(),
      valor: Number(booking.total),
      monto_pagado: Number(booking.monto_pagado),
      moneda: 'CLP',
      canal: 'web',
      origen_marketing: 'google_ads',
      detalle_origen: booking.fuente ?? null,
      utm_source: booking.utm_source ?? null,
      utm_medium: booking.utm_medium ?? null,
      utm_campaign: booking.utm_campaign ?? null,
      utm_content: booking.utm_content ?? null,
      utm_term: booking.utm_term ?? null,
      click_id_tipo: 'gclid',
      click_id: booking.gclid,
      // Verified Webpay payment + consented gclid: ready for the next upload.
      estado: 'aprobada',
      notas_revision: 'automatica: pago Webpay verificado con gclid',
    }, { onConflict: 'reserva_id,evento', ignoreDuplicates: true });
    if (error) { console.error('GOOGLE_ADS_OUTBOX_FAILED', { reservaId: booking.id }); return 'failed'; }
    return 'queued';
  } catch {
    console.error('GOOGLE_ADS_OUTBOX_FAILED', { reservaId: booking.id });
    return 'failed';
  }
}
