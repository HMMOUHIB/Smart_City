// Reverse geocoding with OpenStreetMap Nominatim (free, max 1 request/second, results cached).
// If it fails, the UI simply shows the coordinates: the address is a comfort, not a requirement.
const cache = new Map();
let last = 0;

export async function reverseGeocode(lat, lng, signal) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key);
  const wait = Math.max(0, 1100 - (Date.now() - last));
  if (wait) await new Promise((r) => setTimeout(r, wait));
  if (signal?.aborted) return null;
  last = Date.now();
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=fr&lat=${lat}&lon=${lng}`, { signal });
    if (!res.ok) return null;
    const data = await res.json();
    const a = data.address || {};
    const street = [a.house_number, a.road || a.pedestrian || a.footway].filter(Boolean).join(' ');
    const area = a.suburb || a.neighbourhood || a.city_district || a.town || a.city || '';
    const label = [street, area].filter(Boolean).join(', ') || data.display_name?.split(',').slice(0, 2).join(',') || null;
    cache.set(key, label);
    return label;
  } catch {
    return null;
  }
}
