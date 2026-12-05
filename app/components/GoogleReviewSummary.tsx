"use client";

import { useEffect, useState } from "react";

const MAPS_URL = "https://www.google.com/maps/place/?q=place_id:ChIJLeBk77CVbpYROCttTaLeCpw";

export default function GoogleReviewSummary() {
  const [summary, setSummary] = useState<{ rating: number; count: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/reviews/google", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok && response.status !== 204 ? response.json() : null)
      .then(data => { if (data && typeof data.rating === "number" && Number.isSafeInteger(data.count)) setSummary(data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="mt-4" aria-live="polite">
    {summary && <p className="font-display text-3xl text-[#1E1B16]">{summary.rating.toLocaleString("es-CL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · {summary.count.toLocaleString("es-CL")} reseñas en Google Maps</p>}
    <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-[#008CBF] underline underline-offset-4">Ver opiniones en Google Maps</a>
  </div>;
}
