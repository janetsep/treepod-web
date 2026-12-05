"use client";

import { useMinimumBookingDate } from "@/lib/use-minimum-booking-date";
import { bookingCutoffMessage, nextCalendarDate } from '@/lib/booking-date-selection';
import { BookingWhatsAppLink, useBookingContact } from "../components/BookingContact";
import type { StayOption } from "@/lib/nearby-stays";
import BookingOffer from '../components/BookingOffer';
import AvailabilityCalendar from '../components/AvailabilityCalendar';
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { format } from "date-fns";
import { useEffect, useEffectEvent, useState, Suspense, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { bookingTraffic, captureGaIdentity, trackEvent, trackEventAndWait } from "../lib/analytics";
import { getStoredUTMs } from '../components/UTMCapture';
import { RefreshCw } from "lucide-react";
import Stepper from '../components/Stepper';
import EnviarCotizacion from '../components/EnviarCotizacion';
import SectionFolio from '../components/SectionFolio';
import TriBullet from '../components/deco/TriBullet';
import { btnPrimary, linkLine } from '../components/deco/cta';
import { esFechaIsoCalendarioValida, normalizarAdultos } from '@/lib/tinaja-consulta';

type ResultadoPrecio = {
  temporada: string;
  precio_noche: number;
  precio_promedio?: number;
  noches: number;
  total: number;
  desglose?: string;
  precio_original?: number;
  descuento_aplicado?: {
    tipo: string;
    monto: number;
    porcentaje: string;
    motivos?: Array<{ motivo: string; monto: number }>;
  };
};

type Servicio = {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  multiplicador_noches: boolean;
  multiplicador_personas: boolean;
  image_url: string;
};

type WebpayCreateResponse = {
  url?: string;
  token?: string;
  alreadyPaid?: boolean;
  review?: boolean;
  redirectUrl?: string;
  error?: string;
  details?: string;
};

// Webpay recibe el token mediante POST. Se construye el formulario solo después
// de que el servidor creó la transacción; el navegador sale directo a Transbank.
function redirectToWebpay(url: string, token: string) {
  const target = new URL(url);
  if (target.protocol !== "https:" || !/(^|\.)transbank\.cl$/i.test(target.hostname)) {
    throw new Error("La dirección de pago recibida no es válida.");
  }

  const form = document.createElement("form");
  form.method = "POST";
  form.action = target.toString();

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "token_ws";
  input.value = token;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

// Línea punteada de leyenda (dotted leader): une el concepto con su dato,
// como en una ficha técnica impresa.
function DottedLeader({ className = "border-[#1E1B16]/25" }: { className?: string }) {
  return <span className={`flex-1 border-b border-dotted min-w-4 ${className}`} aria-hidden="true" />;
}

// Fila plegable de la ficha de reserva. Nace de la medicion del embudo: entre
// el precio y el boton de pagar habia 18 bloques y se iba el 96% de quienes
// veian el precio. Lo que no hace falta para decidir se guarda aqui.
function Pliegue({
  titulo, abierto, onToggle, children, ultimo = false,
}: {
  titulo: string; abierto: boolean; onToggle: () => void;
  children: React.ReactNode; ultimo?: boolean;
}) {
  return (
    <div className={ultimo ? "" : "border-b border-[#1E1B16]/10"}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierto}
        className="w-full flex items-center justify-between gap-3 py-4 text-left text-sm text-[#1E1B16] hover:text-[#008CBF] transition-colors"
      >
        <span>{titulo}</span>
        <span className="text-[#008CBF] text-lg leading-none shrink-0" aria-hidden="true">
          {abierto ? "\u2212" : "+"}
        </span>
      </button>
      {abierto && <div className="pb-5">{children}</div>}
    </div>
  );
}

function DisponibilidadContent() {
  const fechaMinimaReserva = useMinimumBookingDate();
  const searchParams = useSearchParams();
  const entradaParam = searchParams.get("entrada") || "";
  const salidaParam = searchParams.get("salida") || "";
  const adultosParam = searchParams.get("adultos") || "";
  const errorParam = searchParams.get("error");
  const [entrada, setEntrada] = useState(esFechaIsoCalendarioValida(entradaParam) ? entradaParam : "");
  const [salida, setSalida] = useState(esFechaIsoCalendarioValida(salidaParam) ? salidaParam : "");
  // Clamp 1-4: la capacidad real por domo es 4 personas. Un query param fuera de
  // rango (?adultos=6) dejaba el select en un valor sin opción visible y pedía
  // precios para una capacidad que no existe.
  const [adultos, setAdultos] = useState(normalizarAdultos(adultosParam));
  const [resultado, setResultado] = useState<ResultadoPrecio | null>(null);
  const [loading, setLoading] = useState(false);
  const [reserving, setReserving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Disponibilidad REAL por domo para el rango elegido (null = aún no verificado)
  const [disponibilidad, setDisponibilidad] = useState<{ checking: boolean; disponible: boolean | null; domosLibres: number | null; alternativas?: StayOption[]; domos: Array<{ id: string; nombre: string }> }>({ checking: false, disponible: null, domosLibres: null, domos: [] });
  const [elegido, setElegido] = useState("");
  const [revisionCupo, setRevisionCupo] = useState(0);
  const domoElegido = disponibilidad.domos.find(domo => domo.id === elegido);
  useBookingContact(entrada, salida, adultos, domoElegido?.nombre);
  const router = useRouter();
  // Pliegues de la ficha: cerrados por defecto. El desglose y el detalle de lo
  // que incluye la estadia no son necesarios para decidir, y en telefono
  // empujaban el boton de pagar fuera de pantalla.
  const [verDesglose, setVerDesglose] = useState(false);
  const [verIncluye, setVerIncluye] = useState(false);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [serviciosSeleccionados, setServiciosSeleccionados] = useState<Set<string>>(new Set());
  const [nochesPorServicio, setNochesPorServicio] = useState<Record<string, number>>({});

  const sinDisponibilidad = Boolean(entrada && salida && disponibilidad.disponible === false);
  const ofertaDisponible = disponibilidad.disponible === true ? resultado : null;

  // Client data states
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  // Solo UI: al intentar reservar con datos incompletos, marca en rojo los campos
  // vacíos y lleva la vista al formulario. Cero lógica de reserva.
  const [intentoEnvio, setIntentoEnvio] = useState(false);
  const [checkoutAbierto, setCheckoutAbierto] = useState(false);
  // Precio "desde" real de la temporada vigente: ancla la expectativa antes de
  // pedirle nada al visitante. Si el endpoint falla, simplemente no se muestra.
  const [tarifaDesde, setTarifaDesde] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/public/tarifa-desde", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (typeof d.desde === "number") setTarifaDesde(d.desde); })
      .catch(() => {});
  }, []);

  const calendarioRef = useRef<HTMLDivElement>(null);
  const huespedesRef = useRef<HTMLSelectElement>(null);
  const enfocarCalendario = () => {
    const day = calendarioRef.current?.querySelector<HTMLButtonElement>('.rdp-day_button:not(:disabled)');
    calendarioRef.current?.scrollIntoView({behavior:'smooth',block:'center'});
    day?.focus({preventScroll:true});
  };
  const abrirSelector = (control: HTMLInputElement | HTMLSelectElement) => {
    control.focus({preventScroll:true});
    try { control.showPicker?.(); } catch { /* El control nativo sigue disponible con teclado y foco. */ }
  };
  const resultsRef = useRef<HTMLDivElement>(null);
  const botonPagoRef = useRef<HTMLButtonElement>(null);
  const botonPagoMovilRef = useRef<HTMLButtonElement>(null);
  const unavailableRef = useRef<HTMLDivElement>(null);
  const datosRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const checkoutInFlightRef = useRef(false);
  useEffect(() => {
    if (checkoutAbierto) emailRef.current?.focus();
  }, [checkoutAbierto]);

  const checkoutVisible = checkoutAbierto || Boolean(error);
  const mostrarCorreo = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (checkoutVisible) return;
    event.preventDefault();
    trackEvent("booking_email_opened");
    setCheckoutAbierto(true);
  };

  const availabilityTrackedRef = useRef("");
  const precioVistoRef = useRef<ResultadoPrecio | null>(null);
  const precioRequestRef = useRef(0);
  const isMundialEvent = searchParams.get("event") === "mundial";
  const isSemanaSantaEvent = searchParams.get("event") === "semana-santa";

  const fechasPrecargadas = useRef(
    esFechaIsoCalendarioValida(entradaParam) &&
    esFechaIsoCalendarioValida(salidaParam) && salidaParam > entradaParam,
  );
  const inicioFechasMedido = useRef(false);
  const finFechasMedido = useRef(false);
  const cambiarFechas = (ingreso: string, partida: string, origen: "calendario" | "campo_fecha" | "alternativa") => {
    if (ingreso === entrada && partida === salida) return;
    setEntrada(ingreso);
    setSalida(partida);

    if (!esFechaIsoCalendarioValida(ingreso) || ingreso < fechaMinimaReserva) return;
    const params = { origen, fechas_precargadas: fechasPrecargadas.current };
    if (!inicioFechasMedido.current) {
      inicioFechasMedido.current = true;
      trackEvent("booking_dates_started", params);
    }
    if (!finFechasMedido.current && esFechaIsoCalendarioValida(partida) && partida > ingreso) {
      finFechasMedido.current = true;
      trackEvent("booking_dates_completed", params);
    }
  };

  // En navegaciones internas de Next.js los search params pueden estar listos
  // después del primer render. Sin esta sincronización, la landing del 18
  // entregaba septiembre en la URL, pero el calendario conservaba agosto.
  const aplicarFechasDesdeUrl = useEffectEvent((nextEntrada: string, nextSalida: string, nextAdultos: number) => {
    // calcularPrecio también actualiza la URL. Si refleja la selección actual,
    // no cancelar su petición ni borrar el precio recién recibido.
    if (nextEntrada === entrada && nextSalida === salida && nextAdultos === adultos) return;
    precioRequestRef.current += 1;
    setResultado(null);
    setLoading(false);
    setEntrada(nextEntrada);
    setSalida(nextSalida);
    setAdultos(nextAdultos);
  });
  useEffect(() => {
    aplicarFechasDesdeUrl(
      esFechaIsoCalendarioValida(entradaParam) ? entradaParam : "",
      esFechaIsoCalendarioValida(salidaParam) ? salidaParam : "",
      normalizarAdultos(adultosParam),
    );
  }, [entradaParam, salidaParam, adultosParam]);

  useEffect(() => {
    if (isMundialEvent || isSemanaSantaEvent || disponibilidad.checking) return;
    const target = sinDisponibilidad
      ? unavailableRef.current
      : ofertaDisponible && resultsRef.current;
    if (!target) return;
    const timer = setTimeout(() => {
      const immediate = window.matchMedia("(max-width: 767px), (prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: immediate ? "instant" : "smooth", block: "start" });
    }, 100);
    return () => clearTimeout(timer);
  }, [ofertaDisponible, sinDisponibilidad, disponibilidad.checking, isMundialEvent, isSemanaSantaEvent]);

  // Set default values if it's Mundial MTB event or Semana Santa
  useEffect(() => {
    if (isMundialEvent) {
      setEntrada("2026-03-26");
      setSalida("2026-03-29");
      setAdultos(4);
    } else if (isSemanaSantaEvent) {
      setEntrada("2026-04-02");
      setSalida("2026-04-05");
      setAdultos(2);
    }
  }, [isMundialEvent, isSemanaSantaEvent]);

  // Prevent past dates and ensure logical range.
  // Todas las fechas se manejan como texto YYYY-MM-DD en horario local: evita el
  // corrimiento de un día que producía new Date("YYYY-MM-DD") (que parsea en UTC).
  useEffect(() => {
    // Solo corregir cuando AMBAS fechas existen y la salida quedó antes/igual a la
    // entrada. No disparar cuando la salida está vacía (selección de rango en curso).
    if (entrada && salida && salida <= entrada) {
      const d = new Date(entrada + 'T12:00:00'); // mediodía local: inmune a UTC
      d.setDate(d.getDate() + 1);
      setSalida(d.toLocaleDateString('en-CA'));
    }
  }, [entrada, salida]);

  const visitaMedida = useRef(false);
  useEffect(() => {
    if (visitaMedida.current) return;
    visitaMedida.current = true;
    trackEvent("view_disponibilidad");
    if (fechasPrecargadas.current) trackEvent("booking_dates_prefilled");
    fetchServicios();
  }, []);

  // El retorno de Webpay redirige aquí con ?error= cuando el pago no llegó a confirmarse:
  // webpay_abort / missing_token (el huésped canceló), webpay_commit (falló la confirmación
  // con Transbank) o reserva_no_encontrada. Sin este aviso, volvía sin ningún mensaje.
  useEffect(() => {
    if (errorParam === "webpay_abort" || errorParam === "missing_token") {
      setError("El pago no se completó en Webpay y no se realizó ningún cobro. Puedes intentar tu reserva de nuevo cuando quieras.");
    } else if (errorParam === "webpay_commit") {
      setError("Hubo un problema al confirmar tu pago con Webpay. Si el cobro aparece en tu tarjeta, escríbenos por WhatsApp al +56 9 8464 3307 y lo resolvemos; si no aparece, puedes intentar tu reserva de nuevo.");
    } else if (errorParam === "reserva_no_encontrada") {
      setError("No encontramos la reserva asociada a ese pago. Por favor intenta de nuevo o escríbenos por WhatsApp al +56 9 8464 3307 si el problema persiste.");
    }
  }, [errorParam]);

  const fetchServicios = async () => {
    try {
      const { data, error } = await supabase
        .from("servicios")
        .select("*")
        .eq("activo", true)
        .order("precio", { ascending: true });

      if (error) throw error;
      if (data) setServicios(data.filter((service: Servicio) => !service.nombre.toLowerCase().includes("tinaja")));
    } catch (err) {
      console.error("Error fetching services:", err);
    }
  };

  useEffect(() => {
    // Invalidar también una petición que ya estaba en vuelo: su respuesta no
    // puede volver a mostrar el precio de una estadía anterior.
    precioRequestRef.current += 1;
    setResultado(null);
  }, [entrada, salida, adultos]);

  useEffect(() => {
    // Auto-calculate when we have valid dates
    if (entrada && salida) {
      // Debounce slightly to avoid double-firing on rapid selection
      const timer = setTimeout(() => {
        calcularPrecio();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [entrada, salida, adultos]);

  // Verificar disponibilidad REAL (un domo libre toda la estadía) al cambiar fechas/huéspedes
  useEffect(() => {
    setElegido("");
    if (!entrada || !salida || salida <= entrada) {
      setDisponibilidad({ checking: false, disponible: null, domosLibres: null, domos: [] });
      return;
    }
    let cancelado = false;
    setDisponibilidad({ checking: true, disponible: null, domosLibres: null, domos: [] });
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ from: entrada, to: salida, adultos: adultos.toString(), cercanas: "1" });
        const res = await fetch(`/api/public/disponibilidad/rango?${params}`);
        const data = await res.json();
        if (cancelado) return;
        const domos = res.ok && Array.isArray(data.domos) ? data.domos : [];
        const disponible = res.ok ? !!data.disponible : null;
        const domosLibres = res.ok && typeof data.domosLibres === "number" ? data.domosLibres : null;
        setDisponibilidad({
          checking: false,
          disponible,
          domosLibres,
          domos,
          alternativas: data.alternativas || [],
        });
        if (res.ok) {
          const searchKey = `${entrada}|${salida}|${adultos}`;
          if (availabilityTrackedRef.current !== searchKey) {
            availabilityTrackedRef.current = searchKey;
            trackEvent("availability_checked", {
              check_in: entrada,
              check_out: salida,
              guests: adultos,
              available: disponible,
              nearby_options: data.alternativas?.length || 0,
              available_domes_count: domosLibres,
              available_dome_ids: domos.map((domo: { id: string }) => domo.id).join(","),
              available_dome_names: domos.map((domo: { nombre: string }) => domo.nombre).join(","),
            });
          }
        } else {
          setError("No pudimos verificar el cupo. Vuelve a consultar tus fechas.");
          trackEvent("availability_check_failed", {
            stage: "availability_api",
            failure_reason: "http_error",
            http_status: res.status,
          });
        }
      } catch (e) {
        if (!cancelado) {
          setDisponibilidad({ checking: false, disponible: null, domosLibres: null, domos: [] });
          setError("No pudimos verificar el cupo. Vuelve a consultar tus fechas.");
          trackEvent("availability_check_failed", {
            stage: "availability_api",
            failure_reason: "network_or_parse_error",
            http_status: 0,
          });
        }
      }
    }, 400);
    return () => { cancelado = true; clearTimeout(timer); };
  }, [fechaMinimaReserva, entrada, salida, adultos, revisionCupo]);

  // Captura de lead pre-pago: apenas hay un email válido con fechas, se guarda el
  // contacto en leads_checkout. Si la persona no completa el pago, deja de ser un
  // desconocido irrecuperable. Un envío por combinación email+fechas.
  const leadCapturadoRef = useRef<string>("");
  useEffect(() => {
    const emailLimpio = email.trim().toLowerCase();
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio);
    if (!emailValido || !entrada || !salida || salida <= entrada) return;
    // El teléfono suele escribirse después del email: incluirlo en la clave permite
    // un segundo envío que completa el registro (la API lo deduplica y actualiza).
    const clave = `${emailLimpio}|${entrada}|${salida}|${telefono.trim() ? "tel" : "sin-tel"}`;
    if (leadCapturadoRef.current === clave) return;
    const timer = setTimeout(() => {
      leadCapturadoRef.current = clave;
      const utms = getStoredUTMs();
      fetch("/api/leads/capturar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailLimpio,
          telefono: telefono.trim() || null,
          fecha_inicio: entrada,
          fecha_fin: salida,
          total: calcularTotalConServicios() || null,
          landing_page: typeof window !== "undefined" ? window.location.pathname : null,
          ...utms,
        }),
      }).catch(() => { /* fire-and-forget: nunca interrumpe la reserva */ });
    }, 1500);
    return () => clearTimeout(timer);
  }, [email, telefono, entrada, salida]);

  const calcularPrecio = async () => {
    const requestId = ++precioRequestRef.current;
    let precioHttpStatus = 0;
    setLoading(true);
    setError(null);
    setResultado(null);

    console.log("🔍 Iniciando cálculo de precio:", { entrada, salida, adultos });

    const url = new URL(window.location.href);
    url.searchParams.set("entrada", entrada);
    url.searchParams.set("salida", salida);
    url.searchParams.set("adultos", adultos.toString());
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);

    try {
      const res = await fetch("/api/calcular-precio", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entrada,
          salida,
          adultos,
          cupon: "",
        }),
      });
      precioHttpStatus = res.status;

      const text = await res.text();
      if (requestId !== precioRequestRef.current) return;
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        console.error("❌ Falló parseo de JSON. Respuesta recibida:", text.substring(0, 200));
        throw new Error(`Error del servidor (no JSON). Los primeros caracteres son: ${text.substring(0, 50)}`);
      }

      if (!res.ok) {
        throw new Error(data?.error || `Error al calcular precio (HTTP ${res.status})`);
      }
      if (requestId !== precioRequestRef.current) return;
      setResultado(data);

      trackEvent("select_fechas", {
        check_in: entrada,
        check_out: salida,
        guests: adultos,
        noches: data.noches,
        temporada: data.temporada,
        total: data.total
      });

    } catch (err: unknown) {
      if (requestId !== precioRequestRef.current) return;
      console.error("❌ Error en calcularPrecio:", err);
      trackEvent("pricing_failed", {
        stage: "pricing_api",
        failure_reason: precioHttpStatus ? "http_or_parse_error" : "network_error",
        http_status: precioHttpStatus,
      });
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      if (requestId === precioRequestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!ofertaDisponible || disponibilidad.checking || precioVistoRef.current === ofertaDisponible) return;
    precioVistoRef.current = ofertaDisponible;
    trackEvent("view_pricing_result", {
      precio_noche: ofertaDisponible.precio_noche,
      total: ofertaDisponible.total,
      temporada: ofertaDisponible.temporada,
      noches: ofertaDisponible.noches,
    });
  }, [ofertaDisponible, disponibilidad.checking]);

  useEffect(() => {
    if (!ofertaDisponible || disponibilidad.disponible !== true || typeof IntersectionObserver === "undefined") return;

    const price = resultsRef.current?.querySelector("[data-offer-total]");
    const deposit = resultsRef.current?.querySelector("[data-offer-deposit]");
    const buttons = [botonPagoRef.current, botonPagoMovilRef.current];
    let priceSeen = false;
    let buttonSeen = false;
    const observer = new IntersectionObserver((entries) => {
      if (document.visibilityState !== "visible") return;
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.75) continue;
        if (entry.target === price && !priceSeen) {
          priceSeen = true;
          trackEvent("booking_price_visible");
        } else if (entry.target === deposit) {
          trackEvent("booking_deposit_visible");
        } else if (buttons.some(button => button === entry.target) && !buttonSeen) {
          buttonSeen = true;
          trackEvent("booking_payment_button_visible", {
            origen: entry.target === buttons[1] ? "barra_movil" : "ficha",
          });
        }
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.75 });

    if (price) observer.observe(price);
    if (deposit) observer.observe(deposit);
    for (const button of buttons) {
      if (button) observer.observe(button);
    }
    return () => observer.disconnect();
  }, [ofertaDisponible, disponibilidad.disponible]);

  const reservar = async () => {
    // Estado visual y bloqueo síncrono: Enter y ambos botones no deben abrir
    // dos retenciones mientras la primera solicitud sigue en vuelo.
    if (checkoutInFlightRef.current) return;
    let reservaHttpStatus = 0;
    let webpayHttpStatus = 0;
    let reservaCreadaId: string | null = null;
    let redirectingToWebpay = false;
    try {
      if (!resultado) return;

      // Bloquear si las fechas no tienen un domo libre toda la estadía
      if (disponibilidad.disponible === false) {
        trackEvent("checkout_dates_unavailable", { stage: "client_validation" });
        trackEvent("reservation_create_failed", {
          stage: "client_validation",
          failure_reason: "dates_unavailable",
          http_status: 0,
        });
        setError("Estas fechas ya no están disponibles para una estadía completa. Por favor elige otras.");
        return;
      }

      // Validate client data
      // Antes del pago se pide UN solo dato: el correo. Con el se confirma la
      // reserva y se puede recuperar a quien no termine. El nombre y el telefono
      // se piden despues, en la pagina de la reserva (GuestForm), cuando la
      // persona ya pago y no abandona. Los cuatro campos obligatorios eran la
      // ultima barrera del checkout: en agosto de 2026, 13 personas vieron el
      // precio y ninguna llego a completarlos.
      if (!email.trim()) {
        trackEvent("checkout_email_missing", { stage: "client_validation" });
        trackEvent("reservation_create_failed", {
          stage: "client_validation",
          failure_reason: "missing_email",
          http_status: 0,
        });
        setError("Ingresa tu correo para continuar al pago seguro");
        // Validación visible: marca los campos vacíos y lleva la vista al formulario
        setIntentoEnvio(true);
        emailRef.current?.focus({ preventScroll: true });
        datosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        trackEvent("checkout_email_invalid", { stage: "client_validation" });
        trackEvent("reservation_create_failed", {
          stage: "client_validation",
          failure_reason: "invalid_email_format",
          http_status: 0,
        });
        setError("Por favor ingresa un email válido");
        setIntentoEnvio(true);
        emailRef.current?.focus({ preventScroll: true });
        datosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      checkoutInFlightRef.current = true;
      setReserving(true);
      setError(null);

      const utms = getStoredUTMs();

      const res = await fetch("/api/reservas/crear", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entrada,
          salida,
          adultos,
          domo_id: domoElegido?.id,
          total: calcularTotalConServicios(),
          precio_original: resultado.precio_original,
          descuento_monto: resultado.descuento_aplicado?.monto || 0,
          // El checkout (/reserva/[id]) espera Array<{ motivo, monto }>: enviar strings sueltos rompería su render.
          descuento_detalle: resultado.descuento_aplicado
            ? [{ motivo: resultado.descuento_aplicado.tipo, monto: resultado.descuento_aplicado.monto }]
            : [],
          is_event_mundial: isMundialEvent,
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          email: email.trim().toLowerCase(),
          telefono: telefono.trim(),
          booking_traffic: bookingTraffic(),
          ...(await captureGaIdentity()),
          ...utms, // ← NUEVO: expande utm_source, utm_medium, utm_campaign, etc.
          servicios: Array.from(serviciosSeleccionados).map(id => {
            const s = servicios.find(srv => srv.id === id);
            if (!s) return null;

            const isBreakfast = s.nombre.toLowerCase().includes("desayuno");
            const isDinner = s.nombre.toLowerCase().includes("cena") || s.nombre.toLowerCase().includes("romántico") || s.nombre.toLowerCase().includes("almuerzo");
            const isTinaja = s.nombre.toLowerCase().includes("tinaja");

            // Si es desayuno, multiplica por noches por defecto.
            // Si es cena o tinaja, por defecto es 1 noche a menos que esté en nochesPorServicio.
            const multNoches = (s.multiplicador_noches || isBreakfast) && !isDinner && !isTinaja;
            const nochesParaCalculo = nochesPorServicio[id] !== undefined
              ? nochesPorServicio[id]
              : (multNoches ? (resultado.noches || 1) : 1);

            const cantidad = (s.multiplicador_personas ? adultos : 1) * nochesParaCalculo;

            return {
              id,
              precio_unitario: s.precio,
              cantidad,
              total: getServiceCost(s, adultos, resultado.noches || 1, nochesPorServicio[id])
            };
          }).filter(Boolean)
        }),
      });
      reservaHttpStatus = res.status;

      const rawReserva = await res.text();
      let data;
      try { data = JSON.parse(rawReserva); } catch { data = null; }
      if (!res.ok) {
        if (res.status === 409) setRevisionCupo(v => v + 1);
        const errorMsg = data?.error || "No pudimos iniciar la reserva. Tus fechas se mantienen; intenta nuevamente.";
        throw new Error(errorMsg);
      }
      if (!data?.id) {
        throw new Error("No pudimos iniciar la reserva. Tus fechas se mantienen; intenta nuevamente.");
      }
      reservaCreadaId = data.id;
      console.log("✅ Reserva creada con éxito:", data.id);
      trackEvent("reservation_created", {
        reserva_id: data.id,
        transaction_id: data.id,
        value: calcularTotalConServicios(),
        currency: "CLP",
        check_in: entrada,
        check_out: salida,
        guests: adultos,
        dome_id: data.domo_id,
        dome_name: data.domo_nombre,
        items: [{
          item_id: data.domo_id,
          item_name: data.domo_nombre,
          item_category: "Glamping",
          price: calcularTotalConServicios(),
          quantity: 1,
        }],
      });

      // Un único CTA: después de crear la retención, iniciar Webpay y salir
      // directamente a Transbank. /reserva/[id] queda como respaldo/reintento.
      trackEvent("click_pagar", { metodo: "webpay", origen: "disponibilidad" });
      trackEvent("payment_started", { metodo: "webpay", origen: "disponibilidad" });

      const pagoRes = await fetch("/api/pagos/webpay/crear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservaId: data.id }),
      });
      webpayHttpStatus = pagoRes.status;

      const rawPago = await pagoRes.text();
      let pago: WebpayCreateResponse | null = null;
      try {
        pago = rawPago ? (JSON.parse(rawPago) as WebpayCreateResponse) : null;
      } catch {
        pago = null;
      }

      if (pago?.review) {
        redirectingToWebpay = true;
        window.location.href = '/pago-en-revision';
        return;
      }
      if (!pagoRes.ok) {
        throw new Error(pago?.error || pago?.details || "No pudimos abrir el pago seguro.");
      }

      if (pago?.alreadyPaid && pago.redirectUrl) {
        trackEvent("webpay_redirect_started", {
          stage: "already_paid",
          value: calcularTotalConServicios(),
          currency: "CLP",
        });
        redirectingToWebpay = true;
        window.location.href = pago.redirectUrl;
        return;
      }

      if (!pago?.url || !pago.token) {
        throw new Error("Webpay no entregó los datos necesarios para continuar.");
      }

      trackEvent("webpay_token_created", {
        stage: "token_created",
        value: calcularTotalConServicios(),
        currency: "CLP",
      });
      trackEvent("begin_checkout", {
        reserva_id: data.id,
        transaction_id: data.id,
        value: calcularTotalConServicios(),
        deposit_value: Math.round(calcularTotalConServicios() * 0.5),
        currency: "CLP",
        check_in: entrada,
        check_out: salida,
        guests: adultos,
        dome_id: data.domo_id,
        dome_name: data.domo_nombre,
        items: [{
          item_id: data.domo_id,
          item_name: data.domo_nombre,
          item_category: "Glamping",
          price: calcularTotalConServicios(),
          quantity: 1,
        }],
      });

      redirectingToWebpay = true;
      // El POST a Webpay es una navegacion dura: corta cualquier envio pendiente.
      // Se espera a que GA4 confirme este ultimo evento (maximo 800 ms) para no
      // perder el tramo final del embudo, que es justo el que no se podia medir.
      await trackEventAndWait("webpay_redirect_started", {
        stage: "redirect_submit",
        reserva_id: data.id,
        transaction_id: data.id,
        value: calcularTotalConServicios(),
        currency: "CLP",
      });
      redirectToWebpay(pago.url, pago.token);
    } catch (err: unknown) {
      console.error("❌ Error en reservar:", err);
      if (reservaCreadaId) {
        trackEvent("checkout_webpay_failed", {
          stage: "webpay_create_or_redirect",
          http_status: webpayHttpStatus,
        });
        // La reserva ya existe y retiene el domo. Evitamos crear otra al reintentar:
        // la pantalla de respaldo usa el mismo ID y vuelve a iniciar Webpay.
        trackEvent("webpay_start_failed", {
          stage: "webpay_create",
          failure_reason: webpayHttpStatus ? "http_or_response_error" : "network_error",
          http_status: webpayHttpStatus,
        });
        router.push(`/reserva/${reservaCreadaId}?error=webpay_start_failed`);
      } else {
        trackEvent("checkout_reservation_failed", {
          stage: "reservation_api",
          http_status: reservaHttpStatus,
        });
        trackEvent("reservation_create_failed", {
          stage: "reservation_api",
          failure_reason: reservaHttpStatus ? "http_or_response_error" : "network_error",
          http_status: reservaHttpStatus,
        });
        setError(err instanceof Error ? err.message : "Error desconocido");
      }
    } finally {
      if (!redirectingToWebpay) {
        checkoutInFlightRef.current = false;
        setReserving(false);
      }
    }
  };

  const toggleServicio = (id: string) => {
    const newSelected = new Set(serviciosSeleccionados);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setServiciosSeleccionados(newSelected);
  };

  const getServiceCost = (s: Servicio, numAdultos: number, nochesEstadia: number, nochesEspecificas?: number) => {
    const isBreakfast = s.nombre.toLowerCase().includes("desayuno");
    const isDinner = s.nombre.toLowerCase().includes("cena") || s.nombre.toLowerCase().includes("romántico") || s.nombre.toLowerCase().includes("almuerzo");
    const isTinaja = s.nombre.toLowerCase().includes("tinaja");

    const basePrecio = s.precio;

    // Lógica de noches: Desayuno multiplica por defecto. Cena y Tinaja son 1 noche por defecto.
    const multNochesDefault = (s.multiplicador_noches || isBreakfast) && !isDinner && !isTinaja;
    const nochesParaCalculo = nochesEspecificas !== undefined
      ? nochesEspecificas
      : (multNochesDefault ? nochesEstadia : 1);

    return basePrecio * (s.multiplicador_personas ? numAdultos : 1) * nochesParaCalculo;
  };

  const calcularTotalConServicios = () => {
    if (!resultado) return 0;
    let totalServicios = 0;
    servicios.filter(s => serviciosSeleccionados.has(s.id)).forEach(s => {
      totalServicios += getServiceCost(s, adultos, resultado.noches || 1, nochesPorServicio[s.id]);
    });
    return resultado.total + totalServicios;
  };

  // Solo presentación: lo que sale de la tarjeta HOY (50% del total en pantalla).
  // La decisión se toma sobre este número, no sobre el total de la estadía.
  const abonoHoy = Math.round((calcularTotalConServicios() || 0) * 0.5);

  // Campos del formulario: ficha rectangular, foco cyan, borde rojo si el campo
  // quedó vacío tras intentar reservar.
  const inputFicha =
    "w-full px-4 py-3 bg-white border rounded-[2px] focus:outline-none focus:ring-0 focus:border-[#00ADEF] transition-colors text-sm text-[#1E1B16] placeholder:text-[#5B5348]/50";
  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const huespedesTexto = `${adultos} ${adultos === 1 ? "persona" : "personas"}`;



  return (
    <div className="min-h-screen bg-[#F7F3EC] font-sans text-[#1E1B16]">
      {/* Cabecera-documento: sobre crema, sin foto ni gradiente (esta página queda
          sin priority: el único de cada página es la portada del hero en la home). */}
      <header className="bg-[#F7F3EC] border-b border-[#1E1B16]/15 pt-28 md:pt-32 pb-8">
        <div className="mx-auto max-w-[1280px] px-5 md:px-10">
          <SectionFolio num={`Paso ${ofertaDisponible ? 2 : 1} de 2`} label="Reserva directa" />
          <p className="display-lg text-[#1E1B16] max-w-3xl" aria-hidden="true">
            Reserva tu{" "}
            <span className="italic whitespace-nowrap">
              domo
              <TriBullet className="inline-block w-3 h-2.5 ml-2 text-[#00ADEF]" />
            </span>{" "}
            en Las Trancas
          </p>
          {/* Fila de confianza tipo masthead: el "50% hoy" es el reductor de
              fricción n° 1 y se ve también en mobile. */}
          <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1.5 dato text-[#5B5348]">
            {ofertaDisponible ? <span className="font-semibold text-[#1E1B16]">
              {ofertaDisponible.noches} {ofertaDisponible.noches === 1 ? 'noche' : 'noches'} · {adultos} {adultos === 1 ? 'persona' : 'personas'} · Total ${(calcularTotalConServicios() || 0).toLocaleString("es-CL")}
            </span> : sinDisponibilidad ? <span className="font-semibold text-[#1E1B16]">Sin disponibilidad para las fechas elegidas</span> : tarifaDesde && (
              <>
                <span className="font-semibold text-[#1E1B16]">Desde ${tarifaDesde.toLocaleString("es-CL")} por noche para 2 personas en estadías de 2 noches o más. También puedes consultar por 1 noche.</span>
                <span className="text-[#5B5348]/40" aria-hidden="true">·</span>
              </>
            )}
            <span>Opiniones de huéspedes</span>
            <span className="text-[#5B5348]/40" aria-hidden="true">·</span>
            <span>Mejor precio directo, sin comisiones</span>
            <span className="text-[#5B5348]/40" aria-hidden="true">·</span>
            <span>Reserva con el 50%; paga el saldo al llegar</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-5 md:px-10 py-8 md:py-10 flex-1">
        <Stepper activeStep={ofertaDisponible ? 2 : 1} />

        <p className="dato text-[#5B5348] mb-8">
          {sinDisponibilidad ? "Consulta otras fechas" : entrada && salida ? "Revisa tu resumen y confirma" : "Selecciona tus fechas en el calendario"}
        </p>

        {/* Selección de estadía y resumen; los extras se contratan después. */}
        <div id="reservar" className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 pt-2 items-start scroll-mt-24 md:scroll-mt-28">

          {/* COL 1: 01 — Estadía */}
          {!isMundialEvent && (
            <div className="lg:col-span-6 space-y-4">
              <header className="flex items-baseline gap-3 border-b border-[#1E1B16]/15 pb-3">
                <span className="font-display italic text-lg text-[#008CBF] tabular-nums" aria-hidden="true">01</span>
                <h2 className="font-sans font-semibold text-[11px] uppercase tracking-[0.14em] text-[#1E1B16]">Estadía</h2>
                <span className="ml-auto hidden md:block caption-editorial">Huéspedes y fechas</span>
              </header>

              <section className="bg-white p-5 lg:p-6 rounded-[2px] border border-[#1E1B16]/12 space-y-6">
                <div className="space-y-2">
                  <label htmlFor="booking-guests" className="dato text-[#5B5348] block cursor-pointer">¿Cuántos huéspedes?</label>
                  <div className="relative">
                    <select
                      id="booking-guests"
                      ref={huespedesRef}
                      value={adultos}
                      onChange={(e) => { setAdultos(Number(e.target.value)); trackEvent("booking_guests_changed", {guests:Number(e.target.value), origen:"calendario"}); }}
                      className="w-full bg-white border border-[#1E1B16]/20 rounded-[2px] h-12 px-4 text-[15px] font-medium appearance-none focus:border-[#00ADEF] focus:ring-0 transition-colors outline-none text-[#1E1B16] cursor-pointer"
                    >
                      {[1, 2, 3, 4].map(n => (
                        <option key={n} value={n} className="bg-white">{n} {n === 1 ? 'persona' : 'personas'}</option>
                      ))}
                    </select>
                    <TriBullet className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none w-3 h-2.5 text-[#00ADEF] rotate-180" />
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <button type="button" onClick={enfocarCalendario} className="dato text-[#5B5348] text-left underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#00ADEF]">Selecciona tus fechas</button>
                    {/* Leyenda del calendario (los dots redondos del calendario son
                        la única excepción viva al rectangular) */}
                    <div className="flex flex-wrap items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#5B5348]">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-[#00ADEF]"></div>
                        <span className="text-[#1E1B16]">Selección</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full border border-[#1E1B16]/25 bg-white"></div>
                        <span>Libre</span>
                      </div>
                      <div className="flex items-center gap-1.5 opacity-60">
                        <div className="w-2.5 h-2.5 rounded-full bg-[#1E1B16]/10 relative border border-[#1E1B16]/10 overflow-hidden">
                          <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#1E1B16]/25 rotate-45"></div>
                        </div>
                        <span>Ocupado</span>
                      </div>
                    </div>
                  </div>
                  <div ref={calendarioRef} className="scroll-mt-28">
                  <AvailabilityCalendar
                    // Sin esto el calendario abría SIEMPRE en el mes actual, aunque
                    // el enlace trajera fechas de otro mes: quien llegaba desde la
                    // campaña de Fiestas Patrias veía agosto y no encontraba el 18
                    // de septiembre.
                    defaultMonth={entrada ? new Date(entrada + 'T12:00:00') : undefined}
                    selectedRange={{
                      from: entrada ? new Date(entrada + 'T12:00:00') : undefined,
                      to: salida ? new Date(salida + 'T12:00:00') : undefined
                    }}
                    onSelect={(range) => cambiarFechas(
                      range?.from ? format(range.from, "yyyy-MM-dd") : "",
                      range?.to ? format(range.to, "yyyy-MM-dd") : "",
                      "calendario",
                    )}
                    className="bg-transparent border-none shadow-none p-0 w-full"
                  />
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* COL 2: 02 — Extras.
              OCULTO en el checkout (decisión 19-jul-2026): cada campo extra en el
              flujo de pago mata conversión móvil, y los extras se venden mejor
              después de confirmar (WhatsApp/correo). La lógica queda intacta:
              sin selección, el total es solo alojamiento, que todos los flujos
              ya soportan. Para reactivar: quitar el `false &&`. */}
          {false && !isMundialEvent && (
            <div className="lg:col-span-6 xl:col-span-4 space-y-4">
              <header className="flex items-baseline gap-3 border-b border-[#1E1B16]/15 pb-3">
                <span className="font-display italic text-lg text-[#008CBF] tabular-nums" aria-hidden="true">02</span>
                <h2 className="font-sans font-semibold text-[11px] uppercase tracking-[0.14em] text-[#1E1B16]">Extras</h2>
                {!(entrada && salida) ? (
                  <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5B5348] border-b border-dotted border-[#5B5348]/50 pb-0.5">
                    <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0" />
                    Elige fechas primero
                  </span>
                ) : (
                  <span className="ml-auto hidden md:block caption-editorial">Packs y experiencias</span>
                )}
              </header>

              {/* Índice de servicios: fila de ficha con foto cuadrada, línea punteada
                  hasta el precio y borde izquierdo cyan al seleccionar. */}
              <section className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 transition-opacity duration-700 ${entrada && salida ? 'opacity-100' : 'opacity-40'}`}>
                {servicios.map((s) => {
                  // Usar directamente los nombres y datos de la base de datos
                  const displayNombre = s.nombre;
                  const displayDescripcion = s.descripcion;
                  let displayImage = s.image_url;

                  // Asignar imágenes basándose en palabras clave (siempre, para consistencia)
                  if (s.nombre.toLowerCase().includes("desayuno")) {
                      displayImage = "/images/Galeria/Desayuno.jpg";
                  } else if (s.nombre.toLowerCase().includes("tinaja")) {
                      displayImage = "/images/wellness/Tinaja1.jpg";
                  } else if (s.nombre.toLowerCase().includes("romántico") || s.nombre.toLowerCase().includes("cena") || s.nombre.toLowerCase().includes("pack")) {
                      displayImage = "/images/Galeria/domo-treepod-camara-19-2.jpg";
                  } else if (s.nombre.toLowerCase().includes("salida") || s.nombre.toLowerCase().includes("15:00") || s.nombre.toLowerCase().includes("checkout")) {
                      displayImage = "/images/Galeria/IMG_8987.JPG";
                  } else if (s.nombre.toLowerCase().includes("almuerzo") || s.nombre.toLowerCase().includes("relajado") || s.nombre.toLowerCase().includes("aperitivo")) {
                      displayImage = "/images/wellness/Tinaja5.jpg";
                  } else if (!displayImage || displayImage === '') {
                      displayImage = "/images/real/NODomoPrimavera.jpg";
                  }

                  const isDinner = displayNombre.includes("Cena") || s.nombre.toLowerCase().includes("cena") || s.nombre.toLowerCase().includes("romántico") || s.nombre.toLowerCase().includes("almuerzo");
                  const isTinaja = s.nombre.toLowerCase().includes("tinaja");
                  const isBreakfast = s.nombre.toLowerCase().includes("desayuno");

                  // Definimos cuántas noches mostrar por defecto en el tag
                  const multNochesDefault = (s.multiplicador_noches || isBreakfast) && !isDinner && !isTinaja;
                  const currentNoches = nochesPorServicio[s.id] !== undefined
                    ? nochesPorServicio[s.id]
                    : (multNochesDefault ? (resultado?.noches || 1) : 1);

                  const seleccionado = serviciosSeleccionados.has(s.id);

                  return (
                    <div key={s.id} className="flex flex-col gap-2">
                      <div
                        onClick={() => { if (entrada && salida) toggleServicio(s.id); }}
                        className={`group relative flex gap-4 p-4 rounded-[2px] border transition-colors cursor-pointer ${
                          seleccionado ? 'border-[#00ADEF] border-2 bg-[#F0FAFE]' : 'bg-white border-[#1E1B16]/12 hover:border-[#1E1B16]/30'
                        } ${!(entrada && salida) ? 'cursor-not-allowed grayscale' : ''}`}
                        role="checkbox"
                        aria-checked={seleccionado}
                      >
                        {/* Casillero explícito: vacío = no agregado, visto cyan = agregado */}
                        <span
                          aria-hidden="true"
                          className={`absolute top-3 right-3 w-6 h-6 rounded-[2px] border-2 flex items-center justify-center text-white text-[14px] font-bold leading-none transition-colors ${
                            seleccionado ? 'bg-[#00ADEF] border-[#00ADEF]' : 'bg-white border-[#1E1B16]/30'
                          }`}
                        >
                          {seleccionado ? '✓' : ''}
                        </span>
                        <div className="relative w-24 h-24 rounded-[2px] overflow-hidden shrink-0">
                          <Image
                            src={displayImage}
                            alt={displayNombre}
                            fill
                            sizes="96px"
                            className={`object-cover transition-transform duration-700 group-hover:scale-[1.03] ${isDinner ? 'object-[center_75%]' : ''}`}
                          />
                        </div>
                        <div className="flex-1 min-w-0 pr-7">
                          <div className="flex items-baseline gap-3">
                            <h3 className="font-display font-medium text-lg leading-tight text-[#1E1B16]">
                              {displayNombre}
                            </h3>
                            <DottedLeader />
                            <span className="font-semibold text-[15px] tabular-nums text-[#1E1B16] whitespace-nowrap">
                              ${(s.precio || 0).toLocaleString("es-CL")}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#5B5348] leading-relaxed mt-1">
                            {displayDescripcion}
                          </p>
                          {isTinaja && (
                            <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5B5348] border-b border-dotted border-[#5B5348]/50 pb-0.5">
                              <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0" />
                              Servicio adicional · ${(s.precio || 0).toLocaleString("es-CL")}
                            </span>
                          )}
                          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5B5348]">
                              {s.multiplicador_personas ? 'por persona' : 'precio fijo'}
                            </span>
                            {(s.multiplicador_noches || isDinner || isTinaja || isBreakfast) && (
                              <span className="text-[10px] text-[#5B5348] tabular-nums">
                                × {currentNoches} {currentNoches === 1 ? 'noche' : 'noches'}
                              </span>
                            )}
                            {seleccionado ? (
                              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-white bg-[#00ADEF] px-2 py-0.5 rounded-[2px]">
                                ✓ Agregado — tocar para quitar
                              </span>
                            ) : (
                              <span className="ml-auto inline-flex items-center text-[10px] font-semibold uppercase tracking-[0.1em] text-[#008CBF]">
                                + Agregar
                              </span>
                            )}
                          </div>
                          {seleccionado && resultado && (
                            <div className="mt-1.5 flex items-baseline gap-3 text-[12px]">
                              <span className="text-[#5B5348]">Subtotal</span>
                              <DottedLeader />
                              <span className="font-semibold tabular-nums text-[#1E1B16]">
                                ${getServiceCost(s, adultos, resultado.noches || 1, nochesPorServicio[s.id]).toLocaleString("es-CL")}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Selector de Noches para la Cena o Tinaja */}
                      {seleccionado && (isDinner || isTinaja) && (
                        <div className="bg-white border border-[#1E1B16]/12 border-l-4 border-l-[#00ADEF] rounded-[2px] p-4 animate-fade-in">
                          <p className="dato text-[#5B5348] mb-3">
                            {isTinaja ? "¿Cuántas noches de tinaja deseas disfrutar?" : "¿Para cuántas noches lo deseas?"}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setNochesPorServicio({ ...nochesPorServicio, [s.id]: (resultado?.noches || 1) });
                              }}
                              className={`px-3 py-2 rounded-[2px] text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors border ${currentNoches === (resultado?.noches || 1) ? 'bg-[#00ADEF] text-[#1E1B16] border-[#1E1B16]/30' : 'bg-white text-[#5B5348] border-[#1E1B16]/20 hover:border-[#1E1B16]/40'}`}
                            >
                              Toda la estadía ({resultado?.noches || 1})
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setNochesPorServicio({ ...nochesPorServicio, [s.id]: 1 });
                              }}
                              className={`px-3 py-2 rounded-[2px] text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors border ${currentNoches === 1 ? 'bg-[#00ADEF] text-[#1E1B16] border-[#1E1B16]/30' : 'bg-white text-[#5B5348] border-[#1E1B16]/20 hover:border-[#1E1B16]/40'}`}
                            >
                              Solo 1 noche
                            </button>
                            {resultado?.noches && resultado.noches > 2 && (
                              <div className="flex items-center gap-2 border border-[#1E1B16]/20 rounded-[2px] px-3 ml-auto">
                                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5B5348]/70">Noches:</span>
                                <input
                                  type="number"
                                  min="1"
                                  max={resultado.noches}
                                  value={currentNoches}
                                  onChange={(e) => {
                                    let val = parseInt(e.target.value);
                                    if (isNaN(val)) val = 1;
                                    if (val > resultado.noches) val = resultado.noches;
                                    if (val < 1) val = 1;
                                    setNochesPorServicio({ ...nochesPorServicio, [s.id]: val });
                                  }}
                                  className="w-10 bg-transparent py-2 text-center text-xs font-semibold text-[#1E1B16] outline-none tabular-nums"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </div>
          )}

          {/* COL 3: 03 — Resumen (ficha de reserva) */}
          <aside className={`lg:sticky lg:top-28 z-20 pb-24 lg:pb-0 h-fit space-y-4 ${isMundialEvent ? 'lg:col-span-12 xl:col-span-8 xl:col-start-3' : 'lg:col-span-6'}`}>
            <header className="flex items-baseline gap-3 border-b border-[#1E1B16]/15 pb-3">
              <span className="font-display italic text-lg text-[#008CBF] tabular-nums" aria-hidden="true">02</span>
              <h2 className="font-sans font-semibold text-[11px] uppercase tracking-[0.14em] text-[#1E1B16]">
                {isMundialEvent ? "Resumen Mundial MTB 2026" : "Resumen"}
              </h2>
              <span className="ml-auto hidden md:block caption-editorial">Tu reserva en un vistazo</span>
            </header>

            <div className="bg-white rounded-[2px] border border-[#1E1B16]/12 border-t-4 border-t-[#00ADEF]">
              <div className="p-5 md:p-6 space-y-5">
                {/* Tabla de leyenda: huéspedes y fechas con líneas punteadas */}
                <div className="border-b border-[#1E1B16]/12 pb-4">
                  <div className="flex items-baseline gap-3 py-1.5">
                    <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 self-center" />
                    <span className="text-[13px] font-semibold text-[#1E1B16]">Huéspedes</span>
                    <DottedLeader />
                    <button type="button" aria-label="Cambiar huéspedes" onClick={() => {
                      huespedesRef.current?.scrollIntoView({behavior:'smooth',block:'center'});
                      if (huespedesRef.current) abrirSelector(huespedesRef.current);
                    }} className="text-[13px] tabular-nums text-[#008CBF] underline decoration-dotted underline-offset-4">{adultos} {adultos === 1 ? 'persona' : 'personas'}</button>
                  </div>
                  <div className="flex items-baseline gap-3 py-1.5">
                    <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 self-center" />
                    <label htmlFor="booking-check-in" className="text-[13px] font-semibold text-[#1E1B16] cursor-pointer">Ingreso</label>
                    <DottedLeader />
                    <input type="date" id="booking-check-in" aria-label="Fecha de ingreso"
                      value={entrada} min={fechaMinimaReserva}
                      onClick={e=>abrirSelector(e.currentTarget)}
                      onChange={(e) => cambiarFechas(e.target.value, e.target.value && salida > e.target.value ? salida : "", "campo_fecha")}
                      className="w-36 min-w-0 rounded-[2px] border border-[#1E1B16]/20 bg-white px-2 py-2 text-[13px] tabular-nums text-[#1E1B16] focus:border-[#00ADEF] focus:outline-none" />
                  </div>
                  <div className="flex items-baseline gap-3 py-1.5">
                    <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 self-center" />
                    <label htmlFor="booking-check-out" className="text-[13px] font-semibold text-[#1E1B16] cursor-pointer">Salida</label>
                    <DottedLeader />
                    <input type="date" id="booking-check-out" aria-label="Fecha de salida"
                      value={salida} min={nextCalendarDate(entrada || fechaMinimaReserva)}
                      onClick={e=>abrirSelector(e.currentTarget)}
                      onChange={(e) => cambiarFechas(entrada, e.target.value, "campo_fecha")}
                      className="w-36 min-w-0 rounded-[2px] border border-[#1E1B16]/20 bg-white px-2 py-2 text-[13px] tabular-nums text-[#1E1B16] focus:border-[#00ADEF] focus:outline-none" />
                  </div>
                  {resultado && (
                    <div className="flex items-baseline gap-3 py-1.5">
                      <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 self-center" />
                      <span className="text-[13px] font-semibold text-[#1E1B16]">Estadía</span>
                      <DottedLeader />
                      <span className="text-[13px] tabular-nums text-[#1E1B16]">{resultado.noches} {resultado.noches === 1 ? 'noche' : 'noches'}</span>
                    </div>
                  )}
                  <p className="caption-editorial mt-2">
                    Ingreso desde las 16:00 hrs. · salida hasta las 12:00 hrs.
                  </p>
                </div>

                {sinDisponibilidad && (
                  <div ref={unavailableRef} className="scroll-mt-28 rounded-[2px] border border-amber-200 bg-amber-50 p-4 text-amber-900">
                    <p role="status" className="text-sm font-semibold">
                      {entrada < fechaMinimaReserva ? bookingCutoffMessage : "No hay un domo libre para toda tu estadía."}
                    </p>
                    {Boolean(disponibilidad.alternativas?.length) && (
                      <div className="mt-4 space-y-2">
                        <p className="text-sm">Con cupo para {huespedesTexto}, por la misma cantidad de noches</p>
                        {disponibilidad.alternativas?.map(option => (
                          <button type="button" key={option.entrada} className="block w-full rounded border border-amber-300 bg-white p-3 text-left text-sm"
                            onClick={() => { trackEvent("booking_alternative_selected"); cambiarFechas(option.entrada, option.salida, "alternativa"); }}>
                            Del {option.entrada.split("-").reverse().join("/")} al {option.salida.split("-").reverse().join("/")} · <strong>${option.total.toLocaleString("es-CL")} total</strong>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm font-semibold">
                      {!isMundialEvent && (
                        <button type="button" onClick={enfocarCalendario} className="min-h-11 rounded-[2px] bg-[#1E1B16] px-4 text-white">
                          Cambiar fechas
                        </button>
                      )}
                      <BookingWhatsAppLink origin="fechas_no_disponibles" alternatives className="inline-flex min-h-11 items-center underline underline-offset-4"
                      >
                        Consultar otras fechas por WhatsApp
                      </BookingWhatsAppLink>
                    </div>
                  </div>
                )}
                {entrada && salida && disponibilidad.checking && (
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5B5348] flex items-center gap-2">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Verificando disponibilidad…
                  </div>
                )}

                {/* Un solo mensaje de error visible a la vez: aquí cuando aún no hay
                    resultado (errores de Webpay o de cálculo); junto al formulario
                    cuando ya se está reservando. */}
                {error && !ofertaDisponible && !sinDisponibilidad && (
                  <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-[2px] text-xs font-medium">
                    {error}
                  </div>
                )}

                {sinDisponibilidad ? null : !resultado || !ofertaDisponible ? (
                  <button
                    onClick={() => { setRevisionCupo(v => v + 1); void calcularPrecio(); }}
                    disabled={loading || !entrada || !salida}
                    className={`${linkLine} disabled:opacity-30 disabled:cursor-not-allowed`}
                  >
                    {loading ? "Calculando…" : "Ver precio de mis fechas"}
                    <span aria-hidden="true">→</span>
                  </button>
                ) : (
                  <div ref={resultsRef} className="space-y-6 pt-1 scroll-mt-28">

                    <BookingOffer
                      nights={resultado.noches}
                      guests={adultos}
                      total={calcularTotalConServicios() || 0}
                      deposit={abonoHoy}
                    >

                      {disponibilidad.domos.length > 0 && (
                        <details className="text-sm text-[#5B5348]">
                          <summary className="cursor-pointer py-2">Con cupo: {disponibilidad.domos.map(d => d.nombre).join(", ")}</summary>
                          <label className="block">Elige un domo si tienes preferencia
                            <select className="mt-1 block min-h-11 w-full rounded border bg-white px-2" value={elegido}
                              onChange={e => { setElegido(e.target.value); if (e.target.value) trackEvent("select_dome", {dome_id:e.target.value}); }}>
                              <option value="">Cualquier domo disponible</option>
                              {disponibilidad.domos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                            </select>
                          </label>
                        </details>
                      )}

                      {/* Client Data Form */}
                      <form
                        id="booking-checkout"
                        hidden={!checkoutVisible}
                        ref={datosRef}
                        noValidate
                        onSubmit={(event) => { event.preventDefault(); void reservar(); }}
                        aria-label="Correo para confirmar tu reserva"
                        className="border border-[#1E1B16]/12 rounded-[2px] p-4 mt-2"
                      >
                        <div>
                          <label htmlFor="checkout-email" className="block dato text-[#5B5348] mb-2">Correo electrónico *</label>
                          <input
                            id="checkout-email"
                            ref={emailRef}
                            name="email"
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setError(null); }}
                            aria-invalid={intentoEnvio && !emailValido}
                            aria-describedby={error ? "checkout-help checkout-error" : "checkout-help"}
                            className={`${inputFicha} ${intentoEnvio && !emailValido ? "border-red-400" : "border-[#1E1B16]/20"}`}
                            placeholder="tu@email.com"
                          />
                        </div>

                        <p id="checkout-help" className="text-[12px] text-[#5B5348] mt-3 leading-snug">
                          Solo tu correo para ir a Webpay. Después del pago completamos tus datos.
                        </p>

                        {error && (
                          <div id="checkout-error" role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-[2px] mt-4 text-sm font-medium">
                            {error}
                          </div>
                        )}
                      </form>

                      {/* CTA principal: dice exactamente lo que se cobra hoy (el 50%
                          ya calculado en pantalla), no "Pagar ahora". */}
                      <button
                        type="submit"
                        ref={botonPagoRef}
                        form="booking-checkout"
                        aria-controls="booking-checkout"
                        onClick={(event) => {
                          trackEvent("click_reservar");
                          mostrarCorreo(event);
                        }}
                        disabled={reserving || disponibilidad.disponible === false}
                        className={`${btnPrimary} w-full mt-2 disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {reserving ? (
                          <>
                            <RefreshCw className="w-5 h-5 animate-spin" />
                            <span>Procesando…</span>
                          </>
                        ) : disponibilidad.disponible === false
                          ? "No disponible en estas fechas"
                          : abonoHoy > 0
                            ? `Pagar $${abonoHoy.toLocaleString("es-CL")} con Webpay`
                            : "Ir a Webpay"}
                      </button>

                      {/* Solo Webpay: el checkout no ofrece transferencia, así que no la prometemos aquí. */}
                      <p className="flex items-center justify-center gap-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5B5348]">
                        <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0" />
                        Pago seguro mediante Webpay Plus
                      </p>
                    </BookingOffer>
                    {/* Lo que no hace falta para decidir vive plegado. Antes esto sumaba
                        18 bloques entre el precio y el boton, y ahi se iba el 96%. */}
                    <div className="border border-[#1E1B16]/12 rounded-[2px] px-5 mt-5">
                      <Pliegue titulo="Ver el desglose del precio" abierto={verDesglose} onToggle={() => setVerDesglose(v => !v)}>
                      {/* Desglose de la estadía: líneas punteadas y números tabulares */}
                      <div className="space-y-2">
                        <div className="flex items-baseline gap-3">
                          <span className="dato text-[#5B5348]">Estadía</span>
                          <DottedLeader />
                          <span className="font-display font-medium text-lg tabular-nums text-[#1E1B16]">
                            {resultado.noches} {resultado.noches === 1 ? 'noche' : 'noches'}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-3 text-[13px]">
                          <span className="text-[#5B5348]">Valor base promedio</span>
                          <DottedLeader />
                          <span className="tabular-nums text-[#1E1B16]">
                            ${(resultado.precio_promedio || resultado.precio_noche || 0).toLocaleString("es-CL")}
                          </span>
                        </div>
  
                        {resultado.desglose && (
                          <div className="mt-2 pt-3 border-t border-[#1E1B16]/12 space-y-1.5">
                            <p className="dato text-[#5B5348] mb-2">Detalle por temporada</p>
                            {(() => {
                              const aggregated: Record<string, { name: string, nights: number, price: number, total: number, isRaw?: boolean }> = {};
                              resultado.desglose.split('|').forEach((item: string) => {
                                const parts = item.split(':');
                                if (parts.length < 2) return;
                                const name = parts[0].trim();
                                const detail = parts.slice(1).join(':').trim();
  
                                // Parse: "3 noches x $145000 = $435000"
                                const match = detail.match(/(\d+)\s+noches?\s+x\s+\$(\d+)\s+=\s+\$(\d+)/);
                                if (match) {
                                  const nights = parseInt(match[1]);
                                  const price = parseInt(match[2]);
                                  const total = parseInt(match[3]);
                                  const key = `${name}-${price}`;
  
                                  if (aggregated[key]) {
                                    aggregated[key].nights += nights;
                                    aggregated[key].total += total;
                                  } else {
                                    aggregated[key] = { name, nights, price, total };
                                  }
                                } else {
                                  aggregated[item] = { name: item, nights: 0, price: 0, total: 0, isRaw: true };
                                }
                              });
  
                              return Object.values(aggregated).map((data, idx) => (
                                <div key={idx} className="flex items-baseline gap-3 text-[12px]">
                                  <span className="text-[#5B5348]">{data.name}</span>
                                  <DottedLeader />
                                  <span className="tabular-nums text-[#1E1B16] whitespace-nowrap">
                                    {data.isRaw ? "" : `${data.nights} ${data.nights === 1 ? 'noche' : 'noches'} × $${data.price.toLocaleString("es-CL")} = $${data.total.toLocaleString("es-CL")}`}
                                  </span>
                                </div>
                              ));
                            })()}
                          </div>
                        )}
                      </div>
  
                      <div className="space-y-2">
                        {resultado.precio_original && resultado.total < resultado.precio_original && (
                          <div className="flex items-baseline gap-3 text-[13px]">
                            <span className="text-[#5B5348]">Precio original</span>
                            <DottedLeader />
                            <span className="text-[#5B5348] line-through tabular-nums">
                              ${(resultado.precio_original || 0).toLocaleString("es-CL")}
                            </span>
                          </div>
                        )}
  
                        {resultado.descuento_aplicado && (
                          <div className="space-y-1.5">
                            <p className="dato text-emerald-700">Descuentos aplicados</p>
                            <div className="flex items-baseline gap-3 text-[13px] text-emerald-700">
                              <TriBullet className="w-2 h-1.5 text-emerald-500 shrink-0 self-center" />
                              <span>{resultado.descuento_aplicado.tipo}</span>
                              <DottedLeader className="border-emerald-700/30" />
                              <span className="font-semibold tabular-nums">
                                -${(resultado.descuento_aplicado.monto || 0).toLocaleString("es-CL")}
                              </span>
                            </div>
                            <div className="flex items-baseline gap-3 text-[11px] text-emerald-700/80">
                              <span>Total ahorrado ({resultado.descuento_aplicado.porcentaje}%)</span>
                              <DottedLeader className="border-emerald-700/30" />
                              <span className="tabular-nums">
                                -${(resultado.descuento_aplicado.monto || 0).toLocaleString("es-CL")}
                              </span>
                            </div>
                          </div>
                        )}
  
                        <div className="flex items-baseline gap-3 text-sm font-semibold">
                          <span className="text-[#5B5348]">Subtotal domo</span>
                          <DottedLeader />
                          <span className="tabular-nums text-[#1E1B16]">
                            ${(resultado.total || 0).toLocaleString("es-CL")}
                          </span>
                        </div>
  
                        {Array.from(serviciosSeleccionados).length > 0 && (
                          <div className="space-y-1.5 pt-3 border-t border-[#1E1B16]/12">
                            <p className="dato text-[#5B5348]">Servicios seleccionados</p>
                            {Array.from(serviciosSeleccionados).map(id => {
                              const s = servicios.find(srv => srv.id === id);
                              if (!s) return null;
                              const costo = getServiceCost(s, adultos, resultado.noches || 1, nochesPorServicio[id]);
                              const isBreakfastSrv = s.nombre.toLowerCase().includes("desayuno");
                              const isDinnerSrv = s.nombre.toLowerCase().includes("cena") || s.nombre.toLowerCase().includes("romántico") || s.nombre.toLowerCase().includes("almuerzo");
                              const isTinajaSrv = s.nombre.toLowerCase().includes("tinaja");
                              const multNochesDefaultSrv = (s.multiplicador_noches || isBreakfastSrv) && !isDinnerSrv && !isTinajaSrv;
                              const nochesSrv = nochesPorServicio[id] !== undefined ? nochesPorServicio[id] : (multNochesDefaultSrv ? resultado.noches : 1);
                              return (
                                <div key={id} className="flex items-baseline gap-3 text-[13px]">
                                  <TriBullet className="w-2 h-1.5 text-[#00ADEF] shrink-0 self-center" />
                                  <span className="text-[#5B5348] leading-snug">
                                    {s.nombre} {nochesSrv && nochesSrv > 0 ? `(x${nochesSrv} ${nochesSrv === 1 ? 'noche' : 'noches'})` : ''}
                                  </span>
                                  <DottedLeader />
                                  <span className="tabular-nums text-[#1E1B16] whitespace-nowrap">
                                    ${(costo || 0).toLocaleString("es-CL")}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      </Pliegue>
                      <Pliegue titulo="Más detalles del domo" abierto={verIncluye} onToggle={() => setVerIncluye(v => !v)} ultimo>
                      {/* Refuerzo de valor en el punto de mayor abandono del embudo:
                          aparece después del precio y antes de pedir datos. */}
                      <section
                        aria-labelledby="valor-estadia-title"
                        className=""
                      >
                        <p className="dato text-[#008CBF] mb-2">Lo que estás reservando</p>
                        <h3
                          id="valor-estadia-title"
                          className="font-display text-[1.3rem] leading-tight text-[#1E1B16]"
                        >
                          Tu propio domo geodésico en el bosque nativo
                        </h3>
                        <div className="mt-4 space-y-2.5 text-[13px] leading-snug text-[#5B5348]">
                          <p className="flex items-start gap-2.5">
                            <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 mt-1" />
                            <span>Estufa a pellet automática para mantener el domo temperado.</span>
                          </p>
                          <p className="flex items-start gap-2.5">
                            <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 mt-1" />
                            <span>Baño privado y cocina equipada con cafetera Nespresso.</span>
                          </p>
                          <p className="flex items-start gap-2.5">
                            <TriBullet className="w-2.5 h-2 text-[#00ADEF] shrink-0 mt-1" />
                            <span>Reserva directa y atención personal de Janet y Jaime.</span>
                          </p>
                        </div>
                      </section>
                      </Pliegue>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Canal alternativo: la mayoría de las reservas reales llega por
                WhatsApp. Este botón captura al visitante que no quiere pagar
                en línea, con las fechas y huéspedes ya elegidos en el mensaje. */}
            {!sinDisponibilidad && (
              <div className="bg-white rounded-[2px] border border-[#1E1B16]/15 p-5">
                <p className="dato text-[#5B5348] mb-3">¿Prefieres reservar por WhatsApp?</p>
                <BookingWhatsAppLink origin="cotizacion" className="w-full inline-flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1fb958] text-[#1E1B16] font-semibold text-[15px] px-6 py-3 rounded-[2px] transition-colors"
                >
                  Escríbenos por WhatsApp
                </BookingWhatsAppLink>
                <p className="text-[11px] text-gray-600 mt-2 leading-snug">
                  Te atendemos en el +56 9 8464 3307.
                </p>
              </div>
            )}
          </aside>
        </div>

        {/* BARRA-FOLIO STICKY (Mobile): la cifra principal es lo que se paga HOY */}
        {ofertaDisponible && (
          <div className="lg:hidden fixed inset-x-0 bottom-0 z-[100] animate-fade-in-up">
            <div
              className="bg-white/95 backdrop-blur border-t-2 border-[#00ADEF] px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))" }}
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5B5348]">
                    Hoy pagas (50%)
                  </span>
                  <span key={abonoHoy} className="font-display font-medium text-xl leading-none tabular-nums text-[#1E1B16] whitespace-nowrap animate-fade-in">
                    ${abonoHoy.toLocaleString("es-CL")}
                  </span>
                </div>
                <div className="text-[11px] text-[#5B5348] mt-0.5">
                  {ofertaDisponible.noches} {ofertaDisponible.noches === 1 ? 'noche' : 'noches'} · Total ${(calcularTotalConServicios() || 0).toLocaleString("es-CL")}
                </div>
              </div>
              <button
                type="submit"
                ref={botonPagoMovilRef}
                form="booking-checkout"
                aria-controls="booking-checkout"
                onClick={(event) => {
                  trackEvent("click_reservar_sticky");
                  mostrarCorreo(event);
                }}
                disabled={reserving || disponibilidad.disponible === false}
                className="shrink-0 relative z-0 inline-flex items-center justify-center gap-2 bg-[#00ADEF] hover:bg-[#0098d4] text-[#1E1B16] font-semibold text-sm px-5 py-2.5 rounded-[2px] transition-all after:absolute after:inset-0 after:rounded-[2px] after:border after:border-[#1E1B16] after:translate-x-1 after:translate-y-1 after:-z-10 after:transition-transform active:after:translate-x-0 active:after:translate-y-0 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {reserving ? <RefreshCw className="w-4 h-4 animate-spin" /> : disponibilidad.disponible === false ? "No disponible" : "Ir a Webpay"}
              </button>
            </div>
          </div>
        )}

      </main>

      {/* Salida de emergencia: aparece SOLO cuando la persona se esta yendo,
          nunca junto al precio. Ahi decia "piensalo con calma" justo encima del
          boton de pagar, o sea invitaba a postergar en el momento de decidir
          (correccion de Janet, 26-ago-2026). Se apaga mientras se esta creando
          la reserva o pagando. */}
      <EnviarCotizacion
        entrada={entrada}
        salida={salida}
        adultos={adultos}
        activo={!reserving && disponibilidad.disponible !== false}
      />
    </div>
  );
}

export default function DisponibilidadPage() {
  return (
    <div className="bg-[#F7F3EC]">
      <h1 className="sr-only">Disponibilidad y reservas de domos en Valle Las Trancas</h1>
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#F7F3EC] font-display italic text-3xl text-[#1E1B16] animate-pulse">TreePod…</div>}>
        <DisponibilidadContent />
      </Suspense>
    </div>
  );
}
