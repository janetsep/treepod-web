import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getVerifiedAdmin } from "@/lib/admin-auth";

/**
 * Leads capturados antes del pago (leads_checkout) + su estado real.
 *
 * Un lead "convirtió" si existe una reserva pagada con ese email o si el pago
 * web lo marcó completado. Las pruebas internas y los checkouts con fechas ya
 * pasadas no cuentan como "por contactar". El resto son oportunidades vivas. Sin esta vista
 * los leads quedaban en la base sin que nadie los viera ni los contactara.
 */
export async function GET(request: Request) {
    const admin = await getVerifiedAdmin(request);
    if (!admin) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { data: leads, error } = await supabaseAdmin
        .from("leads_checkout")
        .select("id, email, telefono, fecha_inicio, fecha_fin, total, created_at, completed, is_test, utm_source, utm_medium, utm_campaign, utm_content, landing_page")
        .order("created_at", { ascending: false })
        .limit(500);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const emails = Array.from(new Set((leads || []).map((l) => (l.email || "").toLowerCase()).filter(Boolean)));
    // La base guarda el email tal como lo escribió el huésped: se busca en
    // minúsculas y también como vino, para no perder una reserva por una mayúscula.
    const emailsConsulta = Array.from(new Set([...emails, ...(leads || []).map((l) => l.email || "").filter(Boolean)]));

    // Pruebas internas (cuentas del panel, el dominio propio y la prueba de
    // Google) no son clientes: no deben aparecer como "por contactar".
    const { data: admins } = await supabaseAdmin.from("authorized_admins").select("email");
    const emailsInternos = new Set((admins || []).map((a) => (a.email || "").toLowerCase()).filter(Boolean));
    const esInterno = (email: string) =>
        emailsInternos.has(email) || email.endsWith("@domostreepod.cl") || email === "test@google.com";
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

    // Reservas pagadas de esos emails: define qué lead ya convirtió.
    const pagadosPorEmail = new Map<string, { fecha_inicio: string; total: string }>();
    if (emails.length) {
        const { data: reservas } = await supabaseAdmin
            .from("reservas")
            .select("email, estado, fecha_inicio, total")
            .in("estado", ["pagado", "confirmado"])
            .is("deleted_at", null)
            .in("email", emailsConsulta);
        for (const r of reservas || []) {
            const key = (r.email || "").toLowerCase();
            if (key && !pagadosPorEmail.has(key)) pagadosPorEmail.set(key, { fecha_inicio: r.fecha_inicio, total: r.total });
        }
    }

    // Nombre conocido del CRM, si lo hay (los lead magnets solo piden email).
    const nombrePorEmail = new Map<string, string>();
    if (emails.length) {
        const { data: clientes } = await supabaseAdmin
            .from("clientes")
            .select("email, nombre, apellido")
            .in("email", emailsConsulta);
        for (const c of clientes || []) {
            const key = (c.email || "").toLowerCase();
            const nombre = `${c.nombre || ""} ${c.apellido || ""}`.trim();
            if (key && nombre) nombrePorEmail.set(key, nombre);
        }
    }

    const enriquecidos = (leads || []).map((l) => {
        const key = (l.email || "").toLowerCase();
        const origen =
            l.utm_content === "alerta-nieve" ? "Alerta de nieve"
                : l.utm_content === "guia-las-trancas" ? "Guía Las Trancas"
                    : "Checkout incompleto";
        const convertido = Boolean(l.completed) || pagadosPorEmail.has(key);
        const prueba = Boolean(l.is_test) || esInterno(key);
        // Un checkout cuyas fechas ya pasaron no se puede recuperar para esas fechas.
        const fechasPasadas = Boolean(l.fecha_inicio) && String(l.fecha_inicio) < hoy;
        return {
            ...l,
            nombre: nombrePorEmail.get(key) || null,
            convertido,
            prueba,
            fechas_pasadas: fechasPasadas,
            por_contactar: !convertido && !prueba && !fechasPasadas,
            origen,
        };
    });

    const clientes = enriquecidos.filter((l) => !l.prueba);
    const pendientes = clientes.filter((l) => l.por_contactar);

    return NextResponse.json({
        leads: enriquecidos,
        resumen: {
            total: clientes.length,
            convertidos: clientes.filter((l) => l.convertido).length,
            pendientes: pendientes.length,
            pruebas: enriquecidos.length - clientes.length,
            fechas_pasadas: clientes.filter((l) => !l.convertido && l.fechas_pasadas).length,
            valor_pendiente: pendientes.reduce((acc, l) => acc + (Number(l.total) || 0), 0),
        },
    });
}
