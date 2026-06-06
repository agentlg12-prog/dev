/**
 * Detects the user's country via browser geolocation + free reverse-geocoding.
 * Returns null if permission denied, unavailable, or the request fails.
 */
import { geolocationAllowed } from "@/lib/consent";

export async function detectCountry(): Promise<string | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  // ePrivacy: no device location without prior consent.
  if (!geolocationAllowed()) return null;

  const coords = await new Promise<GeolocationCoordinates | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      () => resolve(null),
      { timeout: 8000, maximumAge: 60 * 60 * 1000 }
    );
  });

  if (!coords) return null;

  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=en`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return (data?.countryName as string) || null;
  } catch {
    return null;
  }
}
