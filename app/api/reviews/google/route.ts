import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const PLACE_ID = "ChIJLeBk77CVbpYROCttTaLeCpw";

// Disabled until a restricted Places key and billing/quota controls are configured.
export async function GET() {
  const key = process.env.GOOGLE_PLACES_REVIEWS_API_KEY;
  if (process.env.GOOGLE_PLACES_REVIEWS_ENABLED !== "true" || !key) {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const response = await fetch(`https://places.googleapis.com/v1/places/${PLACE_ID}`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id,rating,userRatingCount" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error("Places unavailable");
    const place = await response.json();
    if (place.id !== PLACE_ID || typeof place.rating !== "number" || place.rating < 1 || place.rating > 5 || !Number.isSafeInteger(place.userRatingCount) || place.userRatingCount < 0) throw new Error("Invalid Places response");
    return NextResponse.json({ rating: place.rating, count: place.userRatingCount }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
}
