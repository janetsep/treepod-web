type CalendarEntry = {estado: string; email?: string | null; expires_at?: string | null; deleted_at?: string | null};
export function occupiesCalendar(r: CalendarEntry, now: number) {
  if (r.deleted_at) return false;
  const state = r.estado?.trim().toLowerCase();
  if (state === 'pendiente_pago') return Boolean(r.email) && (!r.expires_at || Date.parse(r.expires_at) > now);
  return ['pagado','confirmado','confirmada','pendiente','pending_transfer_confirmation','bloqueado',
    'completada','completado','checked out','checked in'].includes(state);
}
