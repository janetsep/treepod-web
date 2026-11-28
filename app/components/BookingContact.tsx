"use client";

import {createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode} from "react";
import {trackEvent} from "../lib/analytics";

type ContactStay = {entrada: string; salida: string; adultos: number; domo?: string};
const StayContext = createContext<ContactStay | null>(null);
const UpdateContext = createContext<(stay: ContactStay | null) => void>(() => {});

export function BookingContactProvider({children}: {children: ReactNode}) {
  const [stay, setStay] = useState<ContactStay | null>(null);
  return <UpdateContext.Provider value={setStay}><StayContext.Provider value={stay}>{children}</StayContext.Provider></UpdateContext.Provider>;
}

export function useBookingContact(entrada: string, salida: string, adultos: number, domo?: string) {
  const update = useContext(UpdateContext);
  useEffect(() => {
    update(entrada && salida > entrada ? {entrada, salida, adultos, domo} : null);
  }, [entrada, salida, adultos, domo, update]);
}

export function BookingWhatsAppLink({origin, alternatives, ...props}: ComponentProps<"a"> & {origin: string; alternatives?: boolean}) {
  const stay = useContext(StayContext);
  let message = "Hola TreePod, me gustaría consultar disponibilidad.";
  if (stay) {
    message = `Hola, quiero consultar del ${stay.entrada} al ${stay.salida} para ${stay.adultos} ${stay.adultos === 1 ? "persona" : "personas"}.`;
    if (stay.domo) message += ` Me interesa el ${stay.domo}.`;
    if (alternatives) message += " ¿Qué fechas alternativas tienen disponibles?";
  }
  return <a {...props} href={`https://wa.me/56984643307?text=${encodeURIComponent(message)}`}
    target="_blank" rel="noopener noreferrer" onClick={() => trackEvent(stay ? "click_whatsapp_reserva" : "whatsapp_click", {origen: origin})} />;
}
