const cryptoApi = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto : null;

export function makeId(prefix = 'id') {
  const id = cryptoApi ? cryptoApi.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${id}`;
}

export function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function slug(value) {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 90);
}

export function normalize(value) {
  return cleanText(value).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function localTimestamp() {
  return new Date().toISOString();
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function splitList(value) {
  return cleanText(value)
    .replace(/\s+(?:and|or)\s+/gi, ', ')
    .split(/[,;]+/)
    .map(cleanText)
    .filter(Boolean);
}

export function includesAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}
