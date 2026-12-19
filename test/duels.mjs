// Lets two practice opponents play whole duels against each other, to catch crashes, stuck questions and leaked hidden cards.
//   node test/duels.mjs [duels per matchup] [first seed]
//   node test/duels.mjs random [duels] [first seed]     both decks are random cards, to reach rare rules and questions
import { readFileSync } from 'node:fs';
import { newHost, deck, cards, rng, name, ROOT } from './lib.mjs';
import { Bot } from '../js/bot.js';
import { MSG, LOC, POS, F, TYPE, EXTRA_TYPES } from '../js/const.js';

const wild = process.argv[2] === 'random';
const per = Number(process.argv[wild ? 3 : 2] ?? 6), first = Number(process.argv[wild ? 4 : 3] ?? 1);
const pool = [...cards.values()].filter((c) => !c[F.ALIAS] && !(c[F.TYPE] & TYPE.TOKEN));
const poolMain = pool.filter((c) => !(c[F.TYPE] & EXTRA_TYPES)), poolExtra = pool.filter((c) => c[F.TYPE] & EXTRA_TYPES);
const randomDeck = (r) => ({ main: Array.from({ length: 45 }, () => poolMain[Math.floor(r() * poolMain.length)][F.CODE]), extra: Array.from({ length: 15 }, () => poolExtra[Math.floor(r() * poolExtra.length)][F.CODE]) });
const decks = wild ? ['random'] : JSON.parse(readFileSync(ROOT + '/decks/index.json', 'utf8'));
const stats = { duels: 0, finished: 0, retries: 0, stuck: 0, scriptErrors: new Map(), leaks: new Map(), turns: 0, asked: new Map(), wins: {}, replies: 0 };
const add = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);

// A hidden card must never reach the other player with its name on it.
function leakCheck(p, u) {
  const foe = u.state?.players[1 - p];
  if (foe) for (const z of ['mzone', 'szone', 'removed', 'extra']) for (const c of foe[z]) if (c && c.code && !(c.position & POS.FACEUP)) add(stats.leaks, 'state ' + z);
  for (const e of u.events) {
    if (e.type === MSG.DRAW && e.player !== p && e.drawn.some((d) => d.code && !(d.position & POS.FACEUP))) add(stats.leaks, 'draw');
    if (e.type === MSG.MOVE && e.card && e.to.controller !== p && (e.to.location === LOC.HAND || e.to.location === LOC.DECK || (e.to.location && e.to.location < 64 && e.to.location !== LOC.GRAVE && !(e.to.position & POS.FACEUP)))) add(stats.leaks, 'move');
    if (e.type === MSG.SET && e.controller !== p && e.code) add(stats.leaks, 'set');
    if ((e.type === MSG.SHUFFLE_HAND) && e.player !== p && e.cards.some(Boolean)) add(stats.leaks, 'shuffle');
  }
  JSON.stringify(u); // must survive the trip over the network
}

const t0 = Date.now();
for (let a = 0; a < decks.length; a++) for (let b = 0; b < decks.length; b++) for (let i = 0; i < per; i++) {
  const seed = first * 1000 + a * 100 + b * 10 + i, random = rng(seed);
  const bots = [new Bot(0, cards, random), new Bot(1, cards, random)]; for (const b of bots) b.wild = wild;
  let next = null, last = null, rep = 0, over = null;
  const h = newHost({ decks: wild ? [randomDeck(random), randomDeck(random)] : [deck(decks[a]), deck(decks[b])], seed: [seed, 2, 3, 4], onUpdate: (p, u) => { leakCheck(p, u); bots[p].observe(u); if (u.state) last = u.state; if (u.prompt) next = { p, m: u.prompt, s: u.state }; if (u.over) over = u.over; } });
  stats.duels++;
  h.start();
  let n = 0;
  while (!over && n++ < 6000 && h.turn < 60) {
    const q = next; next = null;
    if (!q) { stats.stuck++; console.log('stuck', decks[a], decks[b], seed, 'turn', h.turn); break; }
    add(stats.asked, q.m.type);
    if (q.m.retry) { stats.retries++; if (rep++ === 0) console.log('refused', q.m.type, decks[a], decks[b], seed, JSON.stringify(q.m).slice(0, 300)); if (rep > 30) { stats.stuck++; console.log('gave up', seed); break; } } else rep = 0;
    h.respond(q.p, bots[q.p].answer(q.m, q.s)); stats.replies++;
  }
  if (over) { stats.finished++; const w = over.winner === 0 ? decks[a] : over.winner === 1 ? decks[b] : 'draw'; stats.wins[w] = (stats.wins[w] ?? 0) + 1; } else h.close();
  stats.turns += h.turn;
  for (const e of h.errors) add(stats.scriptErrors, e.slice(0, 220));
}
const askedNames = [...stats.asked].sort((x, y) => x[0] - y[0]).map(([k, v]) => Object.keys(MSG).find((m) => MSG[m] === k) + ':' + v).join(' ');
console.log(`${stats.finished}/${stats.duels} duels finished, ${stats.replies} decisions, ${(stats.turns / stats.duels).toFixed(1)} turns on average, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('refused answers', stats.retries, '| stuck', stats.stuck, '| leaks', Object.fromEntries(stats.leaks), '| wins', stats.wins);
console.log('questions seen:', askedNames);
for (const [e, n] of stats.scriptErrors) console.log('script error x' + n, e);
process.exit(stats.stuck || stats.leaks.size || stats.scriptErrors.size ? 1 : 0);
