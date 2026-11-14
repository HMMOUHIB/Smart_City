import { getItem, putItem, queryAll, setExpression, updateItem } from '../lib/db.js';
import { categoryKey } from './keys.js';

// Default categories (cahier §2). `weight` feeds the priority score; the admin can change it.
export const DEFAULT_CATEGORIES = [
  { code: 'WATER_LEAK', label: "Fuite d'eau", weight: 1.0 },
  { code: 'TRAFFIC', label: 'Problème de circulation', weight: 0.8 },
  { code: 'ROAD', label: 'Chaussée endommagée', weight: 0.7 },
  { code: 'INFRASTRUCTURE', label: 'Infrastructure publique endommagée', weight: 0.6 },
  { code: 'WASTE', label: 'Collecte des déchets', weight: 0.5 },
  { code: 'STREETLIGHT', label: 'Lampadaire / éclairage public', weight: 0.4 },
];

export const listCategories = () =>
  queryAll({ KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': 'CATEGORY' } });

export const getCategory = (code) => getItem('CATEGORY', `CAT#${code}`);

export const putCategory = ({ code, label, weight, active = true }, { onlyIfNew = false } = {}) =>
  putItem(
    { ...categoryKey(code), type: 'CATEGORY', code, label, weight, active },
    onlyIfNew ? { ConditionExpression: 'attribute_not_exists(PK)' } : undefined,
  );

export async function updateCategory(code, fields) {
  const { expression, names, values } = setExpression(fields);
  return updateItem('CATEGORY', `CAT#${code}`, {
    UpdateExpression: `SET ${expression}`,
    ConditionExpression: 'attribute_exists(PK)',
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  });
}

// Small in-memory cache: Lambda containers are reused, so most calls skip the read.
let cache = { at: 0, map: null };
export async function categoryMap() {
  if (cache.map && Date.now() - cache.at < 60_000) return cache.map;
  const items = await listCategories();
  cache = { at: Date.now(), map: Object.fromEntries(items.map((c) => [c.code, c])) };
  return cache.map;
}
export const clearCategoryCache = () => { cache = { at: 0, map: null }; };
