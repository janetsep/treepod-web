'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Stepper from '../components/Stepper';
import TriBullet from '../components/deco/TriBullet';
import GeoArc from '../components/deco/GeoArc';
import { btnPrimary, linkLine } from '../components/deco/cta';
import GuestForm from '../components/GuestForm';

// Las fechas llegan como 'YYYY-MM-DD'. new Date('YYYY-MM-DD') las interpreta como
// medianoche UTC, que en Chile (UTC-4) cae el día ANTERIOR: mostraba check-in y
// check-out un día antes del real. Construimos la fecha en horario local.
function formatFecha(dateString: string) {
    if (!dateString) return '';
    const [year, month, day] = String(dateString).split('T')[0].split('-').map(Number);
    if (!year || !month || !day) return String(dateString);
    return new Date(year, month - 1, day).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}

/* Línea punteada de los desgloses (dotted leader), como en /reserva/[id] */
function DottedLeader() {
    return <span className="flex-1 border-b border-dotted border-[#1E1B16]/25 min-w-4" aria-hidden="true" />;
}

function ConfirmacionContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const [reserva, setReserva] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const reservaId = searchParams.get('reserva_id');
        if (reservaId) {
            fetch(`/api/reservas/obtener?id=${reservaId}`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data: any) => {
                    if (!data || data.error) {
                        console.error('Error cargando reserva:', data?.error);
                    } else {
                        setReserva(data);

                    }
                    setLoading(false);
                })
                .catch((error) => {
                    console.error('Error cargando reserva:', error);
                    setLoading(false);
                });
        } else {
            setLoading(false);
        }
    }, [searchParams]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#F7F3EC] font-display italic text-2xl text-[#1E1B16] animate-pulse">
                Confirmando tu reserva…
            </div>
        );
    }

    if (!reserva) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F3EC] font-sans text-[#1E1B16]">
                <div className="max-w-md w-full bg-white p-8 md:p-10 rounded-[2px] border border-[#1E1B16]/12 border-t-4 border-t-red-500 space-y-5 animate-fade-in">
                    <p className="dato text-red-600">Reserva no encontrada</p>
                    <h1 className="font-display font-medium text-3xl leading-tight">No pudimos cargar tu reserva</h1>
                    <p className="text-[#5B5348] leading-relaxed">No pudimos encontrar los detalles de tu reserva o ha ocurrido un error al procesar el pago.</p>
                    <div className="pt-2">
                        <button onClick={() => router.push('/disponibilidad')} className={`${btnPrimary} w-full`}>
                            Volver a disponibilidad
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Pago rechazado / no completado: NO mostrar confirmación exitosa.
    const pagoRechazado = searchParams.get('status') === 'FAILURE' || reserva.estado === 'rechazado';
    if (pagoRechazado) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F3EC] font-sans text-[#1E1B16]">
                <div className="max-w-lg w-full bg-white p-8 md:p-10 rounded-[2px] border border-[#1E1B16]/12 border-t-4 border-t-red-500 space-y-6 animate-fade-in">
                    <p className="dato text-red-600">Pago no completado</p>
                    <h1 className="font-display font-medium text-3xl leading-tight">No pudimos procesar el pago</h1>
                    <p className="text-[#5B5348] leading-relaxed">Tu pago fue <strong className="text-[#1E1B16]">rechazado</strong> o no se pudo procesar, así que <strong className="text-[#1E1B16]">la reserva no quedó confirmada</strong>.</p>
                    <p className="text-sm text-[#5B5348]">No se realizó ningún cobro. Puedes intentar de nuevo o escribirnos si necesitas ayuda.</p>
                    <div className="pt-2 space-y-5">
                        <button onClick={() => router.push('/disponibilidad')} className={`${btnPrimary} w-full`}>
                            Intentar de nuevo
                        </button>
                        <a
                            href="https://wa.me/56984643307?text=Hola,%20tuve%20un%20problema%20con%20el%20pago%20de%20mi%20reserva"
                            className={`${linkLine} !text-sm`}
                        >
                            Escribir por WhatsApp <span aria-hidden="true">→</span>
                        </a>
                    </div>
                </div>
            </div>
        );
    }

    if (reserva.estado!=='pagado' || !(reserva.monto_pagado>0)) return <main className="pt-32 px-6 text-center">Tu pago aún no tiene confirmación.</main>;
    const abono=Number(reserva.monto_pagado);
    const saldo=reserva.total-abono;
    const datosLlegadaCompletos=reserva.datos_llegada_completos;
    return (
        <div className="relative min-h-screen bg-[#F7F3EC] font-sans text-[#1E1B16] overflow-hidden">
            {/* Arco geodésico en cyan/10, colgando del borde superior: página editorial */}
            <GeoArc className="absolute -top-px left-1/2 -translate-x-1/2 rotate-180 w-[560px] max-w-[90vw] text-[#00ADEF]/10 pointer-events-none" />

            <div className="relative z-10 mx-auto max-w-[720px] px-5 md:px-10 pt-28 md:pt-36 pb-24 animate-fade-in">
                <Stepper activeStep={2} />

                <p className="dato text-[#5B5348] mb-6">Reserva directa TreePod · Pago vía Webpay</p>
                <h1 className="display-lg text-[#1E1B16]">
                    ¡Reserva <span className="italic">confirmada</span>!
                </h1>
                {/* Mismo formato de código que /reserva/[id] y el calendario del admin (últimos 5 del id),
                    para que el cliente reciba un único código en todas las pantallas. */}
                <p className="mt-4 flex items-center gap-2 dato text-[#1E1B16]">
                    <TriBullet className="w-2.5 h-2 text-[#008CBF] shrink-0" />
                    Nº Reserva: #{reserva.id.slice(-5).toUpperCase()}
                </p>
                <p className="mt-6 text-[#5B5348] leading-relaxed max-w-lg">
                    Tu pago fue confirmado. Enviamos los detalles al correo de tu reserva.
                </p>

                {/* Datos reales de la estadía en tabla de leyenda con puntos */}
                <div className="mt-10 border-t border-[#1E1B16]/15">
                    {[
                        ['Domo', reserva.domos?.nombre || 'TreePod'],
                        ['Llegada', formatFecha(reserva.fecha_inicio)],
                        ['Salida', formatFecha(reserva.fecha_fin)],
                    ].map(([k, v]) => (
                        <div key={k} className="flex items-baseline gap-3 py-3.5 border-b border-[#1E1B16]/10">
                            <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 self-center" />
                            <span className="text-[14px] font-semibold text-[#1E1B16]">{k}</span>
                            <DottedLeader />
                            <span className="text-sm font-semibold tabular-nums text-[#1E1B16] whitespace-nowrap text-right">{v}</span>
                        </div>
                    ))}

                    {reserva.reserva_servicios && reserva.reserva_servicios.length > 0 && (
                        <div className="py-3.5 border-b border-[#1E1B16]/10 space-y-2">
                            <span className="dato text-[#5B5348] block">Servicios extra</span>
                            {reserva.reserva_servicios.map((rs: any) => (
                                <div key={rs.id} className="flex items-baseline gap-3 text-[13px] text-[#5B5348]">
                                    <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0 self-center" />
                                    <span className="leading-snug">
                                        {rs.cantidad}x {rs.servicios?.nombre || 'Servicio'}
                                    </span>
                                    <DottedLeader />
                                    <span className="font-semibold tabular-nums text-[#1E1B16] whitespace-nowrap">
                                        ${(rs.total || 0).toLocaleString('es-CL')}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Leyenda financiera: lo pagado hoy es el número dominante */}
                <div className="mt-10 space-y-4">
                    <div>
                        <span className="dato text-[#5B5348]">Abono confirmado (50%)</span>
                        <div className="font-display font-medium text-[clamp(2.2rem,4vw,3rem)] leading-none tabular-nums text-[#1E1B16] mt-2">
                            ${abono.toLocaleString('es-CL')}
                        </div>
                        <p className="caption-editorial mt-2">Pago vía Webpay confirmado</p>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-baseline gap-3 text-[13px]">
                            <span className="text-[#5B5348]">Saldo pendiente (50%) al llegar</span>
                            <DottedLeader />
                            <span className="font-semibold tabular-nums text-[#1E1B16]">${saldo.toLocaleString('es-CL')}</span>
                        </div>
                        <div className="flex items-baseline gap-3 text-[13px]">
                            <span className="text-[#5B5348]">Total de la estadía</span>
                            <DottedLeader />
                            <span className="tabular-nums text-[#1E1B16]">${reserva.total.toLocaleString('es-CL')}</span>
                        </div>
                    </div>
                </div>

                {/* Los datos operativos se solicitan después de que la persona ve
                    el detalle y el pago confirmado. Si cierra la página, la
                    reserva sigue confirmada. */}
                <section className="mt-10 bg-white p-5 md:p-7 rounded-[2px] border border-[#1E1B16]/12 border-t-4 border-t-[#00ADEF]">
                    {datosLlegadaCompletos ? (
                        <div className="flex items-start gap-3">
                            <TriBullet className="w-2.5 h-2 text-emerald-600 shrink-0 mt-1.5" />
                            <div>
                                <h2 className="font-display font-medium text-xl">Datos de llegada listos</h2>
                                <p className="text-sm text-[#5B5348] mt-1">
                                    Ya tenemos los datos para coordinar tu ingreso.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <>
                            <h2 className="font-display font-medium text-2xl">Ahora, tus datos de llegada</h2>
                            <p className="text-sm text-[#5B5348] mt-2 mb-6 leading-relaxed">
                                Tu pago ya está confirmado. Solo necesitamos saber con quién coordinamos el ingreso.
                            </p>
                            <GuestForm
                                reservaId={reserva.id}
                                initialData={reserva}
                                onSave={() => setReserva({ ...reserva, datos_llegada_completos:true })}
                            />
                        </>
                    )}
                </section>

                {/* Próximos pasos */}
                <div className="mt-12 border-l-2 border-[#00ADEF] pl-5 md:pl-6 py-1">
                    <h2 className="dato text-[#1E1B16] mb-4">Próximos pasos</h2>
                    <ul className="text-sm text-[#5B5348] space-y-3">
                        <li className="flex items-start gap-3">
                            <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0 mt-1.5" />
                            <span>Recibirás un email de confirmación en el correo de tu reserva</span>
                        </li>
                        <li className="flex items-start gap-3">
                            <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0 mt-1.5" />
                            <span>Te enviaremos las instrucciones de llegada 48 horas antes</span>
                        </li>
                        <li className="flex items-start gap-3">
                            <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0 mt-1.5" />
                            <span>Puedes contactarnos por WhatsApp si tienes dudas</span>
                        </li>
                    </ul>
                </div>

                <div className="mt-12 flex flex-col sm:flex-row sm:items-center gap-6">
                    <button onClick={() => router.push('/')} className={btnPrimary}>
                        Volver al inicio
                    </button>
                    <a
                        href="https://wa.me/56984643307?text=Hola,%20tengo%20una%20consulta%20sobre%20mi%20reserva"
                        className={`${linkLine} !text-sm`}
                        onClick={() => {
                            if (typeof window !== 'undefined') {
                                (window as any).dataLayer?.push({
                                    event: 'whatsapp_click',
                                    page_location: 'confirmacion'
                                });
                            }
                        }}
                    >
                        ¿Dudas? Escríbenos por WhatsApp <span aria-hidden="true">→</span>
                    </a>
                </div>
            </div>
        </div>
    );
}

export default function ConfirmacionPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#F7F3EC] font-display italic text-2xl text-[#1E1B16] animate-pulse">
                TreePod…
            </div>
        }>
            <ConfirmacionContent />
        </Suspense>
    );
}
