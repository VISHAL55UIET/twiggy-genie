export interface Point {
  lat: number;
  lng: number;
}

export function haversineKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Assumption (ARCHITECTURE.md me likhna): city traffic me ~20 km/h => 3 min per km, minimum 5 min.
export const MINUTES_PER_KM = 3;

export function travelMinutes(km: number): number {
  return Math.max(5, Math.ceil(km * MINUTES_PER_KM));
}