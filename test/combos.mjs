// Searches thousands of random first turns on the real engine and prints the best board found from each opening.
//   node test/combos.mjs "Card A+Card B" [tries]        the other cards in hand are blanks
import { newHost, deck, cards, rng, name, code } from './lib.mjs';
import { Bot } from '../js/bot.js';
import { score as count } from './stops.mjs';
import { MSG, RES, IDLE, F } from '../js/const.js';
const [, , opening, tries = '1500', deckName = 'agniranga-infernoble'] = process.argv;
const A = 'Agniranga ', hand = opening.split('+').map((n) => code(n));
const base = deck(deckName), rest = [...base.main];
for (const c of hand) { const i = rest.indexOf(c); if (i < 0) throw new Error('not in the deck: ' + name(c)); rest.splice(i, 1); }
const blanks = Array(5 - hand.length).fill(code('Dark Magician'));

const score = (s) => count(s, { cards, name });
let best = null; const hist = {};
for (let t = 0; t < Number(tries); t++) {
  const r = rng(t * 7919 + 13), bot = new Bot(0, cards, r), log = [];
  const shuffled = rest.map((c) => [r(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  let q = null, s = null, done = false;
  const h = newHost({ noShuffle: true, seed: [t + 1, 2, 3, 4], decks: [{ main: [...shuffled, ...blanks, ...hand], extra: base.extra }, { main: Array(40).fill(code('Dark Magician')), extra: [] }],
    onUpdate: (p, u) => { if (p === 0) { s = u.state ?? s; bot.observe(u); } if (u.prompt) q = { p, m: u.prompt }; } });
  h.start();
  for (let i = 0; i < 400 && !h.over; i++) {
    const { p, m } = q; q = null;
    if (p === 1) { h.respond(1, new Bot(1, cards, r).answer(m, s)); if (h.turn > 1) break; continue; }
    if (h.turn > 1) break;
    let a = bot.answer(m, s);
    if (m.type === MSG.SELECT_IDLECMD) {
      const all = [];
      m.summons.forEach((c, i) => c.code !== code('Dark Magician') && all.push([IDLE.SUMMON, i, 'Normal Summon ' + name(c.code)]));
      m.special_summons.forEach((c, i) => all.push([IDLE.SPSUMMON, i, 'Summon ' + name(c.code)]));
      m.activates.forEach((c, i) => all.push([IDLE.ACTIVATE, i, 'Use ' + name(c.code) + ': ' + (cards.get(Math.floor(c.description / 1048576))?.[F.STRS]?.[c.description % 1048576] ?? '')]));
      const now = score(s); if (!done) { hist[now.stops] = (hist[now.stops] ?? 0); if (!best || now.v > best.v) best = { ...now, log: [...log], t }; }
      if (all.length && r() > 0.04) { const c = all[Math.floor(r() * all.length)]; log.push(c[2]); a = { type: RES.IDLECMD, action: c[0], index: c[1] }; } else { const f = score(s); hist[f.stops] = (hist[f.stops] ?? 0) + 1; done = true; break; }
    } else if (m.type === MSG.SELECT_CARD) {
      const idx = m.selects.map((_, i) => [r(), i]).sort((x, y) => x[0] - y[0]).slice(0, Math.max(1, m.min)).map((x) => x[1]);
      a = { type: RES.CARD, indicies: idx }; log.push('   pick ' + idx.map((i) => name(m.selects[i].code)).join(', '));
    } else if (m.type === MSG.SELECT_UNSELECT_CARD && a.index !== null && a.index < m.select_cards.length) log.push('   material ' + name(m.select_cards[a.index].code));
    else if (m.type === MSG.SELECT_EFFECTYN) log.push('   trigger ' + name(m.code));
    h.respond(0, a);
  }
  if (!h.over) h.close();
}
console.log(`\n### ${opening}: ${best.stops} interruptions [${best.why.join(', ')}] (try ${best.t}; spread ${JSON.stringify(hist)})`);
console.log('field:', best.m.join(', '), '| back:', best.st.join(', '), '| hand:', best.h.filter((x) => x !== 'Dark Magician').join(', '), '| their side:', best.foe.join(', '));
console.log(best.log.map((x, i) => x).join('\n'));
