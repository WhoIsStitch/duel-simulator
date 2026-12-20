// Card data, card wording and drawing a card face.
import { F, TYPE, LOC } from './const.js';
import { renderCard, loadFonts, CARD_W, CARD_H } from './card-render.js';

export const DB = new Map();
export let STR = { system: {}, victory: {}, counter: {}, setname: {} };
let ownArt = new Set();

export async function loadData(onProgress) {
  const get = (url) => getJSON(url);
  const [cards, strings, art] = await Promise.all([get('data/cards.json'), get('data/strings.json'), get('custom/art/index.json').catch(() => [])]);
  for (const c of cards) DB.set(c[F.CODE], c);
  STR = strings; ownArt = new Set(art); onProgress?.(1);
}

// GitHub Pages sometimes answers 503 for a moment, so a failed request is tried again before giving up.
export async function getJSON(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      if (i >= tries) throw new Error(`${url} could not be loaded (${r.status})`);
    } catch (e) {
      if (i >= tries) throw e;
    }
    await new Promise((done) => setTimeout(done, 400 * i));
  }
}
export const isCustom = (code) => code >= 912000000 && code < 913000000;
export const cardName = (code) => DB.get(code)?.[F.NAME] ?? (code ? 'Card ' + code : 'Face-down card');
export const sys = (id, ...args) => fill(STR.system[id] ?? '', args);
function fill(text, args) { let i = 0; return text.replace(/%ls|%d|%X/g, () => args[i++] ?? ''); }

/** Text for an engine description number: either a system string or one of a card's own prompts. */
export function describe(d, ...args) {
  if (!d) return '';
  const code = Math.floor(d / 1048576), i = d % 1048576;
  return code === 0 ? sys(i, ...args) : DB.get(code)?.[F.STRS]?.[i] ?? '';
}

const RACES = ['Warrior', 'Spellcaster', 'Fairy', 'Fiend', 'Zombie', 'Machine', 'Aqua', 'Pyro', 'Rock', 'Winged Beast', 'Plant', 'Insect', 'Thunder', 'Dragon', 'Beast', 'Beast-Warrior', 'Dinosaur', 'Fish', 'Sea Serpent', 'Reptile', 'Psychic', 'Divine-Beast', 'Creator God', 'Wyrm', 'Cyberse', 'Illusion'];
export const ATTRS = ['EARTH', 'WATER', 'FIRE', 'WIND', 'LIGHT', 'DARK', 'DIVINE'];
export const ATTR_COLORS = { EARTH: '#b9854a', WATER: '#4aa3e0', FIRE: '#ff6a2b', WIND: '#4cc27a', LIGHT: '#f4cf4d', DARK: '#a066d6', DIVINE: '#e8c15a' };
export const raceName = (bit) => RACES[Math.round(Math.log2(bit))] ?? '?';
export const attrName = (bit) => ATTRS[Math.round(Math.log2(bit))] ?? '?';
export const ARROWS = { 0x40: '↖', 0x80: '↑', 0x100: '↗', 0x8: '←', 0x20: '→', 0x1: '↙', 0x2: '↓', 0x4: '↘' };

export function frameOf(c) {
  const t = c[F.TYPE];
  if (t & TYPE.SPELL) return 'spell';
  if (t & TYPE.TRAP) return 'trap';
  if (t & TYPE.LINK) return 'link';
  if (t & TYPE.XYZ) return 'xyz';
  if (t & TYPE.SYNCHRO) return 'synchro';
  if (t & TYPE.FUSION) return 'fusion';
  if (t & TYPE.RITUAL) return 'ritual';
  if (t & TYPE.TOKEN) return 'token';
  return t & TYPE.EFFECT ? 'effect' : 'normal';
}

export function typeLine(c) {
  const t = c[F.TYPE];
  const has = (bit, word) => (t & bit ? [word] : []);
  if (t & (TYPE.SPELL | TYPE.TRAP)) {
    const kind = [...has(TYPE.QUICKPLAY, 'Quick-Play'), ...has(TYPE.CONTINUOUS, 'Continuous'), ...has(TYPE.EQUIP, 'Equip'), ...has(TYPE.FIELD, 'Field'), ...has(TYPE.RITUAL, 'Ritual'), ...has(TYPE.COUNTER, 'Counter')][0] ?? 'Normal';
    return `${kind} ${t & TYPE.SPELL ? 'Spell' : 'Trap'}`;
  }
  return [raceName(c[F.RACE]), ...has(TYPE.FUSION, 'Fusion'), ...has(TYPE.SYNCHRO, 'Synchro'), ...has(TYPE.XYZ, 'Xyz'), ...has(TYPE.LINK, 'Link'), ...has(TYPE.RITUAL, 'Ritual'), ...has(TYPE.PENDULUM, 'Pendulum'),
    ...has(TYPE.TOON, 'Toon'), ...has(TYPE.SPIRIT, 'Spirit'), ...has(TYPE.UNION, 'Union'), ...has(TYPE.GEMINI, 'Gemini'), ...has(TYPE.FLIP, 'Flip'), ...has(TYPE.TUNER, 'Tuner'), ...(t & TYPE.EFFECT ? ['Effect'] : t & TYPE.TOKEN ? ['Token'] : ['Normal'])].join(' / ');
}
export function levelLine(c) {
  const t = c[F.TYPE], n = c[F.LEVEL] & 0xff;
  if (!(t & TYPE.MONSTER)) return '';
  if (t & TYPE.LINK) return `Link ${n} ${Object.entries(ARROWS).filter(([b]) => c[F.DEF] & b).map(([, a]) => a).join(' ')}`;
  const scale = t & TYPE.PENDULUM ? `  ◆ Scale ${(c[F.LEVEL] >> 24) & 0xff}` : '';
  return `${t & TYPE.XYZ ? 'Rank' : 'Level'} ${n}${scale}`;
}
export const stat = (n) => (n === -2 || n === undefined ? '?' : n);
export function statLine(c) {
  if (!(c[F.TYPE] & TYPE.MONSTER)) return '';
  return c[F.TYPE] & TYPE.LINK ? `ATK ${stat(c[F.ATK])}` : `ATK ${stat(c[F.ATK])}  /  DEF ${stat(c[F.DEF])}`;
}

// ---- pictures
// The Agniranga cards have no finished art yet, so they get a matchbox label: sun rays and a chess piece.
const PIECES = {
  1: ['♚', '🏮', '#8f1d1d', '#f2a33a'], 2: ['♟', '✨', '#b4321f', '#ffd166'], 3: ['♟', '🕯️', '#8c3b12', '#ffb35c'], 4: ['♟', '🔥', '#7a1f1f', '#ff8a4c'], 5: ['♟', '🌑', '#2c2430', '#c9a27e'],
  6: ['♛', '🪔', '#7b1650', '#ffc857'], 7: ['♛', '👑', '#5b0f3c', '#ffd86b'], 8: ['♞', '🐎', '#1d5c63', '#ffd166'], 9: ['♝', '🐘', '#274b8a', '#ffcf70'], 10: ['♜', '🎡', '#6b3a12', '#ffc04d'],
  11: ['♞', '🎠', '#0f5a4b', '#ffe08a'], 12: ['♝', '🐘', '#37306b', '#ffdf8e'], 13: ['♜', '🪁', '#174a7c', '#ffd98a'], 14: ['♟', '⬆️', '#8f1d1d', '#ffe39a'], 15: ['♜', '🔁', '#5a2d0c', '#ffd166'], 16: ['♟', '🎭', '#54143b', '#ffb8d2'], 17: ['♛', '🦉', '#3d2a12', '#ffd98a'],
};
// Boogie Down: a mirror ball and a neon colour for each card.
const DISCO = {
  1: ['🪩', '#2a0f4a', '#d77bff'], 2: ['🕺', '#2b0e3f', '#ffd166'], 3: ['🎧', '#13173f', '#5fd3ff'], 4: ['💃', '#3b0d33', '#ff7ad9'], 5: ['🚪', '#1f1838', '#ffb14a'], 6: ['🛼', '#122a3a', '#7dffb0'],
  7: ['🌹', '#3d0a17', '#ff4d5e'], 8: ['🔗', '#0d1d48', '#58a6ff'], 9: ['🌀', '#0c3320', '#4dff88'], 10: ['🚂', '#3d1c06', '#ff9a3c'], 11: ['👹', '#1b0b2a', '#ffe14d'], 12: ['🎉', '#2c0f45', '#ff8cf0'],
  13: ['🪑', '#25103d', '#c08cff'], 14: ['🌙', '#120f30', '#9fb4ff'], 15: ['🔄', '#2a1036', '#ffc46b'], 16: ['💡', '#141414', '#fff3a6'], 99: ['👟', '#1d0f2e', '#b98bff'],
};
function discoArt(n) {
  const [icon, dark, neon] = DISCO[n] ?? ['🪩', '#222', '#ddd'];
  let dots = '';
  for (let i = 0; i < 26; i++) { const x = (i * 97) % 380 + 10, y = (i * 61) % 380 + 10, r = 3 + (i % 4) * 2; dots += `<circle cx="${x}" cy="${y}" r="${r}"/>`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 400 400"><rect width="400" height="400" fill="${dark}"/><g fill="${neon}" opacity=".35">${dots}</g><circle cx="200" cy="210" r="118" fill="none" stroke="${neon}" stroke-width="10"/><circle cx="200" cy="210" r="96" fill="${neon}" opacity=".18"/><text x="200" y="262" font-size="150" text-anchor="middle">${icon}</text><rect x="10" y="10" width="380" height="380" fill="none" stroke="${neon}" stroke-width="6" rx="18"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
// Halcyon: a kingfisher-blue crest with one emblem for each card.
const CREST = {
  1: ['📯', '#0d3b5c'], 2: ['🛡️', '#124a57'], 3: ['🔱', '#0f3d6e'], 4: ['🗼', '#1b3550'], 5: ['🚩', '#0c4a6e'], 6: ['🤝', '#143d4f'], 7: ['📣', '#0e3a5a'],
  8: ['⚔️', '#10345e'], 9: ['☀️', '#0c4359'], 10: ['🌘', '#151f45'], 11: ['👑', '#0a2f52'],
};
function halcyonArt(n) {
  const [icon, dark] = CREST[n] ?? ['🐦', '#123'];
  let waves = '';
  for (let i = 0; i < 6; i++) waves += `<path d="M0 ${300 + i * 18} Q100 ${285 + i * 18} 200 ${300 + i * 18} T400 ${300 + i * 18}" fill="none" stroke="#7fd6ff" stroke-width="4" opacity="${0.5 - i * 0.07}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 400 400"><rect width="400" height="400" fill="${dark}"/><circle cx="200" cy="170" r="150" fill="#f6b04a" opacity=".22"/>${waves}<path d="M200 60 L300 100 L290 230 Q260 300 200 330 Q140 300 110 230 L100 100 Z" fill="#1f8fc4" stroke="#ffd27a" stroke-width="8"/><text x="200" y="245" font-size="120" text-anchor="middle">${icon}</text><rect x="10" y="10" width="380" height="380" fill="none" stroke="#ffd27a" stroke-width="6" rx="10"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
// Ace♡Soul and Alia Terra: warm stained glass for the bound "Ace♡Soul" cards, grey forest and teal lights for the rest.
const BIGTOP = {
  1: '🗡️', 2: '🃏', 3: '🕯️', 4: '🎭', 5: '🕸️', 6: '📦', 7: '🎪', 8: '♥️', 9: '🚪', 10: '🔔',
  11: '🎭', 12: '🐉', 13: '🔔', 14: '🦂', 15: '🐙', 16: '🔔', 17: '🐙', 18: '🎟️', 19: '🔁', 20: '🎩',
};
const SOUL_CARDS = new Set([1, 2, 11, 12, 13, 14, 15]);
function bigTopArt(n) {
  const icon = BIGTOP[n] ?? '🎪', warm = SOUL_CARDS.has(n);
  const [bg, glow, edge] = warm ? ['#3a0d14', '#ff9a3c', '#f3c969'] : ['#1d2426', '#4fe3d0', '#9fb3b0'];
  let stripes = '';
  for (let i = 0; i < 8; i++) stripes += `<path d="M200 40 L${i * 50} 400 L${i * 50 + 25} 400 Z" fill="${warm ? '#c0263a' : '#3b4a4c'}" opacity=".35"/>`;
  let lights = '';
  for (let i = 0; i < 14; i++) lights += `<circle cx="${(i * 97) % 380 + 10}" cy="${(i * 61) % 360 + 20}" r="${3 + (i % 3)}" fill="${glow}" opacity=".7"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 400 400"><rect width="400" height="400" fill="${bg}"/>${stripes}${lights}<circle cx="200" cy="215" r="112" fill="${glow}" opacity=".18"/><text x="200" y="265" font-size="140" text-anchor="middle">${icon}</text><rect x="10" y="10" width="380" height="380" fill="none" stroke="${edge}" stroke-width="6" rx="14"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
export function setCodeOf(code) {
  if (!isCustom(code)) return '';
  const n = code % 1000;
  if (n >= 300) return 'ACES-EN' + String(n - 300).padStart(3, '0');
  if (n >= 200) return 'HALC-EN' + String(n - 200).padStart(3, '0');
  return n >= 100 ? (n === 199 ? 'BOOG-ENTKN' : 'BOOG-EN' + String(n - 100).padStart(3, '0')) : 'AGNI-EN' + String(n).padStart(3, '0');
}
const artCache = new Map();
function labelArt(code) {
  if (artCache.has(code)) return artCache.get(code);
  if (code % 1000 >= 300) { const u = bigTopArt(code % 1000 - 300); artCache.set(code, u); return u; }
  if (code % 1000 >= 200) { const u = halcyonArt(code % 1000 - 200); artCache.set(code, u); return u; }
  if (code % 1000 >= 100) { const u = discoArt(code % 1000 - 100); artCache.set(code, u); return u; }
  const [piece, charm, dark, light] = PIECES[code % 1000] ?? ['♟', '🎴', '#444', '#ddd'];
  let rays = '';
  for (let i = 0; i < 24; i += 2) { const a = (i / 24) * 6.2832, b = ((i + 1) / 24) * 6.2832; rays += `<path d="M200 215L${200 + 420 * Math.cos(a)} ${215 + 420 * Math.sin(a)}L${200 + 420 * Math.cos(b)} ${215 + 420 * Math.sin(b)}Z"/>`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 400 400"><rect width="400" height="400" fill="${dark}"/><g fill="${light}" opacity=".28">${rays}</g><circle cx="200" cy="215" r="122" fill="${light}"/><circle cx="200" cy="215" r="108" fill="none" stroke="${dark}" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round"/><text x="200" y="282" font-size="190" text-anchor="middle" fill="${dark}" font-family="'Segoe UI Symbol','Noto Sans Symbols2','DejaVu Sans',serif">${piece}&#xFE0E;</text><text x="318" y="106" font-size="66" text-anchor="middle">${charm}</text><rect x="10" y="10" width="380" height="380" fill="none" stroke="${light}" stroke-width="6"/></svg>`;
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  artCache.set(code, url);
  return url;
}

// Official pictures are never stored in this project. The browser fetches a picture the first
// time a card is seen and keeps its own copy for a month. With this off, cards show a plain coloured panel.
let official = true;
export const setOfficialArt = (on) => { official = on; };
const pending = new Map();
function officialArt(code) {
  const url = `https://images.ygoprodeck.com/images/cards_cropped/${code}.jpg`;
  return new Promise((done) => { const img = new Image(); img.onload = () => done(url); img.onerror = () => done(null); img.src = url; });
}
export function artFor(code) {
  if (ownArt.has(code)) return Promise.resolve(`custom/art/${code}.jpg`);
  if (isCustom(code)) return Promise.resolve(labelArt(code));
  if (!official || !code) return Promise.resolve(null);
  if (!pending.has(code)) pending.set(code, officialArt(code));
  return pending.get(code);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
export { esc };

// ---- card faces, drawn by the Card Maker's own code on its own templates
const LINK_NAMES = { 0x40: 'top_left', 0x80: 'top', 0x100: 'top_right', 0x8: 'left', 0x20: 'right', 0x1: 'bottom_left', 0x2: 'bottom', 0x4: 'bottom_right' };
function asDesign(c, artUrl) {
  const t = c[F.TYPE], kind = typeLine(c).replace(/ (Spell|Trap)$/, '');
  return {
    frame: frameOf(c), name: c[F.NAME], nameColor: 'auto', attribute: t & 1 ? attrName(c[F.ATTR]) : '', level: c[F.LEVEL] & 0xff, typeLine: t & 1 ? `[${typeLine(c).replace(/ \/ /g, '/')}]` : '',
    atk: stat(c[F.ATK]), def: stat(c[F.DEF]), links: t & TYPE.LINK ? Object.entries(LINK_NAMES).filter(([b]) => c[F.DEF] & b).map(([, n]) => n) : [], spellType: kind, trapType: kind,
    effect: c[F.DESC], art: artUrl ? { src: artUrl } : null, setCode: setCodeOf(c[F.CODE]),
  };
}
const SMALL_W = 248, SMALL_H = Math.round((SMALL_W * CARD_H) / CARD_W);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const small = new Map(), large = new Map();
let fonts; const desks = { mini: { line: Promise.resolve() }, full: { line: Promise.resolve() } };
// One card is drawn at a time per size, so the big picture never waits behind a page of small ones. Small copies are kept for every card seen, large ones only for the last few.
function drawn(code, size) {
  const keep = size === 'full' ? large : small;
  if (!keep.has(code)) {
    const desk = desks[size === 'full' ? 'full' : 'mini'];
    keep.set(code, (desk.line = desk.line.catch(() => {}).then(async () => {
      await (fonts ??= loadFonts());
      const work = desk.sheet ??= canvas(CARD_W, CARD_H);
      await renderCard(work.getContext('2d'), asDesign(DB.get(code), await artFor(code)));
      const out = size === 'full' ? canvas(CARD_W, CARD_H) : canvas(SMALL_W, SMALL_H), g = out.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(work, 0, 0, out.width, out.height);
      return out;
    })));
    if (keep === large && keep.size > 14) keep.delete(keep.keys().next().value);
  }
  return keep.get(code);
}
export const forgetFaces = () => { small.clear(); large.clear(); pending.clear(); };

/** A card face. size: 'mini' for the table, 'full' for the reading panel and the zoom view. */
export function face(code, size = 'mini') {
  const el = document.createElement('div'), c = DB.get(code);
  if (!c) { el.className = `face ${size} unknown`; el.textContent = '?'; return el; }
  el.className = `face ${size} f-${frameOf(c)}`;
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', c[F.NAME]);
  drawn(code, size).then((src) => { const cv = canvas(src.width, src.height); cv.getContext('2d').drawImage(src, 0, 0); el.replaceChildren(cv); el.classList.add('ready'); })
    .catch((e) => { console.warn('card picture', code, e); el.textContent = c[F.NAME]; });
  return el;
}

/** Everything there is to read about a card, as real text that can be made any size. */
export function infoHTML(code, live, ask) {
  const c = DB.get(code);
  if (!c) return `<h2>Face-down card</h2><p class="muted">You can't see this card yet.</p>`;
  const t = c[F.TYPE], mon = t & 1, sets = c[F.SETS].map((s) => STR.setname[s]).filter(Boolean);
  const changed = (now, base) => (now > base ? 'up' : now < base ? 'down' : '');
  const cls = [mon ? `<b style="color:${ATTR_COLORS[attrName(c[F.ATTR])]}">${attrName(c[F.ATTR])}</b>` : '', levelLine(c), typeLine(c)].filter(Boolean).join(' · ');
  let stats = statLine(c);
  if (live && mon && live.atk !== undefined) stats = `ATK <span class="${changed(live.atk, c[F.ATK])}">${stat(live.atk)}</span>${t & TYPE.LINK ? '' : `  /  DEF <span class="${changed(live.def, c[F.DEF])}">${stat(live.def)}</span>`}`;
  const notes = [];
  if (live?.disabled) notes.push('Its effects are negated.');
  if (live?.overlay?.length) notes.push('Materials: ' + live.overlay.map(cardName).map(esc).join(', '));
  for (const [k, v] of Object.entries(live?.counters ?? {})) notes.push(`${v} × ${esc(STR.counter[k] ?? 'Counter')}`);
  return `<h2>${esc(c[F.NAME])}</h2><p class="line">${cls}</p>${mon ? `<p class="statline">${stats}</p>` : ''}${notes.map((x) => `<p class="note">${x}</p>`).join('')}<p class="text">${marked(c[F.DESC], ask ? focusOf(code, ask) : -1)}</p>${sets.length ? `<p class="muted">Archetype: ${sets.map(esc).join(', ')}</p>` : ''}`;
}
// Each sentence of an effect starts on its own line in the reader, because a wall of text is hard to read.
const BREAK = /\. (?=(You can|If|When|During|Once|While|Your|Cannot|Each|At the|This card|Only|\(Quick))/g;
/** The card text cut into the lines the reader shows: [[paragraph, sentence], ...] */
function parts(text) { return String(text ?? '').split('\n').map((para) => para.replace(BREAK, '.\u0000').split('\u0000')); }
function marked(text, focus = -1) {
  let n = 0;
  return parts(text).map((para) => para.map((x) => { const html = esc(x).replace(/(\(Quick Effect\))/g, '<b>$1</b>').replace(/(Once per turn|You can only [^.]*per turn[^.]*\.)/g, '<i>$1</i>'); return n++ === focus ? `<mark class="focus">${html}</mark>` : html; }).join('<br>')).join('<br>');
}
// Which line of a card's text a question is about, from the words of the question ("Add 1 card", "Draw 1 card"...).
const STOP = new Set('the a an of to from your you this that card cards it its can and or in on with for by is be use effect effects activate do want one 1 2 3 monster monsters'.split(' '));
const stem = (w) => w.toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
const words = (t) => [...new Set(String(t).split(/[\s"'(),.;:!?]+/).filter((w) => w && !STOP.has(w.toLowerCase())).map(stem).filter((w) => w.length > 2))];
export function focusOf(code, d) {
  const c = DB.get(code); if (!c || !d) return -1;
  if (typeof d === 'object') return d.line ?? -1;
  const ask = words(describe(d)); if (!ask.length) return -1;
  const lines = parts(c[F.DESC]).flat(), bags = lines.map((l) => new Set(words(l)));
  let best = -1, top = 0;
  bags.forEach((bag, i) => { if (/^\d+\+? .*(monsters?|Tuner)/i.test(lines[i]) && i === 0 && c[F.TYPE] & 0x4802040) return; // the material line of an Extra Deck monster
    let score = 0; for (const w of ask) if (bag.has(w)) score += 1 / bags.filter((b) => b.has(w)).length;
    if (score > top + 1e-9) { top = score; best = i; } });
  return top >= 0.5 ? best : -1;
}
/** For a trigger the engine names only as "use the effect?": the line whose condition matches what just happened. */
export function focusByEvent(code, tests) {
  const c = DB.get(code); if (!c) return -1;
  const lines = parts(c[F.DESC]).flat();
  for (const re of tests) { const i = lines.findIndex((l) => re.test(l.split(/[:;]/)[0])); if (i >= 0) return i; }
  return -1;
}
/** The text of the line a question is about, for showing next to the question. */
export function focusText(code, d) { const i = focusOf(code, d), c = DB.get(code); // d: a description, or { line }
  return i >= 0 && c ? parts(c[F.DESC]).flat()[i] : ''; }

/** Find cards by name or text for the deck editor and "declare a card name". */
export function search(q, { limit = 60, filter = () => true } = {}) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean), a = [], b = [];
  if (!words.length) return [];
  for (const c of DB.values()) {
    if (c[F.ALIAS] && Math.abs(c[F.ALIAS] - c[F.CODE]) < 20) continue;
    if (!filter(c)) continue;
    const nm = c[F.NAME].toLowerCase();
    if (words.every((w) => nm.includes(w))) a.push(c); else if (b.length < limit && q.length > 3 && words.every((w) => nm.includes(w) || c[F.DESC].toLowerCase().includes(w))) b.push(c);
  }
  const joined = words.join(' ');
  a.sort((x, y) => (y[F.NAME].toLowerCase().startsWith(joined) - x[F.NAME].toLowerCase().startsWith(joined)) || x[F.NAME].length - y[F.NAME].length);
  return [...a, ...b].slice(0, limit);
}
export const PLACE_NAMES = { [LOC.DECK]: 'Deck', [LOC.HAND]: 'Hand', [LOC.MZONE]: 'Monster Zone', [LOC.SZONE]: 'Spell & Trap Zone', [LOC.GRAVE]: 'GY', [LOC.REMOVED]: 'Banished', [LOC.EXTRA]: 'Extra Deck' };
