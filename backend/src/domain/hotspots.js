// Pure rule shared by the API and the frontend mock (no AWS import).
// Open incidents for the public map: position rounded to ~100 m, category and priority only.
export const hotspots = (open, max = 80) => [...open]
  .filter((i) => Number.isFinite(i.lat) && Number.isFinite(i.lng))
  .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
  .slice(0, max)
  .map((i) => ({ lat: Math.round(i.lat * 1000) / 1000, lng: Math.round(i.lng * 1000) / 1000, categoryCode: i.categoryCode, priorityLevel: i.priorityLevel }));
