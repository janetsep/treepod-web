"use client";

import { useEffect, useState } from "react";
import { bookingTraffic } from "../lib/analytics";
import { usePathname } from "next/navigation";
import { BookingContactProvider } from "./BookingContact";
import Footer from "./Footer";
import Navbar from "./Navbar";
import TopBar from "./TopBar";
import WhatsAppButton from "./WhatsAppButton";
import RevealOnScroll from "./RevealOnScroll";
import StickyReservar from "./StickyReservar";

export default function AdminAwareLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    useEffect(() => { bookingTraffic(); }, [pathname]);
    const [heroIsVisible, setHeroIsVisible] = useState(true);
    useEffect(() => {
        if (pathname !== "/") return;
        const hero = document.getElementById("portada-domos");
        if (!hero || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(([entry]) => setHeroIsVisible(entry.isIntersecting));
        observer.observe(hero);
        return () => observer.disconnect();
    }, [pathname]);
    const hideMobileFloat = pathname === "/" && heroIsVisible;
    const isAdmin = pathname?.startsWith("/admin");
    const isLogin = pathname?.startsWith("/login");
    const isMundialRoute = pathname?.startsWith("/mundial-mtb-nevados-chillan-2026");

    // Si estamos en admin o login, NO mostramos la navegación del sitio
    if (isAdmin || isLogin) {
        return <>{children}</>;
    }

    // Layout estándar del sitio web
    return (
        <BookingContactProvider>
            <RevealOnScroll />
            <TopBar />
            <Navbar />
            <WhatsAppButton hideOnMobile={hideMobileFloat} />
            {children}
            <StickyReservar hideOnMobile={hideMobileFloat} />
            <Footer />
        </BookingContactProvider>
    );
}
