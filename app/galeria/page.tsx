"use client";

import previews from "../domos/photo-previews.json";
import optimizedImages from "./optimized-images.json";
import heroPreview from "./hero-preview.json";
import Image from "next/image";
import Link from "next/link";
import CinematicSection from "../components/CinematicSection";
import SectionFolio from "../components/SectionFolio";
import GeoDivider from "../components/deco/GeoDivider";
import { btnPrimary, linkLine } from "../components/deco/cta";

// Proporciones para dinamismo visual
type Aspect = "portrait" | "landscape" | "square";

interface GalleryImage {
    src: string;
    alt: string;
    aspect: Aspect;
    caption?: string;
    id?: string;
    objectPosition?: string;
}

const GALLERY_IMAGES: GalleryImage[] = [
    // --- DESTACADAS (Domo & Landscape) ---
    { src: "/images/Galeria/sala-de-estar-y-comedor.webp", alt: "Pasarela de madera que lleva a la sala de estar y comedor con ventanales al bosque", caption: "Sala de estar y comedor", id: "sala-de-estar-y-comedor", aspect: "portrait" },
    { src: "/images/real/NOdomoaereo.jpeg", alt: "Vista aérea de los domos en el bosque de Las Trancas", aspect: "landscape" },
    { src: "/images/real/domo-bajo-bosque.jpg", alt: "Domo geodésico a ras del bosque nativo, entre robles y lupinos", aspect: "portrait" },
    { src: "/images/real/invernadero.jpg", alt: "Invernadero de vidrio con terraza en el bosque de TreePod", aspect: "landscape" },
    { src: "/images/real/NOdomo3Verano1.jpg", alt: "Domo TreePod en verano", aspect: "landscape" },
    { src: "/images/real/NOdomoaereo4.jpeg", alt: "Arquitectura geodésica integrada en la naturaleza", aspect: "landscape" },
    { src: "/images/Galeria/IMG_8980.JPG", alt: "Domo entre los robles al anochecer, con las primeras estrellas", aspect: "portrait", objectPosition: "center 30%" },
    { src: "/images/Galeria/IMG_8984.JPG", alt: "Cielo estrellado sobre las copas del bosque", aspect: "landscape" },

    // --- EXPERIENCIA & WELLNESS ---
    { src: "/images/real/comidatreepod.jpg", alt: "Gastronomía local en la terraza", aspect: "landscape" },
    { src: "/images/wellness/Tinaja5.jpg", alt: "Tinaja de madera en la terraza, rodeada de bosque nativo", caption: "Tinaja en el bosque", id: "tinaja-en-el-bosque", aspect: "landscape" },

    // --- INTERIORES REALES ---
    { src: "/images/interiors/interior-domo-acogedor-89-2.jpg", alt: "Cama principal bajo la cúpula del domo, con el bosque alrededor", aspect: "landscape" },
    { src: "/images/interiors/interior-domo-acogedor-84-2.jpg", alt: "Kitchenette del domo: cafetera Nespresso y amenidades TreePod", aspect: "portrait" },
    { src: "/images/interiors/interior-domo-acogedor-66-2.jpg", alt: "Copas de vino y pan en la kitchenette del domo", aspect: "landscape" },
    { src: "/images/interiors/interior-domo-acogedor-76-2.jpg", alt: "Ventana del domo hacia el bosque, con esquís a un costado", aspect: "portrait" },
    { src: "/images/interiors/interior-domo-acogedor-21-4.jpg", alt: "Cama del domo con mesa de comedor y terraza al fondo", aspect: "landscape" },

    // --- ATMOSFERA & NOCHE ---
    { src: "/images/Galeria/Domo3noche.jpeg", alt: "Domo TreePod iluminado durante la noche", aspect: "landscape" },
    { src: "/images/Galeria/domo-iluminado-noche.jpg", alt: "Resplandor del domo en la oscuridad del bosque", aspect: "portrait" },
    { src: "/images/Galeria/hero-night-2.jpg", alt: "Domo entre los árboles al caer la noche", aspect: "square" },
    { src: "/images/Galeria/domo3noche1.jpeg", alt: "Cielo nocturno sobre los Nevados de Chillán", aspect: "landscape" },
    { src: "/images/Galeria/lastrancas-exterior-domo-14-2.jpg", alt: "Río de montaña en el valle, Región de Ñuble", aspect: "portrait" },

    // --- NATURALEZA ---
    { src: "/images/Galeria/Las Trancas Bosque Nativo.jpeg", alt: "Bosque nativo con troncos caídos, Valle Las Trancas", aspect: "landscape" },
    { src: "/images/Galeria/Las Trancas Bosque Nativo 2.jpeg", alt: "Estero entre troncos caídos en el bosque nativo", aspect: "portrait" },
    { src: "/images/real/VegetacionOtono.jpg", alt: "Colores de otoño en Valle Las Trancas", aspect: "landscape" },
    { src: "/images/real/NOdomoaereo5.jpeg", alt: "Perspectiva única de Valle Las Trancas", aspect: "landscape" },
    { src: "/images/Galeria/noche-domo-iluminado-2-2.jpg", alt: "Cielo estrellado y Vía Láctea sobre el bosque", aspect: "portrait" },
];

export default function GaleriaPage() {
    return (
        <div className="bg-white text-[#1E1B16] font-sans min-h-screen">
            <CinematicSection
                image="/images/real/NOdomoaereo.jpeg"
                alt="Vista aérea de los domos TreePod en el bosque nativo de Las Trancas"
                eyebrow="La vida en el bosque"
                title="Galería TreePod"
                text="Conoce los domos y los espacios que compartimos en el bosque."
                ctaText="Ver disponibilidad"
                ctaHref="/disponibilidad"
                firstPhoto={heroPreview}
                priority
                titleAs="h1"
                photoCaption="Vista aérea, Valle Las Trancas"
            />

            <section id="recorrido-un-minuto" aria-labelledby="titulo-recorrido" className="mx-auto max-w-4xl scroll-mt-24 px-5 pt-8 md:pt-14">
                <h2 id="titulo-recorrido" className="mb-4 font-display text-3xl">TreePod en un minuto</h2>
                <video controls playsInline preload="none" width="1280" height="720"
                    aria-label="Recorrido de un minuto por los domos y espacios de TreePod"
                    className="block aspect-video w-full rounded-[2px]" poster="/images/hero/recorrido-domos-un-minuto.jpg"
                    src="/videos/recorrido-domos-un-minuto.mp4" />
            </section>

            <section id="pelicula-treepod" aria-labelledby="titulo-pelicula" className="mx-auto max-w-4xl scroll-mt-24 px-5 py-8 md:py-14">
                <h2 id="titulo-pelicula" className="mb-4 font-display text-3xl">Un recorrido por TreePod</h2>
                <video controls playsInline preload="none" width="1280" height="720"
                    aria-label="Película de TreePod con música, vistas de los domos, el invernadero y la sala de estar y comedor"
                    className="block aspect-video w-full rounded-[2px]" poster="/images/hero/portada-bosque.webp"
                    src="/videos/pelicula-treepod.mp4" />
            </section>
            <GeoDivider left="30%" />

            <main className="py-8 md:py-24 bg-white">
                {/* Cabecera editorial a la izquierda, con folio */}
                <div className="mx-auto max-w-[1280px] px-5 md:px-10 hidden md:block md:mb-20">
                    <SectionFolio num="N° 01" label="Galería TreePod" />
                    <div className="grid grid-cols-12 gap-x-4 md:gap-x-6">
                        <div className="col-span-12 lg:col-span-8">
                            <h2 className="display-lg text-[#1E1B16] mb-6">
                                La belleza de{" "}
                                <span className="italic underline decoration-[#00ADEF] decoration-[3px] underline-offset-[6px]">
                                    lo auténtico
                                </span>
                            </h2>
                            <p className="lead text-[#5B5348] max-w-2xl">
                                Un recorrido por los domos, el bosque y los espacios comunes.
                            </p>
                        </div>
                    </div>
                </div>

                <section className="mx-auto max-w-[1280px] px-5 md:px-10">
                    {/* Muro de contactos: fotos rectas con pie de foto editorial */}
                    <div className="md:columns-2 lg:columns-3 gap-5 space-y-8">
                        {GALLERY_IMAGES.map((img, index) => (
                            <figure key={img.src} id={img.id} className="break-inside-avoid scroll-mt-28">
                                <div
                                    className={`relative w-full overflow-hidden rounded-[2px] group
                                    ${img.aspect === 'portrait' ? 'aspect-[3/4]' :
                                            img.aspect === 'landscape' ? 'aspect-[4/3]' : 'aspect-square'}`}
                                >
                                    <Image
                                        alt={img.alt}
                                        src={optimizedImages[img.src as keyof typeof optimizedImages] ?? img.src}
                                        unoptimized
                                        placeholder="blur"
                                        blurDataURL={previews[img.src as keyof typeof previews]}
                                        loading={index < 4 ? "eager" : "lazy"}
                                        fill
                                        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                                        className="object-cover md:group-hover:scale-[1.03] md:transition-transform md:duration-700 ease-out"
                                        style={{ objectPosition: img.objectPosition || 'center' }}
                                    />
                                </div>
                                <figcaption className="mt-2 flex items-center gap-2">
                                    <span className="w-5 h-px bg-[#00ADEF]" aria-hidden="true" />
                                    <span className="caption-editorial">{img.caption ?? img.alt}</span>
                                </figcaption>
                            </figure>
                        ))}
                    </div>

                    <div className="mt-20">
                        <Link href="/disponibilidad" className={btnPrimary}>
                            Reservar ahora
                        </Link>
                    </div>
                </section>


                {/* Cierre editorial: texto asimétrico + CTA, sin tarjetas */}
                <section id="estilo-vida" className="mx-auto max-w-[1280px] px-5 md:px-10 mt-24 md:mt-32">
                    <SectionFolio num="N° 02" label="Domos geodésicos" />
                    <div className="grid grid-cols-12 gap-x-4 md:gap-x-6 gap-y-10 items-start">
                        <div className="col-span-12 lg:col-span-6">
                            <h2 className="display-lg text-[#1E1B16]">
                                Espacios para{" "}
                                <span className="italic underline decoration-[#00ADEF] decoration-[3px] underline-offset-[6px]">
                                    permanecer
                                </span>
                            </h2>
                        </div>
                        <div className="col-span-12 lg:col-span-5 lg:col-start-8 space-y-6">
                            <p className="text-[#5B5348] text-base md:text-lg leading-relaxed">
                                Elige tu fecha y reserva tu domo en el Valle Las Trancas.
                            </p>
                            <Link href="/disponibilidad" className={linkLine}>
                                Ver disponibilidad <span aria-hidden="true">→</span>
                            </Link>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}
