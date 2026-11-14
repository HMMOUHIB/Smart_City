// Pastel tone per category, shared by the incident cards and their illustration.
/** Pastel tone per category: ink (strokes), bg (card tint), a/b (the two blobs). */
export const CATEGORY_TONE = {
  WATER_LEAK: { c: '#2f7fe0', bg: '#eaf4ff', a: '#cfe4ff', b: '#9fcbff' },
  TRAFFIC: { c: '#d4521f', bg: '#fff1e8', a: '#ffdac6', b: '#ffb592' },
  ROAD: { c: '#13906a', bg: '#e9f8f1', a: '#c6eedb', b: '#8edbb9' },
  INFRASTRUCTURE: { c: '#b37600', bg: '#fff7e2', a: '#ffe6a6', b: '#ffd36c' },
  WASTE: { c: '#c9446f', bg: '#fff0f5', a: '#ffd3e1', b: '#ffaac6' },
  STREETLIGHT: { c: '#6d5fe6', bg: '#f2f0ff', a: '#dfdaff', b: '#bcb2ff' },
  OTHER: { c: '#5f6888', bg: '#f3f4f9', a: '#e0e3ee', b: '#c4c9db' },
};
export const toneOf = (code) => CATEGORY_TONE[code] || CATEGORY_TONE.OTHER;
