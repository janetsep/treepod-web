import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
        return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
        .from("reservas")
        .select(`
            id,estado,created_at,expires_at,fecha_inicio,fecha_fin,adultos,domo_id,total,monto_pagado,precio_original,descuento_detalle,nombre,apellido,telefono,email,
            domos (nombre),
            reserva_servicios (
                id,cantidad,precio_unitario,total,
                servicios (nombre)
            )
        `)
        .eq("id", id)
        .is("deleted_at",null)
        .single();

    if (error || !data) {
        return NextResponse.json({ error: "Reserva no encontrada" }, { status: 404 });
    }

    const {nombre,apellido,telefono,email,...summary}=data;
    return NextResponse.json({...summary,tiene_correo:Boolean(email),datos_llegada_completos:Boolean(nombre && apellido && telefono)},
      {headers:{'Cache-Control':'private, no-store'}});
}
