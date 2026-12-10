/**
 * Ordenamiento de sucursales por cercanía usando Google Maps Distance Matrix
 * con fallback Haversine si la API key aún no está configurada.
 */

export interface BranchCoordinates {
  code: string;
  name: string;
  address: string;
  commune: string;
  lat: number;
  lng: number;
}

export interface RankedBranch extends BranchCoordinates {
  distanceKm: number;
  durationText?: string;
  source: 'google_maps' | 'haversine_fallback';
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export async function rankBranchesByDistance(
  origin: { lat: number; lng: number },
  branches: BranchCoordinates[]
): Promise<RankedBranch[]> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (!apiKey || branches.length === 0) {
    return branches
      .map((b) => ({
        ...b,
        distanceKm: haversineKm(origin.lat, origin.lng, b.lat, b.lng),
        source: 'haversine_fallback' as const,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  const destinations = branches.map((b) => `${b.lat},${b.lng}`).join('|');
  const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${origin.lat},${origin.lng}&destinations=${encodeURIComponent(
    destinations
  )}&language=es&key=${apiKey}`;

  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    return branches
      .map((b) => ({
        ...b,
        distanceKm: haversineKm(origin.lat, origin.lng, b.lat, b.lng),
        source: 'haversine_fallback' as const,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  const data = await res.json();
  const elements = data?.rows?.[0]?.elements || [];

  return branches
    .map((b, idx) => {
      const el = elements[idx];
      const meters = el?.distance?.value;
      return {
        ...b,
        distanceKm:
          typeof meters === 'number'
            ? Math.round((meters / 1000) * 100) / 100
            : haversineKm(origin.lat, origin.lng, b.lat, b.lng),
        durationText: el?.duration?.text,
        source: typeof meters === 'number' ? ('google_maps' as const) : ('haversine_fallback' as const),
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
