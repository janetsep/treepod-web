"use client";

import { occupiesCalendar } from "@/lib/calendar-occupancy";
import { useEffect, useState } from "react";

interface Domo {
    id: string;
    nombre: string;
}

interface Reserva {
    id: string;
    fecha_inicio: string;
    fecha_fin: string;
    domo_id: string;
    estado: string;
    expires_at?: string | null;
    email?: string | null;
    nombre: string;
    apellido: string;
    total?: number | string | null;
    monto_pagado?: number | string | null;
}

interface DomoCalendarProps {
    reservas: Reserva[];
    domos: Domo[];
}

const MONTH_NAMES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

// Etiqueta legible del estado interno de la reserva (para el tooltip de cada celda).
const ESTADO_LABELS: Record<string, string> = {
    pagado: "Pagada",
    confirmado: "Confirmada",
    confirmada: "Confirmada",
    pendiente: "Pendiente",
    pendiente_pago: "Pago pendiente",
    pending_transfer_confirmation: "Esperando transferencia",
    suspendido: "Suspendida",
    cancelada: "Cancelada",
    cancelado: "Cancelada",
    bloqueado: "Bloqueado",
};

export default function DomoCalendar({ reservas, domos }: DomoCalendarProps) {

    // viewDate is the anchor for the displayed month. Defaults to today.
    const [viewDate, setViewDate] = useState<Date>(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    // Vista rodante: 30 días desde el ancla. Por defecto el ancla es HOY,
    // así la ocupación se ve de hoy hacia adelante sin tener que navegar.
    const DIAS_VISTA = 30;
    const startDate = new Date(viewDate);
    const endDate = new Date(viewDate);
    endDate.setDate(endDate.getDate() + DIAS_VISTA - 1);

    const dates: Date[] = [];
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
        dates.push(new Date(currentDate));
        currentDate.setDate(currentDate.getDate() + 1);
    }

    const todayComparison = today;

    const goPrevMonth = () => { const d = new Date(viewDate); d.setDate(d.getDate() - DIAS_VISTA); setViewDate(d); };
    const goNextMonth = () => { const d = new Date(viewDate); d.setDate(d.getDate() + DIAS_VISTA); setViewDate(d); };
    const goToday = () => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        setViewDate(d);
    };

    const isViewingCurrentMonth = viewDate.getTime() === today.getTime();


    const dateToStr = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const expiry = reservas.filter(r => r.estado === 'pendiente_pago' && r.expires_at)
            .map(r => Date.parse(r.expires_at!)).filter(t => t > now);
        if (!expiry.length) return;
        const timer = setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(...expiry) - Date.now() + 1));
        return () => clearTimeout(timer);
    }, [reservas, now]);
    const active = reservas.filter(r => occupiesCalendar(r, now));
    const isReserved = (domoId: string, date: Date) => {
        const dateStr = dateToStr(date);
        return active.filter(r => {
            if (r.domo_id !== domoId) return false;
            // Ocupa las NOCHES [fecha_inicio, fecha_fin): el día de checkout queda libre.
            return r.fecha_inicio <= dateStr && r.fecha_fin > dateStr;
        });
    };

    const isToday = (date: Date) => {
        return date.getFullYear() === todayComparison.getFullYear() &&
            date.getMonth() === todayComparison.getMonth() &&
            date.getDate() === todayComparison.getDate();
    };

    return (
        <div className="space-y-4">
            {/* Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        onClick={goPrevMonth}
                        className="px-3 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-bold hover:bg-gray-50 transition-colors"
                        title="Mes anterior"
                    >
                        ◀
                    </button>
                    <div className="min-w-[180px] text-center">
                        <span className="text-sm font-black text-gray-800 uppercase tracking-wider">
                            {startDate.getDate()} {MONTH_NAMES[startDate.getMonth()].slice(0,3)} — {endDate.getDate()} {MONTH_NAMES[endDate.getMonth()].slice(0,3)} {endDate.getFullYear()}
                        </span>
                    </div>
                    <button
                        onClick={goNextMonth}
                        className="px-3 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-bold hover:bg-gray-50 transition-colors"
                        title="Mes siguiente"
                    >
                        ▶
                    </button>
                    {!isViewingCurrentMonth && (
                        <button
                            onClick={goToday}
                            className="px-3 py-2 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-black uppercase tracking-widest hover:bg-primary/20 transition-colors"
                        >
                            Hoy
                        </button>
                    )}
                </div>
                <button
                    onClick={() => window.location.reload()}
                    className="px-3 py-2 rounded-lg border border-primary/30 text-primary text-xs font-black uppercase tracking-widest hover:bg-primary/5 transition-colors"
                >
                    Actualizar Datos
                </button>
            </div>

            {/* Calendar Grid */}
            <div className="overflow-x-auto pb-4">
                <div className="min-w-[800px]">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr>
                                <th className="p-2 border-b border-gray-100 bg-white sticky left-0 z-10 w-40 text-left text-xs font-bold text-gray-900 uppercase">
                                    Domo / Fecha
                                </th>
                                {dates.map((date, i) => (
                                    <th key={i} className={`p-1 border-b border-gray-100 min-w-[40px] text-[10px] font-medium text-center ${isToday(date) ? 'text-primary' : 'text-gray-700'}`}>
                                        <div className={`p-1 rounded ${isToday(date) ? 'bg-primary/10 ring-1 ring-primary/30' : date.getDay() === 0 || date.getDay() === 6 ? 'bg-gray-50' : ''}`}>
                                            {date.getDate()}
                                            <br />
                                            {['D', 'L', 'M', 'M', 'J', 'V', 'S'][date.getDay()]}
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {domos.map(domo => (
                                <tr key={domo.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                                    <td className="p-3 bg-white sticky left-0 z-10 font-bold text-xs text-gray-700 border-r border-gray-100">
                                        {domo.nombre}
                                    </td>
                                    {dates.map((date, i) => {
                                        const matches = isReserved(domo.id, date);
                                        let cellClass = "bg-transparent";
                                        let content = null;

                                        if (matches.length > 0) {
                                            const res = matches[0];
                                            if (matches.length > 1) {
                                                cellClass = "bg-red-500 text-white";
                                                content = "!";
                                            } else if (res.estado === 'pagado') {
                                                const abono = Number(res.monto_pagado) > 0 && Number(res.monto_pagado) < Number(res.total);
                                                cellClass = abono ? "bg-emerald-300 text-emerald-950" : "bg-green-500 text-white";
                                                content = res.id.slice(-5).toUpperCase();
                                            } else {
                                                cellClass = "bg-yellow-400 text-white";
                                                content = res.id.slice(-5).toUpperCase();
                                            }

                                            const dateStr = dateToStr(date);
                                            const isStart = res.fecha_inicio === dateStr;
                                            if (isStart) cellClass += " rounded-l-md ml-1";

                                            return (
                                                <td key={i} className="p-1 relative h-10 border-r border-dashed border-gray-100">
                                                    <div
                                                        className={`w-full h-8 flex items-center justify-center text-[9px] font-bold shadow-sm cursor-pointer transition-all hover:brightness-110 ${cellClass}`}
                                                        title={`${res.nombre} ${res.apellido} (${ESTADO_LABELS[res.estado?.toLowerCase()] || res.estado}) - COD: ${res.id.slice(-5).toUpperCase()}`}
                                                    >
                                                        {content}
                                                    </div>
                                                </td>
                                            );
                                        }

                                        return (
                                            <td key={i} className="p-1 h-10 border-r border-dashed border-gray-100 text-center">
                                                <span className="w-1 h-1 bg-gray-100 rounded-full inline-block"></span>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="mt-4 flex gap-4 text-xs text-gray-900 justify-end">
                    <div className="flex items-center gap-2"><span className="w-4 h-4 bg-green-500 rounded"></span> Pagado</div>
                    <div className="flex items-center gap-2"><span className="w-4 h-4 bg-emerald-300 rounded"></span> Abono realizado</div>
                    <div className="flex items-center gap-2"><span className="w-4 h-4 bg-yellow-400 rounded"></span> Pendiente</div>
                    <div className="flex items-center gap-2"><span className="w-4 h-4 bg-red-500 rounded"></span> Conflicto</div>
                </div>
            </div>
        </div>
    );
}
