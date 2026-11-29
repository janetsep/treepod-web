import {reservationAttribution} from '@/lib/booking-attribution.mjs';
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Captura de lead ANTES del pago.
 *
 * El formulario de /disponibilidad llama aquí apenas el visitante escribe un
 * email válido con fechas elegidas. Si después no completa el pago, el contacto
 * queda en leads_checkout y se puede recuperar (WhatsApp/email) en vez de
 * perderse sin rastro. Idempotente por email+fechas dentro de 24 horas.
 */
export async function POST(req: Request) {
    try {
        const body = await req.json();
    const attr: Record<string, any> = reservationAttribution(body,req.headers.get("cookie"));
        const email = String(body.email || "").trim().toLowerCase();
        // Leads sin fechas: lead magnets (guía, alerta de nieve).
        const esGuia = ["guia-las-trancas", "alerta-nieve"].includes(body.utm_content);
        const fecha_inicio = body.fecha_inicio || null;
        const fecha_fin = body.fecha_fin || null;

        // El lead magnet (guía) no tiene fechas; el checkout sí las exige.
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (!esGuia && (!fecha_inicio || !fecha_fin))) {
            return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
        }

        // Dedupe: mismo email + mismas fechas (o misma guía) en las últimas 24h no crea otra fila.
        const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        let dedupeQuery = supabaseAdmin
            .from("leads_checkout")
            .select("id, telefono")
            .eq("email", email)
            .gte("created_at", hace24h);
        dedupeQuery = esGuia
            ? dedupeQuery.eq("utm_content", body.utm_content)
            : dedupeQuery.eq("fecha_inicio", fecha_inicio).eq("fecha_fin", fecha_fin);
        const { data: existente } = await dedupeQuery.limit(1).maybeSingle();

        const telefonoEntrante = String(body.telefono || "").trim() || null;

        if (existente) {
            // El teléfono llega después del email: completar el registro existente
            // en vez de crear otro. WhatsApp es el canal que más convierte.
            if (telefonoEntrante && !existente.telefono) {
                await supabaseAdmin
                    .from("leads_checkout")
                    .update({ telefono: telefonoEntrante })
                    .eq("id", existente.id);
                return NextResponse.json({ success: true, actualizado: "telefono" });
            }
            return NextResponse.json({ success: true, dedupe: true });
        }

        const { error } = await supabaseAdmin.from("leads_checkout").insert({
            email,
            telefono: telefonoEntrante,
            fecha_inicio,
            fecha_fin,
            total: body.total ?? null,
            completed: false,
            utm_source: attr.utm_source || null,
            utm_medium: attr.utm_medium || null,
            utm_campaign: attr.utm_campaign || null,
            utm_content: esGuia ? body.utm_content : attr.utm_content || null,
            utm_term: attr.utm_term || null,
            landing_page: attr.metadata.measurement_consent === "granted" && /^\/[a-z0-9/-]{0,100}$/i.test(body.landing_page || "") ? body.landing_page : null,
            session_id: null,
            // Con esto, una reserva que después se cierra por WhatsApp todavía se
            // puede atribuir al anuncio que la originó (conversión offline).
            gclid: attr.gclid || null,
            fbclid: attr.fbclid || null,
        });

        if (error) {
            console.warn("LEAD_SAVE_FAILED",error.code);
            return NextResponse.json({ error: "No pudimos guardar la consulta" }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (e) {
        return NextResponse.json({ error: "Error interno" }, { status: 500 });
    }
}
