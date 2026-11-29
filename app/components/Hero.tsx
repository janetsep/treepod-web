import BookingWidget from "./BookingWidget";

export default function Hero() {
  return <section id="portada-domos" className="bg-[#F7F3EC] pt-[72px] text-[#1E1B16]">
    <div className="mx-auto max-w-[1280px] md:grid md:grid-cols-[1.35fr_1fr] md:items-center md:gap-8 md:px-8 md:py-10">
      <video controls muted playsInline preload="none" width={1080} height={916} poster="/images/hero/recorrido-treepod.jpg"
        aria-label="Recorrido por el domo, la pasarela, la sala de estar y el invernadero" className="block h-auto w-full">
        <source src="/videos/recorrido-treepod.mp4" type="video/mp4" />
      </video>
      <div className="px-4 py-3 md:p-0">
        <h1 className="sr-only md:not-sr-only md:mb-4 md:font-display md:text-4xl">Cuatro domos privados en el bosque de Las Trancas</h1>
        <BookingWidget embedded />
        <a href="#reviews" className="mt-3 block text-sm underline">4,9 · 209 reseñas</a>
      </div>
    </div>
  </section>;
}
