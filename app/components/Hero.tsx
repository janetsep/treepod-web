import BookingWidget from "./BookingWidget";
import GeoArc from "./deco/GeoArc";
import HeroCarousel from "./HeroCarousel";

export default function Hero() {
  return (
    <section id="portada-domos" className="relative overflow-hidden bg-[#1E1B16] pt-[72px] text-white md:min-h-[100dvh] md:pt-0">
      <div className="relative aspect-[3/2] md:absolute md:inset-0 md:aspect-auto">
        <HeroCarousel />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[55%] bg-gradient-to-t from-[#1E1B16]/85 via-[#1E1B16]/15 to-transparent md:block" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-36 bg-gradient-to-b from-[#1E1B16]/50 to-transparent md:block" />
      </div>
      <GeoArc className="pointer-events-none absolute bottom-0 right-0 hidden w-[420px] max-w-[70vw] text-white/25 md:block" />

      {/* Pie de foto vertical, borde derecho */}
      <span
        className="absolute right-3 bottom-24 z-10 hidden md:block [writing-mode:vertical-rl] text-[10px] tracking-[0.12em] uppercase text-white/70"
        aria-hidden="true"
      >
        Domo en bosque nativo, Valle Las Trancas
      </span>

      <div className="relative z-10 mx-auto max-w-[1280px] flex flex-col bg-[#F7F3EC] px-5 text-[#1E1B16] md:min-h-[100dvh] md:bg-transparent md:px-10 md:text-white">
        {/* Masthead: cabecera tipográfica con los datos duros del camino */}
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm text-[#5B5348] md:mt-36 md:border-b md:border-white/30 md:pb-3 md:text-white">
          <span>Valle Las Trancas — Ñuble, Chile</span>
          <span className="hidden sm:inline">Ruta N-55 · Km 72</span>
          <a href="#reviews" className="hover:text-[#00ADEF] transition-colors">
            4,9 · 209 reseñas
          </a>
        </div>

        {/* Cuerpo de portada: titular a sangre + ficha de reserva */}
        <div className="flex-1 grid grid-cols-12 gap-x-4 md:gap-x-6 gap-y-4 md:gap-y-8 items-end content-end pb-8 pt-3 md:pt-10">
          <div className="col-span-12 lg:col-span-8">
            <h1 className="font-normal text-[clamp(1.8rem,6.5vw,2.4rem)] leading-tight tracking-[-0.02em] !text-[#1E1B16] md:text-[clamp(2.4rem,7vw,6.5rem)] md:leading-[0.98] md:!text-white md:drop-shadow-[0_2px_20px_rgba(30,27,22,0.7)]">
              <span className="block">Cuatro domos privados</span>
              <span className="block italic text-[#006F97] md:text-[#00ADEF]">en el bosque de Las Trancas.</span>
            </h1>
            <p className="mt-1 max-w-xl text-base text-[#5B5348] md:mt-3 md:text-white/90 md:drop-shadow-[0_2px_12px_rgba(30,27,22,0.7)]">
              Para 1 a 4 personas por domo.<span className="hidden md:inline"> Somos Janet y Jaime. Te esperamos en el Km 72.</span>
            </p>
            {/* Fila de confianza: sin repetir lo que ya dice la nota de la ficha */}
            <div className="mt-4 hidden md:flex flex-wrap items-center gap-x-3 gap-y-1 text-white/80 text-[12px] font-medium">
              <span>Mejor precio directo</span>
              <span className="text-white/40" aria-hidden="true">
                ·
              </span>
              <span>Registro SERNATUR N° 36805</span>
            </div>
          </div>

          <div className="col-span-12 lg:col-span-4 lg:col-start-9 self-end">
            <BookingWidget embedded />
          </div>
        </div>
      </div>
    </section>
  );
}
