// Geography helpers: Haversine distance, geohash (for the DynamoDB geo index) and zones.
const R = 6_371_000;
const rad = (d) => (d * Math.PI) / 180;

export function distanceMeters(lat1, lng1, lat2, lng2) {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---- geohash: a short string for a rectangle of the map; nearby points share a prefix ----
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export function geohashEncode(lat, lng, precision = 6) {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  let hash = '', bit = 0, ch = 0, even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) { ch = (ch << 1) | 1; lngMin = mid; } else { ch <<= 1; lngMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { ch = (ch << 1) | 1; latMin = mid; } else { ch <<= 1; latMax = mid; }
    }
    even = !even;
    if (++bit === 5) { hash += BASE32[ch]; bit = 0; ch = 0; }
  }
  return hash;
}

export function geohashBounds(hash) {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180, even = true;
  for (const c of hash) {
    const v = BASE32.indexOf(c);
    for (let i = 4; i >= 0; i--) {
      const bitOn = (v >> i) & 1;
      if (even) {
        const mid = (lngMin + lngMax) / 2;
        if (bitOn) lngMin = mid; else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (bitOn) latMin = mid; else latMax = mid;
      }
      even = !even;
    }
  }
  return { latMin, latMax, lngMin, lngMax };
}

// The cell itself + its 8 neighbours. With precision 6 a cell is about 1.2 km x 0.6 km,
// so a 300 m search radius always fits inside these 9 cells.
export function geohashWithNeighbors(hash) {
  const { latMin, latMax, lngMin, lngMax } = geohashBounds(hash);
  const dLat = latMax - latMin;
  const dLng = lngMax - lngMin;
  const cLat = (latMin + latMax) / 2;
  const cLng = (lngMin + lngMax) / 2;
  const cells = new Set();
  for (const y of [-1, 0, 1]) {
    for (const x of [-1, 0, 1]) {
      const lat = Math.max(-89.9999, Math.min(89.9999, cLat + y * dLat));
      let lng = cLng + x * dLng;
      if (lng > 180) lng -= 360;
      if (lng < -180) lng += 360;
      cells.add(geohashEncode(lat, lng, hash.length));
    }
  }
  return [...cells];
}

// ---- zones of Grand Tunis, used by the admin dashboard ("répartition par zone") ----
export const ZONES = [
  { name: 'Tunis Centre', lat: 36.8008, lng: 10.1800 },
  { name: 'Le Bardo', lat: 36.8092, lng: 10.1406 },
  { name: 'El Menzah', lat: 36.8420, lng: 10.1720 },
  { name: 'Ennasr', lat: 36.8580, lng: 10.1640 },
  { name: 'Ariana', lat: 36.8625, lng: 10.1956 },
  { name: 'El Ghazala', lat: 36.8960, lng: 10.1870 },
  { name: 'Les Berges du Lac', lat: 36.8380, lng: 10.2400 },
  { name: 'La Goulette', lat: 36.8183, lng: 10.3050 },
  { name: 'La Marsa', lat: 36.8782, lng: 10.3247 },
  { name: 'Ben Arous', lat: 36.7531, lng: 10.2189 },
  { name: 'La Manouba', lat: 36.8101, lng: 10.0956 },
];

export function zoneOf(lat, lng) {
  let best = null;
  for (const z of ZONES) {
    const d = distanceMeters(lat, lng, z.lat, z.lng);
    if (!best || d < best.d) best = { name: z.name, d };
  }
  return best && best.d <= 12_000 ? best.name : 'Hors Grand Tunis';
}
