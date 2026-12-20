// Daha once yapilan icerikleri hatirla (data/used.json) ki ayni video tekrar uretilmesin.
import {readFileSync, writeFileSync, existsSync} from 'node:fs';

const FILE = 'data/used.json';
const MAX = 600;

export function loadUsed() {
  try {
    return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf-8')) : [];
  } catch {
    return [];
  }
}

export function usedSet() {
  return new Set(loadUsed().map((e) => e.key));
}

export function markUsed(keys, type) {
  const list = loadUsed();
  const date = new Date().toISOString().slice(0, 10);
  for (const key of keys) if (!list.some((e) => e.key === key)) list.push({key, type, date});
  writeFileSync(FILE, JSON.stringify(list.slice(-MAX), null, 1) + '\n');
}

export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((t - y0) / 86400000 + 1) / 7)}`;
}

export function hash(s) {
  let h = 5381;
  for (const c of String(s)) h = ((h << 5) + h + c.codePointAt(0)) >>> 0;
  return h.toString(36);
}
