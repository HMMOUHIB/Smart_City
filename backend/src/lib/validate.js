// Small input validators. Each throws a 400 that names the bad field.
import { badRequest } from './errors.js';

const fail = (field, message) => { throw badRequest(message, { field }); };

export function str(obj, field, { required = true, min = 1, max = 500, pattern, label = field } = {}) {
  const value = obj?.[field];
  if (value === undefined || value === null || value === '') {
    if (required) fail(field, `${label} is required`);
    return undefined;
  }
  if (typeof value !== 'string') fail(field, `${label} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length < min) fail(field, `${label} must be at least ${min} characters`);
  if (trimmed.length > max) fail(field, `${label} must be at most ${max} characters`);
  if (pattern && !pattern.test(trimmed)) fail(field, `${label} has an invalid format`);
  return trimmed;
}

export function num(obj, field, { required = true, min = -Infinity, max = Infinity, label = field } = {}) {
  const value = obj?.[field];
  if (value === undefined || value === null || value === '') {
    if (required) fail(field, `${label} is required`);
    return undefined;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) fail(field, `${label} must be a number`);
  if (n < min || n > max) fail(field, `${label} must be between ${min} and ${max}`);
  return n;
}

export function oneOf(obj, field, values, { required = true, label = field } = {}) {
  const value = obj?.[field];
  if (value === undefined || value === null || value === '') {
    if (required) fail(field, `${label} is required`);
    return undefined;
  }
  if (!values.includes(value)) fail(field, `${label} must be one of: ${values.join(', ')}`);
  return value;
}

export function bool(obj, field, { required = true, label = field } = {}) {
  const value = obj?.[field];
  if (value === undefined || value === null) {
    if (required) fail(field, `${label} is required`);
    return undefined;
  }
  if (typeof value !== 'boolean') fail(field, `${label} must be true or false`);
  return value;
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
