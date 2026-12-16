import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { NotificationService } from "@/services/NotificationService";
import { confirmedPurchase } from '@/lib/purchase-policy';
import { auditWebpayPurchase } from "@/lib/purchase-delivery";
import {consentFrom} from "@/lib/booking-attribution.mjs";
import {recordConversion} from "@/lib/track-conversion";
import {queueGoogleAdsConversion} from "@/lib/google-ads-outbox";
import { createWebpayProvider, resolveWebpayReturn } from "@/lib/webpay-provider";

async function handleReturn(req: Request) {
  const requestUrl = new URL(req.url);
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || (process.env.NODE_ENV === 'production' ? 'https://domostreepod.cl' : requestUrl.origin);
  const review = () => NextResponse.redirect(new URL('/pago-en-revision',baseUrl),303);
  try {
    const params = req.method === 'POST' ? await req.formData() : requestUrl.searchParams;
    const normalToken = params.get('token_ws');
    const abortToken = params.get('TBK_TOKEN');
    const token = typeof normalToken === 'string' && normalToken ? normalToken : typeof abortToken === 'string' ? abortToken : null;
    if (!token || !/^[a-zA-Z0-9_-]{10,256}$/.test(token)) return review();
    // Internal binding only: never trust the reservation id supplied in a URL.
    const {data:attempt,error:attemptError} = await supabaseAdmin.from('webpay_intentos').select('reserva_id').eq('token',token).maybeSingle();
    if (attemptError) return review();
    const query = supabaseAdmin.from('reservas').select('*, domos(nombre)');
    const {data:reserva,error:reservaError} = await (attempt ? query.eq('id',attempt.reserva_id) : query.eq('payment_intent_id',token)).maybeSingle();
    if (reservaError || !reserva) return review();
    const commit = await resolveWebpayReturn(createWebpayProvider(),token,Boolean(normalToken));
    const {data:result,error:saveError} = await supabaseAdmin.rpc('confirmar_webpay_atomico',{p_token:token,p_respuesta:commit});
    if (saveError || !result || result.status !== 'registered') {
      if (result?.status === 'rejected') {
        const rejected = new URL('/confirmacion',baseUrl);
        rejected.searchParams.set('reserva_id',reserva.id);
        rejected.searchParams.set('status','FAILURE');
        return NextResponse.redirect(rejected,303);
      }
      return review();
    }
    const {data:reservaServicios} = await supabaseAdmin.from('reserva_servicios').select('servicios(nombre)').eq('reserva_id',reserva.id);
    const extrasNames = (reservaServicios || []).map((rs:any)=>rs.servicios?.nombre).filter(Boolean);
    // Existing notifications run only after the first durable confirmation.
    if (!result.repetido) {
      try {
        // Valor economico de la venta para GA4, Meta y Google Ads: el TOTAL de la
        // reserva, no el abono. Webpay cobra el 50% por diseno (regla del negocio,
        // ver montoEsperado mas arriba), pero si se le manda ese 50% a las
        // plataformas, cada venta les parece valer la mitad de lo que vale y
        // optimizan a la baja. Lo que se le cobra al cliente NO cambia: cambia
        // solo la cifra con la que los anuncios deciden a quien mostrarse.
        const valorVenta = Number(result.total);
        const consentAtReturn = consentFrom(req.headers.get('cookie') || '') === 'granted';
        const purchase = confirmedPurchase({...reserva, estado: 'pagado',
          monto_pagado: result.monto, numero_transaccion: token});

        try {
          await auditWebpayPurchase({...reserva,total:result.total,estado:'pagado',monto_pagado:result.monto},
            !consentAtReturn, req.headers.get('user-agent'));
        } catch {console.error('PURCHASE_AUDIT_UNAVAILABLE',{reservaId:reserva.id});}

        // Google Ads: a verified payment that came from an ad click (gclid saved with the
        // guest's consent at booking time) is queued for the Google Ads upload. This does not
        // depend on the browser tag or on the GA4 client id, which were losing sales.
        try {
          if (purchase && reserva.gclid) await queueGoogleAdsConversion({...reserva, estado:'pagado',
            total: result.total, monto_pagado: result.monto,
            pagado_at: reserva.pagado_at || new Date().toISOString()});
        } catch {console.error('GOOGLE_ADS_OUTBOX_FAILED',{reservaId:reserva.id});}

        // Lista de recuperación: quien pagó deja de aparecer como checkout pendiente.
        // Dato interno del negocio; no depende del aviso de medición.
        try {
          if (purchase && reserva.email?.trim()) await supabaseAdmin.from('leads_checkout')
            .update({completed:true}).ilike('email',reserva.email.trim().replace(/[\\%_]/g,(m:string)=>'\\'+m))
            .eq('fecha_inicio',reserva.fecha_inicio).eq('completed',false);
        } catch {console.error('LEAD_COMPLETED_UPDATE_FAILED',{reservaId:reserva.id});}

        // 💾 Registrar conversión en Supabase (conversiones table)
        // Esto permite análisis histórico y atribución
        try {
          if (purchase && consentAtReturn && reserva.metadata?.measurement_consent === 'granted') await recordConversion({
            transaction_id: reserva.id,
            reserva_id: reserva.id,
            value: valorVenta,
            currency: 'CLP',
            conversion_type: 'purchase',
            source: reserva.gclid ? 'google_ads' : (reserva.utm_source || 'unknown'),
            utm_source: reserva.utm_source || undefined,
            utm_medium: reserva.utm_medium || undefined,
            utm_campaign: reserva.utm_campaign || undefined,
            utm_content: reserva.utm_content || undefined,
            utm_term: reserva.utm_term || undefined,
            conversion_timestamp: new Date().toISOString()
          });
        } catch (conversionError) {
          console.error("CONVERSION_RECORD_FAILED");
        }

        // Disparar Email de Bienvenida (Conserjería Digital)
        const guestName = `${reserva.nombre || 'Huésped'} ${reserva.apellido || ''}`.trim();
        // Nota: Fechas podrían formatearse mejor si tuviéramos date-fns, usaremos string simple por robustez
        const dateRange = `Check-in: ${reserva.fecha_inicio} | Check-out: ${reserva.fecha_fin}`;

        // Only send email if we have valid email address
        if (reserva.email?.trim()) {
          try {
            await NotificationService.sendWelcomeEmail(
              reserva.email,
              guestName,
              dateRange,
              "https://www.google.com/maps/search/?api=1&query=-36.9116,-71.5069",
              reserva.id.slice(-5),
              reserva.adultos,
              extrasNames,
              commit.amount || 0,
              reserva.total,
              reserva.id
            );
            console.log("📧 Email de bienvenida enviado exitosamente");
          } catch (emailError) {
            console.error("WELCOME_MAIL_FAILED");
          }
        } else {
          console.warn("⚠️ No se pudo enviar email de bienvenida: email no disponible en la reserva", {
            reservaId: reserva.id,
            hasNombre: !!reserva.nombre,
            hasApellido: !!reserva.apellido
          });
        }

        // 📅 Sincronizar con Google Calendar (idempotente, no bloqueante)
        try {
          let domoNombre: string | null = null;
          if (reserva.domo_id) {
            const { data: d } = await supabaseAdmin
              .from("domos")
              .select("nombre")
              .eq("id", reserva.domo_id)
              .single();
            domoNombre = d?.nombre ?? null;
          }
          await NotificationService.syncReservaToCalendar({
            id: reserva.id,
            nombre: reserva.nombre,
            apellido: reserva.apellido,
            email: reserva.email,
            fecha_inicio: reserva.fecha_inicio,
            fecha_fin: reserva.fecha_fin,
            adultos: reserva.adultos,
            total: reserva.total,
            monto_pagado: commit.amount || 0,
            estado: "pagado",
            fuente: "web",
            domoNombre,
            extras: extrasNames,
          });
          console.log("📅 Reserva web sincronizada con Google Calendar");
        } catch (calErr) {
          console.error("CALENDAR_SYNC_FAILED");
        }

      } catch (error) {
        console.error("⚠️ Error crítico al registrar finanzas/notificación:", error);
        // No bloqueamos el redirect al usuario, pero logueamos el error grave
      }
    }

    const redirectUrl = new URL('/confirmacion',baseUrl);
    redirectUrl.searchParams.set('reserva_id',reserva.id);
    redirectUrl.searchParams.set('status','SUCCESS');
    return NextResponse.redirect(redirectUrl,303);
  } catch {
    console.error('WEBPAY_RETURN_REQUIRES_REVIEW');
    return review();
  }
}
export async function POST(req: Request) { return handleReturn(req); }
export async function GET(req: Request) { return handleReturn(req); }
