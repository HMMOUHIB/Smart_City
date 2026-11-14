import { batchGet, getItem, queryAll, setExpression, transact, updateItem } from '../lib/db.js';
import { hashPassword } from '../lib/auth.js';
import { conflict } from '../lib/errors.js';
import { newId, nowIso } from '../lib/ids.js';
import { clean, emailKey, GSI, rolePk, userKey } from './keys.js';

export const publicUser = (u) => {
  if (!u) return u;
  const { passwordHash, ...rest } = clean(u);
  return rest;
};

export async function createUser({ name, email, password, role, phone, zone }) {
  const id = newId('USR');
  const createdAt = nowIso();
  const normalizedEmail = email.toLowerCase();
  const user = {
    ...userKey(id),
    type: 'USER',
    id, name, email: normalizedEmail, role, phone, zone,
    active: true,
    passwordHash: hashPassword(password),
    createdAt,
    GSI2PK: rolePk(role),
    GSI2SK: `${createdAt}#${id}`,
  };
  try {
    // Two writes in one transaction: the user and an "email lock". If the email is taken, nothing is written.
    await transact([
      { Put: { Item: { ...emailKey(normalizedEmail), type: 'EMAIL_LOCK', userId: id }, ConditionExpression: 'attribute_not_exists(PK)' } },
      { Put: { Item: user, ConditionExpression: 'attribute_not_exists(PK)' } },
    ]);
  } catch (err) {
    if (err.name === 'TransactionCanceledException') throw conflict('An account with this email already exists', { field: 'email' });
    throw err;
  }
  return user;
}

export const getUser = (id) => getItem(userKey(id).PK, 'PROFILE');

export async function findByEmail(email) {
  const lock = await getItem(emailKey(email).PK, 'LOCK');
  return lock ? getUser(lock.userId) : null;
}

export const listByRole = (role) =>
  queryAll({ IndexName: GSI.STATUS_ROLE, KeyConditionExpression: 'GSI2PK = :pk', ExpressionAttributeValues: { ':pk': rolePk(role) } });

export async function updateUser(id, fields) {
  const { expression, names, values } = setExpression(fields);
  return updateItem(userKey(id).PK, 'PROFILE', {
    UpdateExpression: `SET ${expression}`,
    ConditionExpression: 'attribute_exists(PK)',
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  });
}

export async function getUsers(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {};
  const items = await batchGet(unique.map(userKey));
  return Object.fromEntries(items.map((u) => [u.id, u]));
}
