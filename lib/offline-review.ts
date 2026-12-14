import { timingSafeEqual } from 'node:crypto';
import type { PaidReservation } from './purchase-policy';

type Candidate = PaidReservation & {pagado_at:string|null;gclid:string|null};
export function isOfflineReviewCandidate(r: Candidate): boolean {
    const total = Number(r.total);
    return !r.deleted_at && r.estado === 'pagado'
        && !r.metadata?.is_test && !r.metadata?.analytics_test
        // Webpay charges a 50% deposit by design; the sale value is still the full total.
        && Number.isFinite(total) && total>500
        && Number(r.monto_pagado)>0 && Number(r.monto_pagado)<=total
        && !!r.pagado_at && Number.isFinite(Date.parse(r.pagado_at))
        && !!r.gclid && /^[A-Za-z0-9_-]{10,256}$/.test(r.gclid);
}
export function csvCell(value: unknown): string {
    const text = String(value ?? '');
    return '"' + (/^[=+@\-\t\r]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
}

// Must match, letter for letter, the "Import from clicks" conversion action in Google Ads.
export const GOOGLE_ADS_CONVERSION_NAME = 'Reserva pagada web (importada)';

/** Google Ads click-conversion time, in the time zone declared in the file header. */
export function santiagoTime(iso: string): string {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'America/Santiago',
        year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
        .formatToParts(new Date(iso)).map(p=>[p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

type OutboxRow = {click_id:string|null;click_id_tipo:string|null;fecha_pago:string;valor:number|string;moneda:string};
/** Upload-ready Google Ads file (Conversions > Uploads > "Import from clicks"). */
export function googleAdsUploadCsv(rows: OutboxRow[]): string {
    const ready = rows.filter(r=>r.click_id_tipo==='gclid' && !!r.click_id && /^[A-Za-z0-9_-]{10,256}$/.test(r.click_id));
    return [
        'Parameters:TimeZone=America/Santiago',
        ['Google Click ID','Conversion Name','Conversion Time','Conversion Value','Conversion Currency'].join(','),
        ...ready.map(r=>[r.click_id,GOOGLE_ADS_CONVERSION_NAME,santiagoTime(r.fecha_pago),Number(r.valor),r.moneda].map(csvCell).join(',')),
    ].join('\r\n');
}

/**
 * Google Ads "scheduled upload" fetches the file by HTTPS with a user name and password
 * (HTTP Basic). Both values live only in Vercel environment variables.
 */
export function basicAuthMatches(header: string|null, user: string|undefined, password: string|undefined): boolean {
    if (!user || !password || user.length<8 || password.length<24 || !header?.startsWith('Basic ')) return false;
    let given = '';
    try { given = Buffer.from(header.slice(6), 'base64').toString('utf8'); } catch { return false; }
    const expected = Buffer.from(user+':'+password);
    const actual = Buffer.from(given);
    // Constant-time comparison so the password cannot be guessed letter by letter.
    return actual.length===expected.length && timingSafeEqual(actual, expected);
}
