// Plain JavaScript (ES module) build of geoDistance.ts: same rules, no TypeScript step needed.
// Straight-line (great-circle) distance in kilometres (haversine). Not road distance.

const EARTH_RADIUS_KM = 6371;

function valid(lat, lng) {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function roundTo(value, decimals) {
  const f = 10 ** Math.max(0, Math.min(6, decimals));
  return Math.round(value * f) / f;
}

/** Distance in km rounded to `decimals` (default 2), or null when any value is missing or out of range. 0 is a real place and is accepted. */
export function distanceKm(lat1, lng1, lat2, lng2, decimals = 2) {
  if (!valid(lat1, lng1) || !valid(lat2, lng2)) return null;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return roundTo(EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)), decimals);
}

/** Same, from two {lat, lng} points. */
export function distanceBetween(a, b, decimals = 2) {
  return distanceKm(a?.lat, a?.lng, b?.lat, b?.lng, decimals);
}

/** Total km of trips that have both ends; trips with a missing end are skipped and counted. */
export function totalKm(trips, decimals = 2) {
  let km = 0, counted = 0, skipped = 0;
  for (const t of trips) {
    const d = distanceBetween(t?.from, t?.to, 6);
    if (d === null) skipped++; else { km += d; counted++; }
  }
  return { km: roundTo(km, decimals), counted, skipped };
}
