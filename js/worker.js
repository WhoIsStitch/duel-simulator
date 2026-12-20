// The rules engine runs here, in the background, so the page never freezes.
import createCore, { OcgDuelMode } from '../engine/index.js';
import { DuelHost } from './duel-host.js';
import { F, baseCode } from './const.js';

const root = new URL('../', import.meta.url).href;
const scripts = new Map();
let lib, cards, host, coreList = [];

const ready = (async () => {
  const get = async (p) => (await fetch(root + p)).json();
  const [list, core] = await Promise.all([get('data/cards.json'), get('data/core-scripts.json')]);
  cards = new Map(list.map((c) => [c[F.CODE], c]));
  coreList = core;
  lib = await createCore({ sync: true, print: () => {}, printErr: () => {} });
})();
const pathOf = (name) => (/^(agniranga\.lua|boogie\.lua|halcyon\.lua|acesoul\.lua|c912\d{6}\.lua)$/.test(name) ? 'custom/scripts/' : 'data/scripts/') + name;

// Fetch everything the two decks need at once; anything missed is fetched when the engine asks for it.
async function prefetch(decks) {
  const names = new Set([...coreList, 'agniranga.lua', 'boogie.lua', 'halcyon.lua', 'acesoul.lua']);
  for (const d of decks) for (const c of [...d.main, ...d.extra]) { const b = baseCode(c, cards); if (cards.get(b)?.[F.TYPE] & 0x10 && !(cards.get(b)[F.TYPE] & 0x1000000)) scripts.has(`c${b}.lua`) || scripts.set(`c${b}.lua`, null); names.add(`c${b}.lua`); }
  const todo = [...names].filter((n) => !scripts.has(n));
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (i < todo.length) {
      const n = todo[i++];
      try { const r = await fetch(root + pathOf(n)); scripts.set(n, r.ok ? await r.text() : null); } catch { /* the engine will ask again */ }
      if (++done % 8 === 0) postMessage({ t: 'progress', done, of: todo.length });
    }
  }));
}
function readScript(name) {
  if (!scripts.has(name)) {
    const x = new XMLHttpRequest();
    x.open('GET', root + pathOf(name), false);
    try { x.send(); scripts.set(name, x.status >= 200 && x.status < 300 ? x.responseText : null); } catch { return null; }
  }
  return scripts.get(name);
}

onmessage = async ({ data }) => {
  try {
    await ready;
    if (data.t === 'start') {
      host?.close();
      await prefetch(data.decks);
      host = new DuelHost(lib, cards, readScript, { ...data, modeMR5: OcgDuelMode.MODE_MR5, onUpdate: (p, u) => postMessage({ t: 'update', id: data.id, p, u }), onLog: (text) => postMessage({ t: 'log', text }) });
      host.start();
    } else if (data.t === 'respond') host?.respond(data.p, data.r);
    else if (data.t === 'surrender') host?.surrender(data.p);
  } catch (e) { postMessage({ t: 'error', text: String(e?.message ?? e) }); }
};
