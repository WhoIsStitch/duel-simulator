// Shared by the tests: loads the engine, the cards and the scripts in Node.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import createCore, { OcgDuelMode } from '../engine/index.js';
import { DuelHost } from '../js/duel-host.js';
import { F } from '../js/const.js';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
export const cards = new Map(JSON.parse(read('data/cards.json')).map((c) => [c[F.CODE], c]));
export const lib = await createCore({ sync: true, print: () => {}, printErr: () => {} });
const cache = new Map();
export function readScript(name) {
  if (!cache.has(name)) {
    const f = ['custom/scripts/', 'data/scripts/'].map((d) => path.join(ROOT, d + name)).find(existsSync);
    cache.set(name, f ? readFileSync(f, 'utf8') : null);
  }
  return cache.get(name);
}
export const deck = (name) => JSON.parse(read(`decks/${name}.json`));
export const name = (code) => cards.get(code)?.[F.NAME] ?? String(code);
const byName = new Map(); for (const c of cards.values()) if (!byName.has(c[F.NAME]) || !c[F.ALIAS]) byName.set(c[F.NAME], c[F.CODE]);
export const code = (n) => { const c = byName.get(n); if (!c) throw new Error('no card called ' + n); return c; };
export const newHost = (opts) => new DuelHost(lib, cards, readScript, { modeMR5: OcgDuelMode.MODE_MR5, ...opts });
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
