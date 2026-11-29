import { createHash } from 'node:crypto';
import type { PurchaseDelivery } from './server-analytics';

interface WebpayPurchase {
  transaction_id: string;
  value: number;
  paymentAmount: number;
  currency: 'CLP';
  email?: string;
  userAgent?: string | null;
}

export async function trackMetaConversion(sale: WebpayPurchase): Promise<PurchaseDelivery> {
  const pixel = process.env.NEXT_PUBLIC_PIXEL_ID?.trim();
  const token = process.env.META_CONVERSIONS_API_TOKEN?.trim();
  if (!pixel || !/^\d+$/.test(pixel) || !token) {
    return {status: 'missing_configuration', reason: 'meta_credentials_missing'};
  }
  const email = sale.email?.trim().toLowerCase();
  const agent = sale.userAgent?.trim();
  if (!email || !agent) return {status: 'excluded', reason: 'meta_matching_data_missing'};

  try {
    const response = await fetch(`https://graph.facebook.com/v25.0/${pixel}/events`, {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({data: [{
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: sale.transaction_id,
        action_source: 'website',
        event_source_url: 'https://domostreepod.cl/confirmacion',
        user_data: {
          em: [createHash('sha256').update(email).digest('hex')],
          client_user_agent: agent.slice(0, 1024),
        },
        custom_data: {
          value: sale.value, payment_amount: sale.paymentAmount, currency: sale.currency,
          content_name: 'Reserva TreePod', content_ids: ['reserva_treepod'], num_items: 1,
        },
      }]}),
    });
    if (response.ok && (await response.json()).events_received === 1) return {status: 'http_accepted'};
    return {status: 'failed', reason: 'meta_delivery_unconfirmed'};
  } catch {
    return {status: 'failed', reason: 'transport_error_or_timeout'};
  }
}
