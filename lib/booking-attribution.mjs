// This preference is a guest choice, never an authentication credential.
export const preferenceCookie = 'treepod_medicion_v1';
export function consentFrom(cookie = '') {
  const value = cookie.split(/;\s*/).find(s => s.startsWith(preferenceCookie+'='))?.slice(preferenceCookie.length+1);
  return value === 'allow' ? 'granted' : value === 'deny' ? 'denied' : 'unknown';
}
export function measurementAllowed() {
  try {return typeof document !== 'undefined' && consentFrom(document.cookie) === 'granted';}
  catch {return false;}
}
export const campaignKeys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'];
export function campaignFields(input) {
  const result = {};
  for (const key of campaignKeys) {
    const value = input?.[key];
    const allowed = key.endsWith('clid') ? /^[A-Za-z0-9_-]{1,256}$/ : /^[\p{L}\p{N}_+ .-]{1,120}$/u;
    if (typeof value === 'string' && allowed.test(value)) result[key] = value;
  }
  return result;
}
export function validClientId(value) {
  return typeof value === 'string' && /^\d{1,20}\.\d{1,20}$/.test(value) ? value : undefined;
}
export function reservationAttribution(body, cookie) {
  const consent = consentFrom(cookie || '');
  const granted = consent === 'granted';
  const fields = granted ? campaignFields(body) : {};
  const ga = granted ? validClientId(body.ga_client_id) : undefined;
  const seen = Date.parse(body.click_id_captured_at);
  const age = Date.now()-seen;
  const clickAt = (fields.gclid || fields.fbclid) && age>=0 && age<=30*86400000 ? new Date(seen).toISOString() : null;
  return {...fields, ga_client_id: ga ?? null, click_id_captured_at: clickAt,
    metadata: {measurement_consent: consent, measurement_version: 1,
      ...(body.booking_traffic === 'admin' || body.booking_traffic === 'test' ? {analytics_test:true} : {}),
      ...(granted && Number.isSafeInteger(body.ga_session_id) && body.ga_session_id>0 ? {ga_session_id:body.ga_session_id} : {})}};
}
