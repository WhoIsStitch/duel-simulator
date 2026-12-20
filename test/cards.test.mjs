// Plays out every Agniranga effect on the real rules engine and checks the result.
import { newHost, code, name, cards } from './lib.mjs';
import { LOC, POS, MSG, RES, IDLE, BATTLE, F, freePlaces } from '../js/const.js';

const A = (n) => 'Agniranga ' + n;
const FILL = 'Blue-Eyes White Dragon';
let pass = 0; const fails = [];

class Table {
  // place: [player, 'Card name', LOC, sequence, position]
  constructor(place, opts = {}) {
    this.log = []; this.state = [null, null]; this.prompt = null; this.wish = []; this.refuse = new Set(opts.refuse ?? []); this.col = opts.col ?? []; this.chain = [];
    const filler = { main: [...Array(20).fill(code(FILL)), ...(opts.deck ?? []).map(code)], extra: (opts.extra ?? []).map(code) };
    this.h = newHost({
      decks: [filler, { main: [...Array(20).fill(code(FILL)), ...(opts.deck2 ?? []).map(code)], extra: (opts.extra2 ?? []).map(code) }], seed: [7, 7, 7, 7], hand: 0, noShuffle: true,
      onLog: (x) => process.env.DBG && console.log('LOG', x),
      onUpdate: (p, u) => { this.state[p] = u.state ?? this.state[p]; if (p === 0) this.log.push(...u.events); if (u.prompt) this.prompt = u.prompt; },
    });
    for (const [p, n, location, sequence = 0, position = POS.FACEUP_ATTACK] of place) this.h.lib.duelNewCard(this.h.duel, { team: p, duelist: 0, code: code(n), controller: p, location, sequence, position });
    this.h.start();
    this.settle();
  }
  get s() { return this.state[0]; }
  send(r) { const p = this.prompt; this.prompt = null; if (!this.h.respond(p.player, r)) throw new Error('reply refused'); if (this.prompt?.retry) throw new Error('the engine rejected a reply to question ' + p.type); }
  // answer follow-up questions until somebody has to make a main decision
  settle(stopChain) {
    for (let i = 0; i < 300 && this.prompt && !this.h.over; i++) {
      const m = this.prompt;
      if (m.type === MSG.SELECT_IDLECMD || m.type === MSG.SELECT_BATTLECMD) return;
      this.send(this.reply(m));
    }
  }
  want(list) { for (const w of this.wish) { const i = list.findIndex((c) => name(c.code) === w); if (i >= 0) { this.wish.splice(this.wish.indexOf(w), 1); return i; } } return -1; }
  reply(m) {
    switch (m.type) {
      case MSG.SELECT_CHAIN: {
        // a chain wish is 'Name' or 'Name#1' for the effect with prompt text 1
        const hit = (c) => this.chain.findIndex((w) => w === name(c.code) || w === `${name(c.code)}#${c.description % 1048576}`);
        const i = m.selects.findIndex((c) => hit(c) >= 0);
        if (i >= 0) { this.chain.splice(hit(m.selects[i]), 1); return { type: RES.CHAIN, index: i }; }
        const own = m.selects.findIndex((c) => m.spe_count === 0x7f && !this.refuse.has(name(c.code)));
        return { type: RES.CHAIN, index: m.forced ? 0 : own >= 0 ? own : null };
      }
      case MSG.SELECT_EFFECTYN: return { type: RES.EFFECTYN, yes: !this.refuse.has(name(m.code)) };
      case MSG.SELECT_YESNO: return { type: RES.YESNO, yes: true };
      case MSG.SELECT_OPTION: return { type: RES.OPTION, index: this.option ?? 0 };
      case MSG.SELECT_CARD: { const i = this.want(m.selects); const more = []; for (let j; i >= 0 && more.length + 1 < m.max && (j = this.want(m.selects)) >= 0;) more.push(j); if (more.length) return { type: RES.CARD, indicies: [i, ...more] }; this.offered = m.selects.map((c) => name(c.code)); const rest = [...m.selects.keys()].filter((x) => x !== i); return { type: RES.CARD, indicies: i >= 0 ? [i, ...rest.slice(0, m.min - 1)] : rest.slice(0, m.min) }; }
      case MSG.SELECT_UNSELECT_CARD: { if (m.can_finish) return { type: RES.UNSELECT, index: null }; const i = this.want(m.select_cards); return { type: RES.UNSELECT, index: Math.max(0, i) }; }
      case MSG.SELECT_PLACE: { const f = freePlaces(m.field_mask, m.player); this.places = f; const c = this.col.shift(); return { type: RES.PLACE, places: [f.find((x) => x.sequence === c) ?? f[0]] }; }
      case MSG.SELECT_DISFIELD: { const f = freePlaces(m.field_mask, m.player); const c = this.col.shift(); return { type: RES.DISFIELD, places: [f.find((x) => x.player === 1 && x.location === LOC.SZONE && x.sequence === c) ?? f[0]] }; }
      case MSG.SELECT_POSITION: return { type: RES.POSITION, position: m.positions & 1 ? 1 : m.positions & 4 ? 4 : 8 };
      case MSG.SORT_CARD: case MSG.SORT_CHAIN: return { type: RES.SORT, order: null };
      case MSG.ANNOUNCE_NUMBER: return { type: RES.NUMBER, value: this.number ?? m.options.length - 1 };
      default: throw new Error('test cannot answer ' + m.type);
    }
  }
  has(kind, n, desc) { const m = this.prompt; return (m?.[kind] ?? []).findIndex((c) => name(c.code) === n && (desc === undefined || c.description % 1048576 === desc)); }
  act(action, kind, n, opts = {}) {
    const i = this.has(kind, n, opts.desc);
    if (i < 0) throw new Error(`${n} cannot do "${kind}" here`);
    this.wish = [...(opts.pick ?? [])]; this.col = [...(opts.col ?? this.col)]; this.option = opts.option; this.chain = [...(opts.chain ?? [])];
    this.send({ type: RES.IDLECMD, action, index: i });
    this.settle();
  }
  summon(n, o) { this.act(IDLE.SUMMON, 'summons', n, o); }
  synchro(n, o) { this.act(IDLE.SPSUMMON, 'special_summons', n, o); }
  use(n, o) { this.act(IDLE.ACTIVATE, 'activates', n, o); }
  end(o = {}) { this.wish = [...(o.pick ?? [])]; this.chain = [...(o.chain ?? [])]; this.send({ type: RES.IDLECMD, action: IDLE.TO_EP, index: 0 }); this.settle(); }
  battle() { this.send({ type: RES.IDLECMD, action: IDLE.TO_BP, index: 0 }); this.settle(); }
  attack(o = {}) { this.chain = [...(o.chain ?? [])]; this.wish = [...(o.pick ?? [])]; this.send({ type: RES.BATTLECMD, action: BATTLE.ATTACK, index: 0 }); this.settle(); }
  zone(p, z) { return this.h.over ? [] : this.h.snapshot(p).players[p][z].map((c) => (c ? name(c.code) : null)); }
  hand(p) { return this.zone(p, 'hand'); }
  m(p) { return this.zone(p, 'mzone'); } st(p) { return this.zone(p, 'szone'); } gy(p) { return this.zone(p, 'grave'); } rm(p) { return this.zone(p, 'removed'); }
}
const inc = (list, n) => list.includes(n);
function test(title, fn) {
  try { const bad = fn(); if (bad) throw new Error(bad); pass++; console.log('  ok   ' + title); } catch (e) { fails.push(title); console.log('  FAIL ' + title + ' -> ' + e.message); }
}
const check = (pairs) => pairs.filter(([ok]) => !ok).map((x) => x[1]).join('; ');
const H = LOC.HAND, M = LOC.MZONE, S = LOC.SZONE, G = LOC.GRAVE;

test('Spark finds a Spell/Trap, then only Synchros can come from the Extra Deck', () => {
  const t = new Table([[0, A('Pawn Spark'), H], [0, 'Snake-Eye Ash', M, 2]], { deck: [A('Raja'), A('Gambit')], extra: ['Linkuriboh', A('Turaga')] });
  const before = t.has('special_summons', 'Linkuriboh') >= 0;
  t.summon(A('Pawn Spark'), { pick: [A('Raja')] });
  return check([[before, 'Linkuriboh should be possible before'], [inc(t.hand(0), A('Raja')), 'Raja not added'], [t.has('special_summons', 'Linkuriboh') < 0, 'lock did not stop a Link Monster']]);
});
test('Wick Summons another Pawn from the Deck, never a second Wick', () => {
  const t = new Table([[0, A('Pawn Wick'), H]], { deck: [A('Pawn Wick'), A('Pawn Spark'), A('Raja')] });
  t.summon(A('Pawn Wick'), { pick: [A('Pawn Spark')] });
  return check([[inc(t.m(0), A('Pawn Spark')), 'Spark missing'], [t.m(0).filter((x) => x === A('Pawn Wick')).length === 1, 'second Wick'], [inc(t.hand(0), A('Raja')), 'Spark did not trigger']]);
});
test('v5: Ember revives a Level 4 or lower non-Tuner, never a Tuner or Rani', () => {
  const t = new Table([[0, A('Pawn Ember'), H], [0, A('Gaja'), G], [0, A('Rani'), G], [0, A('Pawn Spark'), G]]);
  t.summon(A('Pawn Ember'), { pick: [A('Gaja')] });
  return check([[inc(t.m(0), A('Gaja')), 'Gaja not revived'], [!t.offered?.includes(A('Rani')), 'Rani offered'], [!t.offered?.includes(A('Pawn Spark')), 'a Tuner offered']]);
});
test('Raja: search, step in, and the Pawn belongs to them now', () => {
  const t = new Table([[0, A('Raja'), H], [0, A('Pawn Spark'), M, 2]], { deck: [A('Rani')], refuse: [] });
  t.use(A('Raja'), { pick: [A('Rani')] });
  const found = inc(t.hand(0), A('Rani'));
  t.use(A('Raja'), { col: [3] });
  return check([[found, 'no search'], [t.m(1)[3] === A('Pawn Spark'), 'Spark is not in their column 3: ' + t.m(1)], [!inc(t.m(0), A('Pawn Spark')), 'Spark still ours'], [t.has('activates', A('Raja')) < 0, 'step 1 usable twice']]);
});
test('Raja: a second copy does not search again in the same turn', () => {
  const t = new Table([[0, A('Raja'), H], [0, A('Raja'), H]], { deck: [A('Rani'), A('Rani')] });
  t.use(A('Raja')); t.use(A('Raja'));
  return check([[t.hand(0).filter((x) => x === A('Rani')).length === 1, 'searched twice: ' + t.hand(0)]]);
});
test('Raja: in the Standby Phase the Pawn drops back and captures the card in its column', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Pawn Spark'), M, 2], [1, 'Mirror Force', S, 1, POS.FACEDOWN_DEFENSE]]);
  t.use(A('Raja'), { col: [1] });
  t.end();
  return check([[t.st(1)[1] === A('Pawn Spark'), 'Spark not in their back row: ' + t.st(1)], [inc(t.gy(1), 'Mirror Force'), 'Mirror Force not captured'], [!inc(t.m(1), A('Pawn Spark')), 'still a monster']]);
});
test('Raja: a Summon on their turn promotes the Pawn, and Spark draws', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Pawn Spark'), M, 2], [1, 'Mystical Elf', H]], { extra: [A('Vimana'), A('Maharani')] });
  t.use(A('Raja'), { col: [1] }); t.end();
  const hand = t.hand(0).length;
  t.offered = null; t.summon('Mystical Elf', { pick: [A('Pawn Spark'), A('Vimana')] });
  return check([[inc(t.m(0), A('Vimana')), 'no Vimana'], [t.hand(0).length === hand + 1, 'Spark did not draw'], [t.rm(1).length === 1, 'Vimana did not banish'], [!inc(t.m(0), A('Maharani')), 'Maharani came out']]);
});
test('Raja never promotes into Maharani', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Pawn Spark'), M, 2], [1, 'Mystical Elf', H]], { extra: [A('Maharani')] });
  t.use(A('Raja'), { col: [1] }); t.end(); t.summon('Mystical Elf');
  return check([[!inc(t.m(0), A('Maharani')), 'Maharani was Summoned'], [t.st(1)[1] === A('Pawn Spark'), 'the Pawn was spent']]);
});
test('Wick, when it finishes, finds a Pawn', () => {
  const t = new Table([[0, A('Promotion'), H], [0, A('Ashva'), H], [0, A('Pawn Wick'), M, 2]], { extra: [A('Airavata')], deck: [A('Pawn Soot')] });
  t.use(A('Ashva'), {}); t.use(A('Promotion'));
  return check([[inc(t.m(0), A('Airavata')), 'no Airavata'], [inc(t.hand(0), A('Pawn Soot')), 'no search: ' + t.hand(0)]]);
});
test('v5: Ember, when it finishes, adds a monster from the GY', () => {
  const t = new Table([[0, A('Promotion'), H], [0, A('Ashva'), H], [0, A('Pawn Ember'), M, 2], [0, A('Rani'), G]], { extra: [A('Airavata')], refuse: [A('Airavata')] });
  t.use(A('Ashva')); t.use(A('Promotion'), { pick: [A('Pawn Ember'), A('Airavata'), A('Rani')] });
  return check([[inc(t.hand(0), A('Rani')), 'Rani not added: ' + t.hand(0)]]);
});
test('Soot Summons itself to their field on their turn', () => {
  const t = new Table([[0, A('Pawn Soot'), H], [1, 'Mystical Elf', H]]);
  t.end(); t.summon('Mystical Elf', { chain: [A('Pawn Soot')] });
  const s = t.h.snapshot(0).players[1].mzone.find((c) => c && name(c.code) === A('Pawn Soot'));
  return check([[!!s, 'Soot is not on their field'], [s?.position === POS.FACEUP_DEFENSE, 'not in Defense Position'], [s?.owner === 0, 'wrong owner']]);
});
test('Soot, when it finishes, negates a face-up card', () => {
  const t = new Table([[0, A('Promotion'), H], [0, A('Ashva'), H], [0, A('Pawn Soot'), M, 2], [1, 'Jinzo', M, 2]], { extra: [A('Maharani')] });
  t.use(A('Ashva')); t.use(A('Promotion'), { pick: [A('Pawn Soot'), A('Maharani'), 'Jinzo'] });
  return check([[t.h.snapshot(0).players[1].mzone[2]?.disabled, 'Jinzo is not negated']]);
});
test('Rani: free Summon with only Agniranga monsters, and not with others', () => {
  const t = new Table([[0, A('Rani'), H], [0, A('Pawn Spark'), M, 2]], { deck: [A('Pawn Soot')] });
  const u = new Table([[0, A('Rani'), H], [0, 'Mystical Elf', M, 2]]);
  t.use(A('Rani'));
  return check([[inc(t.m(0), A('Rani')), 'not Summoned'], [inc(t.hand(0), A('Pawn Soot')), 'no search'], [u.has('activates', A('Rani')) < 0, 'usable next to Mystical Elf']]);
});
test('Rani calls a Pawn back from their field', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Rani'), H], [0, A('Pawn Spark'), M, 2]], { deck: [A('Pawn Soot')] });
  t.use(A('Raja')); t.use(A('Rani'), { option: 1 });
  return check([[inc(t.hand(0), A('Pawn Spark')), 'Spark not returned: ' + t.hand(0)]]);
});
test('Synchro Summon Maharani with Wick + Rani, then equip their monster', () => {
  const t = new Table([[0, A('Pawn Wick'), M, 1], [0, A('Rani'), M, 2], [1, 'Jinzo', M, 2]], { extra: [A('Maharani')] });
  t.synchro(A('Maharani'));
  const made = inc(t.m(0), A('Maharani'));
  t.use(A('Maharani'));
  return check([[made, 'not Summoned'], [inc(t.st(0), 'Jinzo'), 'Jinzo not equipped'], [!inc(t.m(1), 'Jinzo'), 'Jinzo still theirs']]);
});
test('Maharani needs Agniranga materials', () => {
  const t = new Table([[0, A('Pawn Wick'), M, 1], [0, 'Dark Magician', M, 2]], { extra: [A('Maharani'), 'Crimson Blader'] });
  return check([[t.has('special_summons', A('Maharani')) < 0, 'allowed with Dark Magician'], [t.has('special_summons', 'Crimson Blader') >= 0, 'Crimson Blader should be possible']]);
});
test('Maharani spends a Pawn on either row of their field to negate', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Maharani'), M, 2], [0, A('Pawn Spark'), M, 1], [1, 'Dark Hole', H]], { refuse: [A('Raja')] });
  t.use(A('Raja'), { desc: 1 }); t.end();
  t.use('Dark Hole', { chain: [A('Maharani') + '#1'] });
  return check([[inc(t.m(0), A('Maharani')), 'Maharani was destroyed'], [inc(t.gy(0), A('Pawn Spark')), 'the Pawn was not spent']]);
});
test('Maharani turns back into Rani when the opponent removes her', () => {
  const t = new Table([[0, A('Pawn Wick'), M, 1], [0, A('Rani'), M, 2], [1, 'Dark Hole', H]], { extra: [A('Maharani')] });
  t.synchro(A('Maharani')); t.end(); t.use('Dark Hole');
  return check([[inc(t.gy(0), A('Maharani')), 'Maharani survived'], [inc(t.m(0), A('Rani')), 'no Rani: ' + t.m(0)]]);
});
test('Ashva needs a Pawn, then jumps it straight to their back row', () => {
  const t = new Table([[0, A('Ashva'), H], [0, A('Pawn Spark'), M, 2]]), u = new Table([[0, A('Ashva'), H]]);
  t.use(A('Ashva'), { col: [4, 3] });
  return check([[inc(t.m(0), A('Ashva')), 'not Summoned'], [t.st(1).includes(A('Pawn Spark')), 'Spark did not jump'], [u.has('activates', A('Ashva')) < 0, 'usable with no Pawn']]);
});
test('v4: Ashva captures the card in the zone it jumps to', () => {
  const t = new Table([[0, A('Ashva'), H], [0, A('Pawn Spark'), M, 2], [1, 'Mirror Force', S, 3, POS.FACEDOWN_DEFENSE]]);
  t.use(A('Ashva'), { col: [4, 3] });
  return check([[inc(t.gy(1), 'Mirror Force'), 'Mirror Force not captured'], [t.st(1)[3] === A('Pawn Spark'), 'Spark is not in their zone 3: ' + t.st(1)]]);
});
test('v4: Gaja destroys up to 2 cards next to a Pawn', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Gaja'), H], [0, A('Pawn Spark'), M, 2], [1, 'Jinzo', M, 0], [1, 'Mystical Elf', M, 2], [1, 'Dark Magician', M, 4]]);
  t.use(A('Raja'), { col: [1] }); t.use(A('Gaja'), { pick: ['Jinzo', 'Mystical Elf'] });
  return check([[inc(t.gy(1), 'Jinzo') && inc(t.gy(1), 'Mystical Elf'), 'did not destroy both: ' + t.gy(1)], [inc(t.m(1), 'Dark Magician'), 'hit the wrong column']]);
});
test('v4: Raja drops a Pawn into the back row when you Synchro Summon', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Pawn Spark'), M, 2], [0, A('Pawn Wick'), M, 3], [0, A('Rani'), M, 4], [1, 'Mirror Force', S, 1, POS.FACEDOWN_DEFENSE]], { extra: [A('Maharani')] });
  t.use(A('Raja'), { desc: 1, col: [1] }); t.synchro(A('Maharani'), { pick: [A('Pawn Wick'), A('Rani')] });
  return check([[inc(t.m(0), A('Maharani')), 'no Maharani'], [t.st(1)[1] === A('Pawn Spark'), 'Spark did not drop: ' + t.st(1)], [inc(t.gy(1), 'Mirror Force'), 'Mirror Force not captured']]);
});
test('v4: Maharani can pay with a Pawn from the hand', () => {
  const t = new Table([[0, A('Maharani'), M, 2], [0, A('Pawn Ember'), H], [1, 'Dark Hole', H]]);
  t.end(); t.use('Dark Hole', { chain: [A('Maharani') + '#1'] });
  return check([[inc(t.m(0), A('Maharani')), 'Maharani was destroyed'], [inc(t.gy(0), A('Pawn Ember')), 'Ember was not spent']]);
});
test('v4: Soot drops in on your own turn only when they have a monster', () => {
  const t = new Table([[0, A('Pawn Soot'), H], [1, 'Jinzo', M, 2]]), u = new Table([[0, A('Pawn Soot'), H]]);
  const can = t.has('activates', A('Pawn Soot')) >= 0, cannot = u.has('activates', A('Pawn Soot')) < 0;
  t.use(A('Pawn Soot'));
  return check([[can, 'not usable with their monster out'], [cannot, 'usable on an empty field'], [t.m(1).includes(A('Pawn Soot')), 'Soot is not on their field']]);
});
test('Gaja destroys a card next to a Pawn, and only there', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Gaja'), H], [0, A('Pawn Spark'), M, 2], [1, 'Jinzo', M, 2], [1, 'Dark Magician', M, 4]]);
  t.use(A('Raja'), { col: [1] }); t.use(A('Gaja'));
  return check([[inc(t.gy(1), 'Jinzo'), 'Jinzo not destroyed'], [inc(t.m(1), 'Dark Magician'), 'hit the wrong column'], [!t.offered?.includes('Dark Magician'), 'could target column 4']]);
});
test('Ratha protects Raja from being targeted or destroyed', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Ratha'), H], [1, 'Mystical Space Typhoon', H], [1, "Harpie's Feather Duster", H], [1, 'Swords of Revealing Light', S, 0]]);
  t.use(A('Ratha')); t.end();
  t.use('Mystical Space Typhoon'); const offered = t.offered;
  t.use("Harpie's Feather Duster");
  return check([[!offered.includes(A('Raja')), 'Raja could be targeted'], [t.st(0)[5] === A('Raja'), 'Raja was destroyed']]);
});
test('Ratha returns Raja when used as Synchro Material', () => {
  const t = new Table([[0, A('Ratha'), M, 1], [0, A('Pawn Spark'), M, 2], [0, A('Raja'), G]], { extra: [A('Vimana')] });
  t.synchro(A('Vimana'));
  return check([[inc(t.hand(0), A('Raja')), 'Raja not added']]);
});
test('Turaga bounces a card, then jumps a Pawn', () => {
  const t = new Table([[0, A('Ashva'), M, 1], [0, A('Pawn Spark'), M, 2], [0, A('Pawn Wick'), M, 3], [1, 'Jinzo', M, 2]], { extra: [A('Turaga')] });
  t.synchro(A('Turaga'), { pick: [A('Pawn Wick'), A('Ashva'), 'Jinzo'] });
  const bounced = inc(t.hand(1), 'Jinzo');
  t.use(A('Turaga'));
  return check([[bounced, 'Jinzo not returned'], [t.st(1).some((x) => x?.startsWith(A('Pawn'))), 'no jump']]);
});
test('Turaga can revive a Pawn instead', () => {
  const t = new Table([[0, A('Ashva'), M, 1], [0, A('Pawn Wick'), M, 3], [0, A('Pawn Soot'), G], [1, 'Jinzo', M, 2]], { extra: [A('Turaga')] });
  t.synchro(A('Turaga'), { pick: [A('Pawn Wick'), A('Ashva'), A('Pawn Soot')] });
  return check([[inc(t.m(0), A('Pawn Soot')), 'Soot not revived'], [inc(t.m(1), 'Jinzo'), 'Jinzo also left']]);
});
test('Airavata negates and destroys a Spell', () => {
  const t = new Table([[0, A('Airavata'), M, 2], [1, 'Pot of Greed', H]]);
  t.end(); const before = t.hand(1).length;
  t.use('Pot of Greed', { chain: [A('Airavata')] });
  return check([[t.hand(1).length === before - 1, 'Pot of Greed still drew']]);
});
test('v5: Airavata, when Synchro Summoned, brings a non-Tuner from the Deck', () => {
  const t = new Table([[0, A('Gaja'), M, 1], [0, A('Pawn Spark'), M, 2]], { extra: [A('Airavata')], deck: [A('Rani'), A('Pawn Wick'), A('Ashva')] });
  t.synchro(A('Airavata'), { pick: [A('Ashva')] });
  return check([[inc(t.m(0), A('Airavata')), 'no Airavata'], [inc(t.m(0), A('Ashva')), 'Ashva not Summoned: ' + t.m(0)], [!t.offered?.includes(A('Rani')), 'Rani offered'], [!t.offered?.includes(A('Pawn Wick')), 'a Tuner offered']]);
});
test('v5: Mantri brings a Pawn, then drops a Pawn into their back row on their turn', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Airavata'), M, 1], [0, A('Pawn Spark'), M, 2], [0, A('Pawn Wick'), M, 3], [1, 'Mirror Force', S, 0, POS.FACEDOWN_DEFENSE], [1, 'Mystical Elf', H]],
    { extra: [A('Mantri')], deck: [A('Pawn Soot')], refuse: [A('Raja')] });
  t.use(A('Raja'), { desc: 1, col: [0], pick: [A('Pawn Wick')] });
  t.synchro(A('Mantri'), { pick: [A('Pawn Soot')] });
  const made = inc(t.m(0), A('Mantri')), soot = inc(t.m(0), A('Pawn Soot'));
  t.end(); t.summon('Mystical Elf', { chain: [A('Mantri')] });
  return check([[made, 'no Mantri'], [soot, 'Soot not Summoned: ' + t.m(0)], [t.st(1)[0] === A('Pawn Wick'), 'Wick did not drop: ' + t.st(1)], [inc(t.gy(1), 'Mirror Force'), 'no capture']]);
});
test('v5: Vimana, used for Maharani, puts a Pawn from the GY on their field', () => {
  const t = new Table([[0, A('Vimana'), M, 1], [0, A('Pawn Spark'), M, 2], [0, A('Pawn Soot'), G]], { extra: [A('Maharani')] });
  t.synchro(A('Maharani'), { pick: [A('Pawn Soot')] });
  const s = t.h.snapshot(0).players[1].mzone.find((c) => c && name(c.code) === A('Pawn Soot'));
  return check([[inc(t.m(0), A('Maharani')), 'no Maharani'], [!!s, 'Soot not on their field: ' + t.m(1)], [s?.owner === 0, 'wrong owner']]);
});
test('v5: Ashva, used as Synchro Material, brings a Pawn from the Deck', () => {
  const t = new Table([[0, A('Ashva'), M, 1], [0, A('Pawn Wick'), M, 3]], { extra: [A('Turaga')], deck: [A('Pawn Ember')] });
  t.synchro(A('Turaga'), { pick: [A('Pawn Ember')] });
  return check([[inc(t.m(0), A('Pawn Ember')) || inc(t.st(1), A('Pawn Ember')), 'Ember not Summoned: ' + t.m(0)]]); // Ashva, revived by Ember, may jump Ember straight away
});
test('v5: Ratha, used as Synchro Material, finds Raja in the Deck', () => {
  const t = new Table([[0, A('Ratha'), M, 1], [0, A('Pawn Spark'), M, 2]], { extra: [A('Vimana')], deck: [A('Raja')] });
  t.synchro(A('Vimana'));
  return check([[inc(t.hand(0), A('Raja')), 'Raja not added']]);
});
test('v5: the ladder. Wick alone climbs Turaga, Airavata, Mantri, then a second Airavata', () => {
  const t = new Table([[0, A('Pawn Wick'), H]], { deck: [A('Pawn Spark'), A('Raja'), A('Ashva'), A('Pawn Ember'), A('Gaja'), A('Pawn Soot')],
    extra: [A('Turaga'), A('Airavata'), A('Airavata'), A('Mantri'), A('Vimana'), A('Maharani')], refuse: [A('Raja')] });
  t.summon(A('Pawn Wick'), { pick: [A('Pawn Spark'), A('Raja')] });
  t.use(A('Raja'), { pick: [A('Ashva')] });
  t.use(A('Raja'), { col: [2], pick: [A('Pawn Wick')] });
  t.use(A('Ashva'), { col: [4, 2], pick: [A('Pawn Wick')] });
  t.synchro(A('Turaga'), { pick: [A('Pawn Spark'), A('Ashva'), A('Pawn Ember'), A('Ashva'), A('Pawn Spark')] });
  const step1 = t.m(0).filter(Boolean).sort().join(', ');
  t.synchro(A('Airavata'), { pick: [A('Pawn Spark'), A('Turaga'), A('Gaja')] });
  t.synchro(A('Mantri'), { pick: [A('Pawn Ember'), A('Airavata'), A('Pawn Spark')] });
  t.synchro(A('Airavata'), { pick: [A('Pawn Spark'), A('Gaja')] });
  const field = t.m(0).filter(Boolean).sort();
  return check([[step1 === [A('Ashva'), A('Pawn Ember'), A('Pawn Spark'), A('Turaga')].sort().join(', '), 'after Turaga: ' + step1],
    [inc(field, A('Mantri')) && inc(field, A('Airavata')) && inc(field, A('Ashva')), 'end board: ' + field], [t.st(1)[2] === A('Pawn Wick'), 'Wick not in their back row: ' + t.st(1)]]);
});
test('Vimana stops monsters in the same column as a back-row Pawn from using effects', () => {
  const t = new Table([[0, A('Ashva'), H], [0, A('Vimana'), M, 4], [0, A('Pawn Spark'), M, 2], [1, 'Cyber-Stein', M, 2], [1, 'Cyber-Stein', M, 4]], { extra2: ['Blue-Eyes Ultimate Dragon'] });
  t.use(A('Ashva'), { col: [2, 2] }); const row = t.st(1); t.end();
  const seqs = t.prompt.activates.filter((c) => name(c.code) === 'Cyber-Stein').map((c) => c.sequence);
  return check([[row[2] === A('Pawn Spark'), 'setup: ' + row], [!seqs.includes(2), 'the locked Cyber-Stein can act'], [seqs.includes(4), 'the free Cyber-Stein cannot act']]);
});
test('Promotion can crown Maharani, and it counts as a Synchro Summon', () => {
  const t = new Table([[0, A('Ashva'), H], [0, A('Promotion'), H], [0, A('Pawn Spark'), M, 2], [1, 'Dark Hole', H]], { extra: [A('Maharani')], deck: [A('Rani')] });
  t.use(A('Ashva')); t.use(A('Promotion'));
  const up = inc(t.m(0), A('Maharani')); t.end(); t.use('Dark Hole');
  return check([[up, 'no Maharani'], [inc(t.m(0), A('Rani')), 'not treated as a Synchro Summon']]);
});
test('Promotion in the GY steps a Pawn back', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Promotion'), G], [0, A('Pawn Spark'), M, 2], [1, 'Mirror Force', S, 1, POS.FACEDOWN_DEFENSE]]);
  t.use(A('Raja'), { col: [1] }); t.use(A('Promotion'));
  return check([[t.st(1)[1] === A('Pawn Spark'), 'not in the back row'], [inc(t.gy(1), 'Mirror Force'), 'no capture'], [inc(t.rm(0), A('Promotion')), 'Promotion not banished']]);
});
test('Castling finds Raja in the Deck and brings Ratha', () => {
  const t = new Table([[0, A('Castling'), H], [0, A('Ratha'), G]], { deck: [A('Raja')] });
  t.use(A('Castling'));
  return check([[t.st(0)[5] === A('Raja'), 'no Raja'], [inc(t.m(0), A('Ratha')), 'no Ratha']]);
});
test('Castling in the GY saves Raja once', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Castling'), G], [1, "Harpie's Feather Duster", H]]);
  t.end(); t.use("Harpie's Feather Duster");
  return check([[t.st(0)[5] === A('Raja'), 'Raja was destroyed'], [inc(t.rm(0), A('Castling')), 'Castling not banished']]);
});
test('Gambit trades a Pawn for any card, and gets it back later', () => {
  const t = new Table([[0, A('Gambit'), S, 0, POS.FACEDOWN_DEFENSE], [0, A('Pawn Soot'), M, 2], [1, 'Jinzo', H], [1, 'Dark Magician', M, 2]]);
  t.use(A('Gambit'), { pick: [A('Pawn Soot'), 'Dark Magician'] });
  const gone = inc(t.rm(1), 'Dark Magician'), sameTurn = t.has('activates', A('Gambit')) >= 0;
  t.end(); t.end(); t.use(A('Gambit'));
  return check([[gone, 'Dark Magician not banished'], [!sameTurn, 'GY effect usable the same turn'], [inc(t.hand(0), A('Pawn Soot')), 'Pawn not returned']]);
});
test('v4: Gambit is a Quick-Play Spell, so it works from the hand going second', () => {
  const t = new Table([[0, A('Gambit'), H], [0, A('Pawn Spark'), M, 2], [1, 'Dark Magician', M, 2]]);
  t.use(A('Gambit'), { pick: [A('Pawn Spark'), 'Dark Magician'] });
  return check([[inc(t.rm(1), 'Dark Magician'), 'Dark Magician not banished']]);
});
test('v4: going second, Wick + Gaja clear 2 monsters and 3 Spells', () => {
  const FD = POS.FACEDOWN_DEFENSE;
  const t = new Table([[0, A('Pawn Wick'), H], [0, A('Gaja'), H], [1, 'Jinzo', M, 1], [1, 'Mystical Elf', M, 3],
    [1, 'Pot of Greed', S, 0, FD], [1, 'Messenger of Peace', S, 2], [1, 'Dark Hole', S, 4, FD]],
    { deck: [A('Pawn Spark'), A('Raja'), A('Ashva')], extra: [A('Turaga'), A('Vimana')] });
  t.summon(A('Pawn Wick'), { pick: [A('Pawn Spark'), A('Raja')] });
  t.use(A('Raja'), { pick: [A('Ashva')] });
  t.use(A('Raja'), { col: [2], pick: [A('Pawn Spark')] });
  t.use(A('Gaja'), { pick: ['Jinzo', 'Mystical Elf'] });
  t.use(A('Ashva'), { col: [4, 0], pick: [A('Pawn Spark')] });
  t.synchro(A('Turaga'), { pick: ['Messenger of Peace', A('Pawn Spark'), A('Vimana')], chain: [A('Raja'), A('Turaga')] });
  const left = [...t.m(1), ...t.st(1)].filter(Boolean);
  return check([[left.length === 0, 'their field still has: ' + left], [inc(t.m(0), A('Vimana')), 'no Vimana: ' + t.m(0)]]);
});
for (const order of ['pawn first', 'Raja first']) test(`v5.1: Wick plays through Ash Blossom to Maharani (Ash on the ${order === 'pawn first' ? 'Raja search' : 'Pawn Summon'})`, () => {
  const t = new Table([[0, A('Pawn Wick'), H], [1, 'Ash Blossom & Joyous Spring', H]],
    { deck: [A('Pawn Spark'), A('Raja'), A('Rani'), A('Pawn Soot'), A('Promotion'), A('Raja')], extra: [A('Maharani'), A('Vimana')], refuse: [A('Raja')] });
  t.summon(A('Pawn Wick'), { pick: [A('Pawn Spark'), A('Raja'), A('Raja')], chain: order === 'pawn first' ? ['Ash Blossom & Joyous Spring'] : [A('Pawn Wick') + '#2', 'Ash Blossom & Joyous Spring'] }); // Ash answers the last effect put on the chain
  const hit = inc(t.m(0), A('Pawn Spark')) ? 'Raja search' : 'Pawn Summon';
  const ashed = inc(t.gy(1), 'Ash Blossom & Joyous Spring');
  const sparkOut = inc(t.m(0), A('Pawn Spark'));
  if (!inc(t.hand(0), A('Raja'))) return 'no Raja in hand: ' + t.hand(0) + ' | field ' + t.m(0);
  t.use(A('Raja'), { pick: [A('Rani')] });
  t.use(A('Rani'), { pick: sparkOut ? [A('Pawn Soot')] : [A('Pawn Spark')] });
  if (!sparkOut) t.use(A('Pawn Spark'), { pick: [A('Promotion')] });
  t.use(A('Raja'), { desc: 1, pick: [A('Pawn Spark')] });
  t.synchro(A('Maharani'), { pick: [A('Pawn Wick'), A('Rani')] });
  return check([[ashed, 'Ash was not used'], [hit === (order === 'pawn first' ? 'Raja search' : 'Pawn Summon'), 'Ash hit the ' + hit], [inc(t.m(0), A('Maharani')), 'no Maharani: ' + t.m(0) + ' | hand ' + t.hand(0)], [inc(t.st(0), A('Raja')), 'no Raja on the field']]);
});
test('v5.1: Spark Summons itself from the hand next to an Agniranga monster, and finds a Spell/Trap', () => {
  const t = new Table([[0, A('Pawn Spark'), H], [0, A('Ashva'), M, 1]], { deck: [A('Gambit')] }), u = new Table([[0, A('Pawn Spark'), H]]);
  t.use(A('Pawn Spark'), { pick: [A('Gambit')] });
  return check([[inc(t.m(0), A('Pawn Spark')), 'not Summoned'], [inc(t.hand(0), A('Gambit')), 'no search'], [u.has('activates', A('Pawn Spark')) < 0, 'usable with no Agniranga monster']]);
});
test('Only the owner can use a Pawn as material', () => {
  const t = new Table([[0, A('Raja'), S, 5], [0, A('Pawn Spark'), M, 2], [1, 'Dark Magician', M, 2]], { refuse: [A('Raja')], extra2: ['Crimson Blader', 'Linkuriboh'] });
  t.use(A('Raja'), { desc: 1 }); t.end();
  return check([[inc(t.m(1), A('Pawn Spark')), 'setup'], [t.has('special_summons', 'Crimson Blader') < 0, 'they can Synchro with it'], [t.has('special_summons', 'Linkuriboh') < 0, 'they can Link with it']]);
});
test('Snake-Eye Ash finds a Pawn, and Flamberge Dragon revives two', () => {
  const t = new Table([[0, 'Snake-Eye Ash', H], [0, 'Snake-Eyes Flamberge Dragon', S, 0], [0, A('Pawn Wick'), G], [0, A('Pawn Ember'), G], [1, 'Dark Hole', H], [0, 'Snake-Eyes Flamberge Dragon', M, 3]], { deck: [A('Pawn Soot')] });
  t.summon('Snake-Eye Ash', { pick: [A('Pawn Soot')] }); const found = inc(t.hand(0), A('Pawn Soot'));
  t.end(); t.use('Dark Hole', { pick: [A('Pawn Wick')] });
  return check([[found, 'Ash did not find Soot'], [t.m(0).filter(Boolean).length === 2 && inc(t.m(0), A('Pawn Wick')), 'not revived: ' + t.m(0)]]);
});

// ---------------------------------------------------------------- Boogie Down
const B = (n) => 'Boogie Down ' + n, TOK = 'Boogie Token';
const tokens = (t, p) => t.m(p).filter((x) => x === TOK).length;
test('Mr. Dance finds DJ KCool, then only Boogie Down can come from the Extra Deck', () => {
  const t = new Table([[0, B('with Mr. Dance'), H], [0, 'Snake-Eye Ash', M, 2]], { deck: [B('with DJ KCool')], extra: ['Linkuriboh', B('Conga')] });
  t.summon(B('with Mr. Dance'), { pick: [B('with DJ KCool')] });
  return check([[inc(t.hand(0), B('with DJ KCool')), 'no search'], [t.has('special_summons', 'Linkuriboh') < 0, 'lock did not stop Linkuriboh']]);
});
test('DJ KCool Summons itself next to a Boogie Down monster and finds a Spell/Trap', () => {
  const t = new Table([[0, B('with DJ KCool'), H], [0, B('with Roller Blader Raver'), M, 2]], { deck: [B('Change Partners')] });
  t.use(B('with DJ KCool'), { pick: [B('Change Partners')] });
  return check([[inc(t.m(0), B('with DJ KCool')), 'not Summoned'], [inc(t.hand(0), B('Change Partners')), 'no search']]);
});
test('Conga revives a Level 4, and Mr. Dance leaves a Boogie Token on their field', () => {
  const t = new Table([[0, B('with Mr. Dance'), M, 1], [0, B('with DJ KCool'), M, 3]], { extra: [B('Conga')] });
  t.synchro(B('Conga'), { pick: [B('with Mr. Dance'), B('with DJ KCool'), B('with DJ KCool')] });
  return check([[inc(t.m(0), B('Conga')), 'no Conga'], [t.m(0).filter((x) => x && x.includes('with')).length === 1, 'nothing revived: ' + t.m(0)], [tokens(t, 1) === 1, 'no Token: ' + t.m(1)]]);
});
test('Boogie Tokens cannot be Link Material for the opponent', () => {
  const t = new Table([[0, B('with Mr. Dance'), M, 1], [0, B('with DJ KCool'), M, 3], [1, 'Mystical Elf', H]], { extra: [B('Conga')], extra2: ['Linkuriboh', 'Salamangreat Almiraj'] });
  t.synchro(B('Conga')); t.end();
  return check([[tokens(t, 1) === 1, 'setup: ' + t.m(1)], [t.has('special_summons', 'Linkuriboh') < 0, 'they can Link with the Token']]);
});
test('Disco Diva Synchro Summons Lockstep, which negates a face-up card', () => {
  const t = new Table([[0, B('with Disco Diva'), M, 1], [0, B('with Mr. Dance'), M, 3], [1, 'Jinzo', M, 2]], { extra: [B('Tango'), B('Lockstep'), B('Breakspin'), B('Conga')] });
  t.use(B('with Disco Diva'), { option: 1, pick: [B('Lockstep'), 'Jinzo'] });
  return check([[inc(t.m(0), B('Lockstep')), 'no Lockstep: ' + t.m(0)], [t.h.snapshot(0).players[1].mzone[2]?.disabled, 'Jinzo not negated']]);
});
test('Disco Diva Xyz Summons Breakspin', () => {
  const t = new Table([[0, B('with Disco Diva'), M, 1], [0, B('with Mr. Dance'), M, 3]], { extra: [B('Breakspin')] });
  t.use(B('with Disco Diva'));
  return check([[inc(t.m(0), B('Breakspin')), 'no Breakspin: ' + t.m(0)]]);
});
test('Last Dance makes Tango, which takes a monster and leaves a Token in its seat', () => {
  const t = new Table([[0, B('Last Dance'), H], [0, B('with Mr. Dance'), H], [0, B('with DJ KCool'), H], [1, 'Dark Magician', M, 2]], { extra: [B('Tango')], refuse: [B('with Mr. Dance')] });
  t.use(B('Last Dance'), { pick: [B('Tango'), 'Dark Magician'] });
  return check([[inc(t.m(0), B('Tango')), 'no Tango'], [inc(t.m(0), 'Dark Magician'), 'no control: ' + t.m(0)], [tokens(t, 1) === 1, 'no Token: ' + t.m(1)]]);
});
test('Boogeyman: two different dances make him, and he fills the empty seats (max. 3)', () => {
  const t = new Table([[0, B('Last Dance'), H], [0, B('Conga'), M, 5], [0, B('Lockstep'), M, 2], [1, TOK, M, 0, POS.FACEUP_DEFENSE]], { extra: [B('Boogeyman')] });
  t.use(B('Last Dance'), { pick: [B('Boogeyman')] });
  return check([[inc(t.m(0), B('Boogeyman')), 'no Boogeyman: ' + t.m(0)], [tokens(t, 1) === 3, 'expected 3 Tokens: ' + t.m(1)]]);
});
test('Boogeyman cannot be made from two monsters of the same dance', () => {
  const t = new Table([[0, B('Last Dance'), H], [0, B('Lockstep'), M, 1], [0, B('Lockstep'), M, 3]], { extra: [B('Boogeyman')] });
  return check([[t.has('activates', B('Last Dance')) < 0, 'Last Dance could make him']]);
});
test('Dance Floor finds Mr. Dance, and a Token stops battle destruction', () => {
  const t = new Table([[0, B('Dance Floor'), H], [0, B('with DJ KCool'), M, 2, POS.FACEUP_ATTACK], [1, TOK, M, 0, POS.FACEUP_DEFENSE], [1, 'Dark Magician', M, 2]], { deck: [B('with Mr. Dance')] });
  t.use(B('Dance Floor'), { pick: [B('with Mr. Dance')] }); t.end(); t.battle(); t.attack({ pick: [B('with DJ KCool')] });
  return check([[inc(t.hand(0), B('with Mr. Dance')), 'no search'], [inc(t.m(0), B('with DJ KCool')), 'DJ KCool was destroyed']]);
});
test('Roller Blader Raver Tributes their Token, then gets a monster back', () => {
  const t = new Table([[0, B('with Roller Blader Raver'), H], [1, TOK, M, 0, POS.FACEUP_DEFENSE], [0, B('with Mr. Dance'), G]]);
  t.use(B('with Roller Blader Raver'));
  return check([[inc(t.m(0), B('with Roller Blader Raver')), 'not Summoned'], [tokens(t, 1) === 0, 'Token still there'], [inc(t.hand(0), B('with Mr. Dance')), 'nothing returned']]);
});
test('Rave Special Summons from the Deck once a Token is out', () => {
  const t = new Table([[0, B('Rave'), H], [1, TOK, M, 0, POS.FACEUP_DEFENSE]], { deck: [B('with Disco Diva')] });
  t.use(B('Rave'), { option: 1 });
  return check([[inc(t.m(0), B('with Disco Diva')), 'nothing Summoned: ' + t.m(0)]]);
});
test('You Cannot Boogie Down! needs an Extra Deck dance, then puts out 2 Tokens', () => {
  const a = new Table([[0, 'You Cannot Boogie Down!', H], [0, B('with Mr. Dance'), M, 2]]);
  const t = new Table([[0, 'You Cannot Boogie Down!', H], [0, B('Conga'), M, 5]]);
  t.use('You Cannot Boogie Down!');
  return check([[a.has('activates', 'You Cannot Boogie Down!') < 0, 'usable with only a Main Deck monster'], [tokens(t, 1) === 2, 'expected 2: ' + t.m(1)]]);
});
test('Change Partners swaps a dancer for a dance you do not have', () => {
  const t = new Table([[0, B('Change Partners'), S, 1, POS.FACEDOWN_DEFENSE], [0, B('Conga'), M, 5], [0, B('with DJ KCool'), M, 2]], { extra: [B('Conga'), B('Lockstep'), B('Boogeyman')] });
  t.use(B('Change Partners'), { pick: [B('with DJ KCool')] });
  return check([[inc(t.m(0), B('Lockstep')), 'no Lockstep: ' + t.m(0)], [!inc(t.m(0), B('with DJ KCool')), 'DJ KCool was not Tributed']]);
});
test('Lights Out cashes in two Tokens for two cards', () => {
  const t = new Table([[0, B('Lights Out'), S, 1, POS.FACEDOWN_DEFENSE], [1, TOK, M, 0, POS.FACEUP_DEFENSE], [1, TOK, M, 1, POS.FACEUP_DEFENSE], [1, 'Dark Magician', M, 2], [1, 'Mirror Force', S, 2, POS.FACEDOWN_DEFENSE]]);
  t.use(B('Lights Out'), { pick: [TOK, 'Dark Magician'] });
  return check([[inc(t.gy(1), 'Dark Magician'), 'not destroyed: ' + t.gy(1)], [tokens(t, 1) === 1, 'one Token should be left: ' + t.m(1)], [!inc(t.gy(1), 'Mirror Force'), 'destroyed more than it Tributed']]);
});
test('Breakspin knocks a monster face-down', () => {
  const t = new Table([[0, B('with Disco Diva'), M, 1], [0, B('with Mr. Dance'), M, 3], [1, 'Dark Magician', M, 2]], { extra: [B('Breakspin')], refuse: [B('with Mr. Dance')] });
  t.use(B('with Disco Diva')); t.use(B('Breakspin'));
  const x = t.h.snapshot(0).players[1].mzone[2];
  return check([[x && x.position & POS.FACEDOWN, 'still face-up']]);
});

// ---- Halcyon
const K = (n) => 'Halcyon ' + n;
const KDECK = [K('Squire'), K('Lancer'), K('Sentinel'), K('Lancer'), K('Rally'), K('Oath'), K('Banner')];
const KEXTRA = [K('Paladin Aster'), K('Warden Corona'), K('Knight Eclipse'), K('Sovereign Solstice')];
function heraldLine(o = {}) {
  const t = new Table([[0, K('Herald'), H], ...(o.foe ?? [])], { deck: KDECK, extra: KEXTRA });
  t.use(K('Herald'), { desc: 0, pick: [K('Squire')] });
  t.use(K('Squire'), { pick: [K('Lancer'), K('Rally')], chain: o.chain1 ?? [] });
  t.synchro(K('Sovereign Solstice'), { pick: [K('Herald'), K('Squire'), ...(o.ashed ? [K('Lancer'), K('Herald'), K('Rally'), K('Oath')] : [K('Sentinel'), K('Herald'), K('Oath')])], chain: o.chain2 ?? [] });
  return t;
}
test('Halcyon: Herald alone ends on Solstice, Aster and Corona with Rally and Oath in hand', () => {
  const t = heraldLine();
  t.synchro(K('Paladin Aster'), { pick: [K('Lancer'), K('Sentinel'), K('Squire'), K('Squire')] });
  t.synchro(K('Warden Corona'), { pick: [K('Herald'), K('Squire'), K('Lancer'), K('Banner')] });
  const m = t.m(0), h = t.hand(0);
  return check([[inc(m, K('Sovereign Solstice')), 'no Solstice: ' + m], [inc(m, K('Paladin Aster')), 'no Aster: ' + m], [inc(m, K('Warden Corona')), 'no Corona: ' + m],
    [inc(h, K('Rally')) && inc(h, K('Oath')), 'hand: ' + h]]);
});
test('Halcyon: with Ash on Squire, Herald still ends on Solstice and Aster with Rally and Oath', () => {
  const t = heraldLine({ foe: [[1, 'Ash Blossom & Joyous Spring', H]], chain1: ['Ash Blossom & Joyous Spring'], ashed: true });
  const ashed = inc(t.gy(1), 'Ash Blossom & Joyous Spring');
  t.synchro(K('Paladin Aster'), { pick: [K('Herald'), K('Lancer'), K('Squire')] });
  const m = t.m(0), h = t.hand(0);
  return check([[ashed, 'Ash not used'], [inc(m, K('Sovereign Solstice')) && inc(m, K('Paladin Aster')), 'board: ' + m], [inc(h, K('Rally')) && inc(h, K('Oath')), 'hand: ' + h]]);
});
test('Halcyon: with Impermanence on Squire, Herald still ends on Solstice and Aster', () => {
  const t = heraldLine({ foe: [[1, 'Infinite Impermanence', S, 1, POS.FACEDOWN_DEFENSE]], chain1: ['Infinite Impermanence'], ashed: true });
  const hit = inc(t.gy(1), 'Infinite Impermanence');
  t.synchro(K('Paladin Aster'), { pick: [K('Herald'), K('Lancer'), K('Squire')] });
  const m = t.m(0);
  return check([[hit, 'Impermanence not used'], [inc(m, K('Sovereign Solstice')) && inc(m, K('Paladin Aster')), 'board: ' + m]]);
});
test('Halcyon: Lancer cannot Summon itself on an empty board, but can when they have a monster', () => {
  const a = new Table([[0, K('Lancer'), H]]), b = new Table([[0, K('Lancer'), H], [1, 'Dark Magician', M, 2]], { deck: [K('Rally')] });
  b.use(K('Lancer'), { pick: [K('Rally')] });
  return check([[a.has('activates', K('Lancer')) < 0, 'usable on an empty board'], [inc(b.m(0), K('Lancer')) && inc(b.hand(0), K('Rally')), 'b: ' + b.m(0) + ' | ' + b.hand(0)]]);
});
test('Halcyon: Oath from the hand going second makes an Xyz', () => {
  const t = new Table([[0, K('Oath'), H], [1, 'Dark Magician', M, 2]], { deck: [K('Herald'), K('Lancer'), K('Squire')], extra: [K('Paladin Aster')], refuse: [K('Herald'), K('Lancer')] });
  t.use(K('Oath'), { pick: [K('Herald'), K('Lancer'), K('Paladin Aster')] });
  return check([[inc(t.m(0), K('Paladin Aster')), 'no Aster: ' + t.m(0)]]);
});
test('Halcyon: Rally negates and destroys while you control a Halcyon Synchro', () => {
  const t = new Table([[0, K('Rally'), H], [0, K('Sovereign Solstice'), M, 2], [1, 'Messenger of Peace', S, 2]]);
  t.use(K('Rally'), { pick: ['Messenger of Peace'] });
  return check([[inc(t.gy(1), 'Messenger of Peace'), 'not destroyed: ' + t.st(1)]]);
});
function knights(xyz) {
  const t = new Table([[0, K('Herald'), M, 1], [0, K('Squire'), M, 2], [1, 'Dark Magician', M, 2]], { extra: [xyz], refuse: [K('Herald'), K('Squire')], deck2: ['Effect Veiler', 'Pot of Greed'] });
  t.synchro(xyz, { pick: [K('Herald'), K('Squire')] });
  return t;
}
test('Halcyon: Aster negates and destroys an opponent\'s card on their turn', () => {
  const t = knights(K('Paladin Aster')); t.end();
  t.use('Pot of Greed', { chain: [K('Paladin Aster')] });
  return check([[inc(t.gy(1), 'Pot of Greed'), 'Pot was not negated: ' + t.gy(1)], [t.hand(1).length < 7, 'they drew 2: ' + t.hand(1).length]]);
});
test('Halcyon: Solstice negates an opponent\'s Summon', () => {
  const t = new Table([[0, K('Sovereign Solstice'), M, 2]], { deck2: ['Effect Veiler'] }); t.end();
  t.summon('Effect Veiler', { chain: [K('Sovereign Solstice')] });
  return check([[inc(t.gy(1), 'Effect Veiler'), 'not destroyed: ' + t.m(1)]]);
});
test('Halcyon: Eclipse banishes a monster on the opponent\'s turn', () => {
  const t = knights(K('Knight Eclipse')); t.end({ chain: [K('Knight Eclipse')], pick: ['Dark Magician'] });
  return check([[inc(t.rm(1), 'Dark Magician'), 'nothing banished: ' + t.m(1)]]);
});
test('Halcyon: Corona bounces a card on the opponent\'s turn', () => {
  const t = knights(K('Warden Corona')); t.end({ chain: [K('Warden Corona')], pick: ['Dark Magician'] });
  return check([[inc(t.hand(1), 'Dark Magician'), 'not returned: ' + t.m(1)]]);
});
test('Halcyon: Sentinel jumps in on the opponent\'s turn and makes an Xyz', () => {
  const t = new Table([[0, K('Herald'), M, 1], [0, K('Sentinel'), H]], { extra: [K('Paladin Aster')], deck2: ['Effect Veiler'] });
  t.end({ chain: [K('Sentinel')], pick: [K('Paladin Aster')] });
  if (!inc(t.m(0), K('Paladin Aster'))) t.summon('Effect Veiler', { chain: [K('Sentinel')], pick: [K('Paladin Aster')] });
  return check([[inc(t.m(0), K('Paladin Aster')), 'no Aster: ' + t.m(0) + ' | hand ' + t.hand(0)]]);
});
// ---------------------------------------------------------------- Ace♡Soul and the Alia Terra
const AS = (n) => 'Ace♡Soul - ' + n, AT = (n) => n + ' of the Alia Terra';
const SAL = AS('Salome'), PJ = AS('Paperjack'), ASHA = AT('Asha'), MASQ = AT('Masquerade'), LAT = AT('Lattice'), CONIX = AT('Conix'), MORD_AT = AT('Mordane');
const TOP = 'The Big Top of the Alia Terra', DEALT = 'Dealt the Ace of Hearts', CROSS = 'Crossing Into Alia Terra', CHOIR = AT('Submerged Choir'), ENCORE = AT('Encore');
const HARL = AS('Harlequade'), VAN = AS('Vanthe'), GRIM = AS('Grimnath'), MORD = AS('Mordane'), ULG = AS('Ulgrum');
const ELD = 'Alia Terra - Eldritch Grimnath', ULG_AT = 'Alia Terra - Ulgrum', HOLLOW = 'Alia Terra - Hollow Ringmaster';
test('Ace♡Soul: Asha Summons Masquerade from the Deck, which Sets The Big Top', () => {
  const t = new Table([[0, ASHA, H]], { deck: [MASQ, TOP] });
  t.use(ASHA, { pick: [MASQ, TOP] });
  return check([[inc(t.m(0), MASQ), 'no Masquerade: ' + t.m(0)], [inc(t.st(0), TOP), 'Big Top not Set: ' + t.st(0)], [inc(t.gy(0), ASHA), 'Asha not discarded']]);
});
test('Ace♡Soul: Asha counts as a Zombie in the Deck (Lattice finds her)', () => {
  const t = new Table([[0, LAT, H], [0, SAL, G]], { deck: [ASHA] });
  t.synchro(LAT);
  t.use(LAT, { pick: [ASHA, ASHA] });
  return check([[inc(t.gy(0), LAT), 'Lattice not sent'], [inc(t.gy(0), ASHA), 'Asha was not found (then discarded): hand ' + t.hand(0) + ' gy ' + t.gy(0)]]);
});
test('Ace♡Soul: Salome sends Paperjack, which finds Crossing Into Alia Terra', () => {
  const t = new Table([[0, SAL, H]], { deck: [PJ, CROSS] });
  t.summon(SAL, { pick: [PJ, CROSS] });
  return check([[inc(t.gy(0), PJ), 'Paperjack not sent: ' + t.gy(0)], [inc(t.hand(0), CROSS), 'no Crossing: ' + t.hand(0)]]);
});
test('Ace♡Soul: Crossing fuses Salome + Masquerade into Vanthe; Salome draws, Masquerade refills, Asha returns, Vanthe Sets Choir', () => {
  const t = new Table([[0, CROSS, H], [0, SAL, M, 1], [0, MASQ, M, 2], [0, ASHA, G]], { deck: [LAT, CHOIR], extra: [VAN] });
  t.use(CROSS, { pick: [VAN, SAL, MASQ, LAT, CHOIR] });
  return check([[inc(t.m(0), VAN), 'no Vanthe: ' + t.m(0)], [inc(t.m(0), ASHA), 'Asha did not come back: ' + t.m(0)], [inc(t.st(0), CHOIR), 'Choir not Set: ' + t.st(0)],
    [inc(t.gy(0), LAT), 'Masquerade did not send Lattice: ' + t.gy(0)], [!inc(t.gy(0), MASQ), 'Masquerade stayed in the GY'], [t.hand(0).length === 1, 'Salome did not draw: ' + t.hand(0)]]);
});
test('Ace♡Soul: Crossing banishes the material it takes from the GY, then gets Salome back', () => {
  const t = new Table([[0, CROSS, H], [0, SAL, M, 2], [0, PJ, G]], { extra: [VAN] });
  t.use(CROSS, { pick: [VAN, SAL, PJ] });
  t.use(CROSS, { pick: [SAL] });
  return check([[inc(t.m(0), VAN), 'no Vanthe: ' + t.m(0)], [inc(t.rm(0), PJ), 'Paperjack not banished: ' + t.rm(0)], [inc(t.hand(0), SAL), 'Salome not back: ' + t.hand(0)]]);
});
test('Ace♡Soul: The Big Top returns a banished Zombie when an Ace♡Soul Fusion arrives', () => {
  const t = new Table([[0, TOP, H], [0, CROSS, H], [0, SAL, M, 2], [0, PJ, G]], { extra: [VAN] });
  t.use(TOP);
  t.use(CROSS, { pick: [VAN, SAL, PJ, PJ] });
  return check([[inc(t.m(0), VAN), 'no Vanthe'], [inc(t.gy(0), PJ), 'Paperjack not returned: rm ' + t.rm(0) + ' gy ' + t.gy(0)]]);
});
test('Ace♡Soul: Vanthe turns into Harlequade on the opponent\'s turn', () => {
  const t = new Table([[0, VAN, M, 2], [0, MASQ, G]], { extra: [HARL] });
  t.end({ chain: [VAN], pick: [HARL, MASQ] });
  return check([[inc(t.m(0), HARL), 'no Harlequade: ' + t.m(0)], [inc(t.rm(0), VAN), 'Vanthe not banished'], [inc(t.hand(0), MASQ), 'Harlequade did not add Masquerade: ' + t.hand(0)]]);
});
test('Ace♡Soul: Harlequade negates a monster effect by banishing a Zombie', () => {
  const t = new Table([[0, HARL, M, 2], [0, CONIX, G], [1, 'Snake-Eye Ash', H]], { deck2: ['Snake-Eye Oak', 'Snake-Eye Oak'] });
  t.end();
  t.summon('Snake-Eye Ash', { chain: [HARL], pick: [CONIX] });
  return check([[inc(t.rm(0), CONIX), 'no cost paid: ' + t.rm(0)], [t.hand(1).length === 1, 'Ash searched anyway: ' + t.hand(1)]]);
});
test('Ace♡Soul: Grimnath fuses itself with a GY monster into Mordane, which destroys 2', () => {
  const t = new Table([[0, GRIM, M, 2], [0, CONIX, G], [1, 'Dark Magician', M, 2], [1, 'Messenger of Peace', S, 2]], { extra: [MORD] });
  t.use(GRIM, { pick: [CONIX, MORD, 'Dark Magician', 'Messenger of Peace'] });
  return check([[inc(t.m(0), MORD), 'no Mordane: ' + t.m(0)], [inc(t.rm(0), CONIX), 'Conix not banished: ' + t.rm(0)],
    [inc(t.gy(1), 'Dark Magician') && inc(t.gy(1), 'Messenger of Peace'), 'not both destroyed: ' + t.gy(1)]]);
});
test('Ace♡Soul: Mordane, sent to the GY, revives 2 Ace♡Soul monsters', () => {
  const t = new Table([[0, MORD, M, 2], [0, SAL, G], [0, PJ, G], [1, 'Raigeki', H]]);
  t.end();
  t.use('Raigeki', { pick: [SAL, PJ] });
  return check([[inc(t.m(0), SAL) && inc(t.m(0), PJ), 'not revived: ' + t.m(0)]]);
});
test('Ace♡Soul: Eldritch Grimnath fuses the Fusion it points to with a GY monster', () => {
  const t = new Table([[0, ELD, M, 5], [0, VAN, M, 1], [0, CONIX, G], [1, 'Dark Magician', M, 2]], { extra: [MORD] });
  t.use(ELD, { pick: [VAN, CONIX, MORD, 'Dark Magician'] });
  return check([[inc(t.m(0), MORD), 'no Mordane: ' + t.m(0)], [inc(t.rm(0), CONIX), 'Conix not banished: ' + t.rm(0)], [inc(t.gy(1), 'Dark Magician'), 'nothing destroyed']]);
});
test('Ace♡Soul: Paperjack discards itself to fuse Ulgrum from the GY, and Ulgrum returns a banished Zombie', () => {
  const t = new Table([[0, PJ, H], [0, SAL, G], [0, ASHA, G]], { extra: [ULG] });
  t.use(PJ, { pick: [ULG, SAL, PJ, ASHA] });
  return check([[inc(t.m(0), ULG), 'no Ulgrum: ' + t.m(0) + ' | gy ' + t.gy(0)], [t.rm(0).filter(Boolean).length + t.gy(0).filter(Boolean).length === 3, 'materials lost: rm ' + t.rm(0) + ' gy ' + t.gy(0)],
    [t.rm(0).filter(Boolean).length >= 2, 'materials not banished (Ulgrum then returns some): rm ' + t.rm(0)]]);
});
test('Ace♡Soul: Ulgrum negates and banishes an opponent\'s card', () => {
  const t = new Table([[0, ULG, M, 2], [0, CONIX, G], [1, 'Pot of Greed', H]]);
  t.end();
  t.use('Pot of Greed', { chain: [ULG], pick: [CONIX] });
  return check([[inc(t.rm(1), 'Pot of Greed'), 'Pot not banished: ' + t.rm(1)], [t.hand(1).length === 1, 'they drew 2: ' + t.hand(1)]]);
});
test('Ace♡Soul: Submerged Choir negates a monster effect while you control an Ace♡Soul Fusion', () => {
  const t = new Table([[0, CHOIR, S, 1, POS.FACEDOWN_DEFENSE], [0, VAN, M, 2], [1, 'Snake-Eye Ash', H]], { deck2: ['Snake-Eye Oak', 'Snake-Eye Oak'] });
  t.end();
  t.summon('Snake-Eye Ash', { chain: [CHOIR] });
  return check([[inc(t.gy(0), CHOIR), 'Choir not used: ' + t.st(0)], [t.hand(1).length === 1, 'Ash searched anyway: ' + t.hand(1)]]);
});
test('Ace♡Soul: Conix, discarded, Summons itself and a revealed monster', () => {
  const t = new Table([[0, SAL, H], [0, CONIX, H], [0, MASQ, H]]);
  t.use(SAL, { pick: [CONIX, MASQ] });
  return check([[inc(t.m(0), SAL) && inc(t.m(0), CONIX) && inc(t.m(0), MASQ), 'expected 3 monsters: ' + t.m(0)]]);
});
test('Ace♡Soul: Masquerade Summons itself next to a Zombie and Sets a Trap', () => {
  const t = new Table([[0, MASQ, H], [0, SAL, M, 2]], { deck: [CHOIR] });
  t.synchro(MASQ, { pick: [CHOIR] });
  return check([[inc(t.m(0), MASQ), 'not Summoned'], [inc(t.st(0), CHOIR), 'Choir not Set: ' + t.st(0)]]);
});
test('Ace♡Soul: Mordane of the Alia Terra arrives free when behind, and breaks a Spell/Trap as Link Material', () => {
  const t = new Table([[0, MORD_AT, H], [0, SAL, M, 2], [1, 'Dark Magician', M, 1], [1, 'Mystical Elf', M, 2], [1, 'Messenger of Peace', S, 2]], { extra: [ELD] });
  t.synchro(MORD_AT);
  t.synchro(ELD, { pick: [MORD_AT, SAL, 'Messenger of Peace'] });
  return check([[inc(t.m(0), ELD), 'no Eldritch Grimnath: ' + t.m(0)], [inc(t.gy(1), 'Messenger of Peace'), 'Spell not destroyed: ' + t.st(1)]]);
});
test('Ace♡Soul: Hollow Ringmaster shuffles away one card per Ace♡Soul name in the GY', () => {
  const t = new Table([[0, ASHA, M, 1], [0, SAL, M, 2], [0, VAN, M, 3], [0, PJ, G], [1, 'Dark Magician', M, 1], [1, 'Mystical Elf', M, 2], [1, 'Messenger of Peace', S, 2], [1, 'Pot of Greed', S, 3]], { extra: [HOLLOW] });
  t.synchro(HOLLOW, { pick: [ASHA, SAL, VAN, 'Dark Magician', 'Mystical Elf', 'Messenger of Peace'] });
  const left = [...t.m(1), ...t.st(1)].filter(Boolean);
  return check([[inc(t.m(0), HOLLOW), 'no Hollow Ringmaster: ' + t.m(0)], [left.length === 1, 'expected 1 card left: ' + left]]);
});
test('Ace♡Soul: Alia Terra Ulgrum brings a Level 7 Zombie from the Deck or GY', () => {
  const t = new Table([[0, ASHA, M, 1], [0, SAL, M, 2], [0, MASQ, M, 3]], { deck: [LAT], extra: [ULG_AT] });
  t.synchro(ULG_AT, { pick: [ASHA, SAL, MASQ, LAT] });
  return check([[inc(t.m(0), ULG_AT), 'no Ulgrum: ' + t.m(0)], [inc(t.m(0), LAT) || inc(t.m(0), MASQ), 'no Level 7 Summoned: ' + t.m(0)]]);
});
test('Ace♡Soul: Encore Summons an Alia Terra monster from the hand', () => {
  const t = new Table([[0, ENCORE, S, 1], [0, CONIX, G], [0, MASQ, H]]);
  t.use(ENCORE, { pick: [CONIX, MASQ] });
  return check([[inc(t.m(0), MASQ), 'not Summoned: ' + t.m(0)], [inc(t.rm(0), CONIX), 'no cost']]);
});
test('Ace♡Soul: after Dealt the Ace of Hearts only Zombies come from the Extra Deck', () => {
  const t = new Table([[0, DEALT, H], [0, 'Dark Magician', M, 2]], { deck: [ASHA], extra: ['Link Spider'] });
  const before = t.has('special_summons', 'Link Spider');
  t.use(DEALT, { pick: [ASHA] });
  return check([[inc(t.hand(0), ASHA), 'no search'], [t.has('special_summons', 'Link Spider') < 0, 'lock did not stop Linkuriboh (before: ' + before + ')']]);
});
test('Ace♡Soul: Crossing fuses a monster from the hand with one banished from the GY', () => {
  const t = new Table([[0, CROSS, H], [0, SAL, H], [0, ASHA, G]], { extra: [VAN] });
  t.use(CROSS, { pick: [VAN, SAL, ASHA] });
  return check([[inc(t.m(0), VAN), 'no Vanthe: ' + t.m(0) + ' | hand ' + t.hand(0) + ' | gy ' + t.gy(0)], [inc(t.rm(0), ASHA), 'Asha not banished: ' + t.rm(0)], [inc(t.gy(0), SAL), 'Salome not sent from the hand']]);
});
test('Ace♡Soul: Crossing fuses 2 monsters from the hand', () => {
  const t = new Table([[0, CROSS, H], [0, SAL, H], [0, MASQ, H]], { extra: [VAN] });
  t.use(CROSS, { pick: [VAN, SAL, MASQ] });
  return check([[inc(t.m(0), VAN), 'no Vanthe: ' + t.m(0) + ' | hand ' + t.hand(0)]]);
});
for (const c of cards.values()) if (c[F.CODE] >= 912000000 && c[F.CODE] < 912001000) { const h = newHost({ decks: [{ main: [c[F.CODE]], extra: [] }, { main: [], extra: [] }], seed: [1, 1, 1, 1], hand: 0, onUpdate() {} }); if (h.errors.length) { fails.push(c[F.NAME]); console.log(c[F.NAME], h.errors); } h.close(); }

console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
