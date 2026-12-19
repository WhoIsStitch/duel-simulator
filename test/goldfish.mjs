// Compares deck builds: deals random opening hands and evolves the best first turn for each on the real engine.
//   node test/goldfish.mjs <build json> <hands> <tries per hand> <first seed>          prints one JSON line
//   node test/goldfish.mjs <build json> hand "Card A+Card B" <tries> [seed]             prints the best line from that hand
import { readFileSync } from 'node:fs';
import { newHost, cards, rng, name, code } from './lib.mjs';
import { Bot } from '../js/bot.js';
import { score as count } from './stops.mjs';
import { MSG, RES, IDLE, F } from '../js/const.js';
const [, , file, mode, ...args] = process.argv;
const d = JSON.parse(readFileSync(file, 'utf8')), A = 'Agniranga ';
const main = d.main.flatMap(([q, n]) => Array(q).fill(code(n))), extra = d.extra.flatMap(([q, n]) => Array(q).fill(code(n)));
const BLANK = code('Dark Magician');
const HANDTRAPS = new Set(['Ash Blossom & Joyous Spring', 'Mulcharmy Fuwalos', 'Infinite Impermanence', 'Effect Veiler', 'Droll & Lock Bird']);

const score = (s) => count(s, { cards, name });

function play(order, genes, fresh, wantLog) {
  let g = 0; const used = [], r = () => { const x = g < genes.length ? genes[g] : fresh(); g++; used.push(x); return x; };
  const bot = new Bot(0, cards, r), foeBot = new Bot(1, cards, () => 0.5), log = []; let q = null, s = null, best = null;
  const h = newHost({ noShuffle: true, seed: [11, 2, 3, 4], decks: [{ main: order, extra }, { main: Array(10).fill(BLANK), extra: [] }],
    onUpdate: (p, u) => { if (p === 0) { s = u.state ?? s; bot.observe(u); } if (u.prompt) q = { p, m: u.prompt }; } });
  h.start();
  for (let i = 0; i < 300 && !h.over && h.turn <= 1; i++) {
    const { p, m } = q; q = null;
    if (p === 1) { h.respond(1, foeBot.answer(m, s)); continue; }
    let a;
    if (m.type === MSG.SELECT_IDLECMD) {
      const now = score(s); if (!best || now.v > best.v) best = { ...now, at: used.length, log: wantLog ? [...log] : null };
      const all = [];
      m.summons.forEach((c, i) => c.code !== BLANK && all.push([IDLE.SUMMON, i, 'Normal Summon ' + name(c.code)]));
      m.special_summons.forEach((c, i) => all.push([IDLE.SPSUMMON, i, 'Summon ' + name(c.code)]));
      m.activates.forEach((c, i) => all.push([IDLE.ACTIVATE, i, 'Use ' + name(c.code) + ' (' + (cards.get(Math.floor(c.description / 1048576))?.[F.STRS]?.[c.description % 1048576] ?? '') + ')']));
      if (!all.length || all.length && log.filter((x) => x[0] !== ' ').length > 45) break;
      const c = all[Math.floor(r() * all.length)]; log.push(c[2]); a = { type: RES.IDLECMD, action: c[0], index: c[1] };
    } else if (m.type === MSG.SELECT_CARD) {
      const idx = m.selects.map((_, i) => i), out = []; while (out.length < Math.max(1, m.min)) out.push(idx.splice(Math.floor(r() * idx.length), 1)[0]);
      a = { type: RES.CARD, indicies: out }; log.push('    choose ' + out.map((i) => name(m.selects[i].code)).join(', '));
    } else if (m.type === MSG.SELECT_UNSELECT_CARD && !m.can_finish && m.select_cards.length) { const i = Math.floor(r() * m.select_cards.length); a = { type: RES.UNSELECT, index: i }; log.push('    with ' + name(m.select_cards[i].code)); }
    else { a = bot.answer(m, s); if (m.type === MSG.SELECT_EFFECTYN) log.push('    trigger ' + name(m.code)); }
    h.respond(0, a);
  }
  if (!h.over) h.close();
  return { ...best, genes: used };
}

function evolve(order, tries, seed) {
  const fresh = rng(seed); let pool = [];
  for (let t = 0; t < tries; t++) {
    let genes = [];
    if (t > tries * 0.2 && fresh() < 0.85) {
      const p = pool[Math.floor(fresh() ** 2 * pool.length)];
      if (fresh() < 0.6) genes = p.genes.slice(0, Math.floor(fresh() * (p.at + 1)));                         // same start, new ending
      else { genes = p.genes.slice(); genes[Math.floor(fresh() * Math.max(1, p.at))] = fresh(); }              // one different choice
    }
    const x = play(order, genes, fresh);
    pool.push(x); pool.sort((a, b) => b.v - a.v); pool = pool.filter((y, i) => i < 24 && (i === 0 || y.v !== pool[i - 1].v || i % 3)); 
  }
  return pool[0];
}
const shuffled = (list, r) => list.map((c) => [r(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

if (mode === 'hand') {
  const hand = args[0].split('+').map((n) => code(n)), rest = [...main];
  for (const c of hand) rest.splice(rest.indexOf(c), 1);
  const order = [...shuffled(rest, rng(99)), ...Array(5 - hand.length).fill(BLANK), ...hand], b = evolve(order, Number(args[1]), Number(args[2] ?? 1)), full = play(order, b.genes, () => 0.5, true);
  console.log(`\n### ${d.name} | ${args[0]}: ${full.stops} [${full.why.join(', ')}]\nfield ${full.m.join(', ')} | back ${full.st.join(', ')} | hand ${full.h.filter((x) => x !== 'Dark Magician').join(', ')} | their side ${full.foe.join(', ')}\n${full.log.join('\n')}`);
} else {
  const res = [];
  for (let i = 0; i < Number(mode); i++) {
    const seed = Number(args[1]) + i, order = shuffled(main, rng(seed)), hand = order.slice(-5).map(name), b = evolve(order, Number(args[0]), seed);
    res.push({ seed, hand, stops: b.stops, traps: b.h.filter((x) => HANDTRAPS.has(x)).length, why: b.why });
  }
  console.log(JSON.stringify(res));
}
