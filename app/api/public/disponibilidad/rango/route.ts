import { NextResponse } from "next/server";
import { minimumBookingDate, bookingCutoffMessage } from "@/lib/booking-date-selection";
import { freeDomes, nearbyDays, nearbyStays, shiftDay, type StayOption } from "@/lib/nearby-stays";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { esFechaIsoCalendarioValida } from "@/lib/tinaja-consulta";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const entrada = params.get("from") || "";
  const salida = params.get("to") || "";
  const adultos = Number(params.get("adultos") ?? 1);
  if (!esFechaIsoCalendarioValida(entrada) || !esFechaIsoCalendarioValida(salida) || salida <= entrada ||
      !Number.isInteger(adultos) || adultos < 1 || adultos > 4) {
    return NextResponse.json({ error: "Revisa las fechas y el número de huéspedes." }, {status: 400});
  }
  const earliest = minimumBookingDate();
  const includeNearby = params.get("cercanas") === "1" && entrada >= earliest;
  try {
    const {data: domos, error} = await supabaseAdmin.from("domos").select("id, nombre")
      .eq("activo", true).gte("capacidad", adultos).order("nombre");
    if (error || !domos) throw new Error("domos");
    const totalDomos = domos.length;
    const result = (libres: typeof domos, alternativas: StayOption[] = [], mensaje?: string) =>
      NextResponse.json({disponible: libres.length > 0, domosLibres: libres.length, totalDomos,
        domos: libres, alternativas, mensaje}, {headers: {"Cache-Control": "no-store"}});
    if (entrada < earliest || !totalDomos) return result([], [], entrada < earliest ? bookingCutoffMessage : undefined);

    const from = includeNearby ? shiftDay(entrada, -nearbyDays) : entrada;
    const to = includeNearby ? shiftDay(salida, nearbyDays) : salida;
    const ids = domos.map(d => d.id);
    const [reservas, bloqueos] = await Promise.all([
      supabaseAdmin.from("reservas").select("domo_id,fecha_inicio,fecha_fin,estado,email,expires_at", {count:"exact"})
        .in("domo_id", ids).in("estado", ["pagado","confirmado","pendiente","pendiente_pago","pending_transfer_confirmation","bloqueado"])
        .is("deleted_at", null).lt("fecha_inicio", to).gt("fecha_fin", from),
      supabaseAdmin.from("bloqueos_calendario").select("domo_id,fecha_inicio,fecha_fin", {count:"exact"})
        .in("domo_id", ids).lt("fecha_inicio", to).gt("fecha_fin", from),
    ]);
    if (reservas.error || bloqueos.error || !reservas.data || !bloqueos.data ||
      reservas.data.length !== reservas.count || bloqueos.data.length !== bloqueos.count) throw new Error("inventario incompleto");
    const now = Date.now();
    const ocupados = [...bloqueos.data, ...reservas.data.filter(r => r.estado !== "pendiente_pago" ||
      (r.email && (!r.expires_at || Date.parse(r.expires_at) > now)))];
    const stay = {entrada, salida};
    const libres = freeDomes(domos, ocupados, stay);
    if (libres.length || !includeNearby) return result(libres);

    const alternativas: StayOption[] = [];
    const noches = (Date.parse(salida) - Date.parse(entrada)) / 86400000;
    for (const option of nearbyStays(stay, earliest, domos, ocupados)) {
      const {data, error} = await supabaseAdmin.rpc("calcular_precio", {
        p_fecha_inicio: option.entrada, p_fecha_fin: option.salida, p_adultos: adultos,
      });
      const total = Number(data?.[0]?.total);
      if (!error && Number.isFinite(total) && total > 0 && Number(data?.[0]?.noches) === noches) {
        alternativas.push({...option, total});
        if (alternativas.length === 2) break;
      }
    }
    return result([], alternativas);
  } catch {
    return NextResponse.json({error: "No pudimos verificar el cupo. Vuelve a consultar."}, {status: 503});
  }
}
