import type { Metadata } from 'next';
import { precioDesde } from '@/lib/precio-desde';

export async function generateMetadata(): Promise<Metadata> {
    // Same "desde" rule as the rest of the site (2 adults, 2+ nights), so
    // Google never shows a different starting price than the page itself.
    const { precio: price } = await precioDesde();
    const priceText = price
        ? `Desde $${new Intl.NumberFormat('es-CL').format(price)}/noche`
        : 'Tarifas dinámicas según temporada';

    return {
        title: 'Domos Geodésicos en Las Trancas | TreePod Glamping',
        description: `Glamping Las Trancas con domos geodésicos. WiFi Starlink, estufa a pellet. ${priceText} en Valle Las Trancas.`,
        alternates: {
            canonical: '/domos',
        },
        openGraph: {
            title: 'Domos Geodésicos en Las Trancas | TreePod Glamping',
            description: 'Glamping Las Trancas con domos geodésicos. WiFi Starlink y estufa a pellet en Valle Las Trancas.',
            images: ['/images/hero/domo-treepod-camara-18-2.jpg'],
        },
    };
}

export default function DomosLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
