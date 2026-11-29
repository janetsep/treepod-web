import BookingWidget from "./BookingWidget";

import TourVideo from "./TourVideo";
import firstFrame from "./hero-tour-preview.json";



export default function Hero({variant = "A"}: {variant?: "A" | "B"}) {
  const aerial = variant === "B";
  const poster = aerial ? "/images/hero/portada-bosque.webp" : "/images/hero/recorrido-treepod-portada.webp";
  return <section id="portada-domos" className="bg-[#F7F3EC] pt-[72px] text-[#1E1B16]">
    <div className="mx-auto max-w-[1280px] md:grid md:grid-cols-[1.35fr_1fr] md:items-center md:gap-8 md:px-8 md:py-10">
      <link rel="preload" as="image" href={poster} fetchPriority="high" />
      <TourVideo src={aerial ? "/videos/portada-bosque-12s.mp4" : "/videos/recorrido-treepod.mp4"} label="el recorrido por TreePod" firstFrame={aerial ? undefined : firstFrame} poster={poster} />
      <div className="px-4 py-3 md:p-0">
        <h1 className="sr-only md:not-sr-only md:mb-4 md:font-display md:text-4xl">Cuatro domos privados en el bosque de Las Trancas</h1>
        <BookingWidget embedded />
        <a href="#reviews" className="mt-3 block text-sm underline">4,9 · 209 reseñas</a>
      </div>
    </div>
  </section>;
}
