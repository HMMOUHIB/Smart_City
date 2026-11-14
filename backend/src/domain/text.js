// Text similarity for French descriptions: lowercase, no accents, no stop words, light stemming, Jaccard.
const STOP_WORDS = new Set(`
a au aux avec ce ces cet cette dans de des du elle en et eux il ils je la le les leur lui ma mais me meme mes moi mon ne
nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous c d j l m n s t y
est sont ete etre avoir a ont fait faire tres plus moins depuis encore deja aussi bien tout tous toute toutes il y
ici la-bas pres devant derriere cote rue avenue
`.split(/\s+/).filter(Boolean));

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9؀-ۿ]+/g, ' ')
    .trim();
}

// Very light stemming so "lampadaires" matches "lampadaire" and "cassee" matches "casse".
const stem = (w) => w.replace(/(ees|es|ee|s|x)$/, '').replace(/e$/, '');

export function tokens(text) {
  return new Set(
    normalize(text)
      .split(' ')
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
      .map(stem)
      .filter((w) => w.length > 1),
  );
}

export function jaccard(a, b) {
  const A = a instanceof Set ? a : tokens(a);
  const B = b instanceof Set ? b : tokens(b);
  if (!A.size && !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}
