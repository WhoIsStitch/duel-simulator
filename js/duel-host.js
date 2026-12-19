// Runs one duel on the real rules engine and tells each player only what they are allowed to see.
// Works in a browser worker and in Node (for the tests): it never touches the page or the network.
import { LOC, POS, MSG, PROMPTS, RES, F, EXTRA_TYPES, baseCode } from './const.js';

const MODE_MR5 = 0x2000n | 0x800n | 0x10000n | 0x8000n | 0x20000n; // replaced by the library's own value when it is given
// Never ask for TYPE (8): ocgcore-wasm 0.1.7 cannot read it and misreads everything after it.
const Q = { CODE: 1, POSITION: 2, LEVEL: 16, RANK: 32, ATTRIBUTE: 64, RACE: 128, ATTACK: 256, DEFENSE: 512, BASE_ATTACK: 1024, BASE_DEFENSE: 2048, EQUIP: 0x4000, OVERLAY: 0x10000, COUNTERS: 0x20000, OWNER: 0x40000, STATUS: 0x80000, PUBLIC: 0x100000, LINK: 0x800000 };
const FIELD_FLAGS = Q.CODE | Q.POSITION | Q.LEVEL | Q.RANK | Q.ATTRIBUTE | Q.RACE | Q.ATTACK | Q.DEFENSE | Q.BASE_ATTACK | Q.BASE_DEFENSE | Q.OVERLAY | Q.COUNTERS | Q.OWNER | Q.STATUS | Q.LINK;
const PILE_FLAGS = Q.CODE | Q.POSITION | Q.PUBLIC | Q.OWNER;
const STATUS_DISABLED = 1;

// BigInt does not survive JSON, and nothing the engine sends here is bigger than a normal number can hold.
const plain = (v) => typeof v === 'bigint' ? Number(v) : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;
const faceDown = (pos) => (pos & POS.FACEDOWN) !== 0 && (pos & POS.FACEUP) === 0;

export class DuelHost {
  /**
   * @param lib     the ocgcore-wasm library (sync build)
   * @param cards   Map of card code -> entry of data/cards.json
   * @param readScript (name) => file text or null
   * @param opts    { decks: [{main, extra}, {main, extra}], seed: [4 numbers], lp, hand, modeMR5, onUpdate(player, update), onLog }
   *                decks[0] belongs to the player who goes first
   */
  constructor(lib, cards, readScript, opts) {
    Object.assign(this, { lib, cards, readScript, opts });
    this.lp = [opts.lp ?? 8000, opts.lp ?? 8000];
    this.turn = 0; this.turnPlayer = 0; this.phase = 0;
    this.prompt = null; this.over = false; this.errors = [];
    const team = { startingLP: this.lp[0], startingDrawCount: opts.hand ?? 5, drawCountPerTurn: 1 };
    this.duel = lib.createDuel({
      flags: opts.modeMR5 ?? MODE_MR5,
      seed: opts.seed.map((n) => BigInt(n)),
      team1: team, team2: { ...team },
      cardReader: (code) => this.readCard(code),
      scriptReader: (name) => this.readScript(name),
      errorHandler: (type, text) => { this.errors.push(text); opts.onLog?.(text); },
    });
    if (!this.duel) throw new Error('The rules engine could not start a duel.');
    for (const name of ['constant.lua', 'utility.lua']) lib.loadScript(this.duel, name, this.readScript(name));
    opts.decks.forEach((deck, p) => {
      const main = opts.noShuffle ? [...deck.main] : shuffle(deck.main, opts.seed, p);
      main.forEach((code) => this.addCard(p, code, LOC.DECK));
      deck.extra.forEach((code) => this.addCard(p, code, LOC.EXTRA));
    });
  }

  addCard(p, code, location) {
    this.lib.duelNewCard(this.duel, { team: p, duelist: 0, code: baseCode(code, this.cards), controller: p, location, sequence: 0, position: POS.FACEDOWN_DEFENSE });
  }

  readCard(code) {
    const c = this.cards.get(code);
    if (!c) return null;
    const type = c[F.TYPE], link = (type & 0x4000000) !== 0;
    return {
      code, alias: c[F.ALIAS], setcodes: c[F.SETS], type, level: c[F.LEVEL] & 0xff, attribute: c[F.ATTR], race: BigInt(c[F.RACE]),
      attack: c[F.ATK], defense: link ? 0 : c[F.DEF], lscale: (c[F.LEVEL] >> 24) & 0xff, rscale: (c[F.LEVEL] >> 16) & 0xff, link_marker: link ? c[F.DEF] : 0,
    };
  }

  start() { this.lib.startDuel(this.duel); this.run(); }

  /** Answer the question the engine is waiting on. Returns false when it isn't this player's question. */
  respond(player, r) {
    if (this.over || !this.prompt || this.prompt.player !== player) return false;
    const last = this.prompt;
    this.prompt = null;
    // a reply that makes no sense must not be able to break the duel: ask again instead
    try { this.lib.duelSetResponse(this.duel, this.toEngine(r)); } catch { this.prompt = last; this.opts.onUpdate(player, { events: [], state: this.snapshot(player), prompt: { ...this.viewPrompt(last, player), retry: true }, waitingFor: player, over: false }); return false; }
    this.run(last);
    return true;
  }

  surrender(player) { if (!this.over) this.finish(1 - player, 'surrender'); }

  toEngine(r) {
    // ocgcore-wasm 0.1.7 writes the list length in front of a sort order, which the engine does not expect.
    // SELECT_PLACE writes three plain bytes per entry, so the order is sent through that instead.
    if (r.type === RES.SORT && r.order) {
      const places = [];
      for (let i = 0; i < r.order.length; i += 3) places.push({ player: r.order[i], location: r.order[i + 1] ?? 0, sequence: r.order[i + 2] ?? 0 });
      return { type: RES.PLACE, places };
    }
    if (r.type === RES.RACE) return { ...r, races: r.races.map((x) => BigInt(x)) };
    return r;
  }

  run(lastPrompt) {
    const { lib, duel } = this;
    const out = [[], []];
    let prompt = null;
    for (let guard = 0; guard < 100000; guard++) {
      const status = lib.duelProcess(duel);
      for (const raw of lib.duelGetMessage(duel)) {
        const m = raw.type === MSG.ANNOUNCE_CARD ? { ...raw, opcodes: raw.opcodes.map(String) } : plain(raw);
        if (m.type === MSG.RETRY) { prompt = lastPrompt ? { ...lastPrompt, retry: true } : null; continue; }
        this.track(m);
        if (PROMPTS.has(m.type)) { prompt = m; continue; }
        for (const p of [0, 1]) { const e = this.view(m, p); if (e) out[p].push(e); }
      }
      if (this.over) break;
      // "Want to respond?" with nothing to respond with: answer no straight away instead of asking over the network.
      if (status === 1 && prompt?.type === MSG.SELECT_CHAIN && !prompt.selects.length && !prompt.retry) { prompt = null; lib.duelSetResponse(duel, { type: RES.CHAIN, index: null }); continue; }
      if (status !== 2) break; // 2 = keep going, 1 = waiting for an answer, 0 = duel ended
    }
    this.prompt = prompt;
    for (const p of [0, 1]) {
      this.opts.onUpdate(p, {
        events: out[p], state: this.snapshot(p),
        prompt: prompt && prompt.player === p ? this.viewPrompt(prompt, p) : null,
        waitingFor: prompt ? prompt.player : null, over: this.over,
      });
    }
    if (this.over) this.close();
  }

  track(m) {
    if (m.type === MSG.NEW_TURN) { this.turn++; this.turnPlayer = m.player & 1; }
    else if (m.type === MSG.NEW_PHASE) this.phase = m.phase;
    else if (m.type === MSG.DAMAGE || m.type === MSG.PAY_LPCOST) this.lp[m.player] = Math.max(0, this.lp[m.player] - m.amount);
    else if (m.type === MSG.RECOVER) this.lp[m.player] += m.amount;
    else if (m.type === MSG.LPUPDATE) this.lp[m.player] = m.lp;
    else if (m.type === MSG.WIN) this.over = { winner: m.player, reason: m.reason };
  }

  finish(winner, reason) {
    this.over = { winner, reason };
    this.prompt = null;
    for (const p of [0, 1]) this.opts.onUpdate(p, { events: [{ type: MSG.WIN, player: winner, reason }], state: this.snapshot(p), prompt: null, waitingFor: null, over: this.over });
    this.close();
  }

  close() { if (this.duel) { this.lib.destroyDuel(this.duel); this.duel = null; } }

  // ---- what player p may see of an event
  view(m, p) {
    const hide = (o) => ({ ...o, code: 0 });
    switch (m.type) {
      case MSG.HINT:
        // 10 = show a card to everyone; 4, 6, 7, 8, 9, 11 = tell the other player what was picked; the rest are for the player
        if (m.hint_type === 10) return m;
        return [4, 6, 7, 8, 9, 11].includes(m.hint_type) ? (m.player !== p ? m : null) : (m.player === p ? m : null);
      case MSG.MOVE: {
        if (m.to.controller === p && m.to.location) return m;
        const t = m.to;
        const open = !t.location || (t.location & LOC.OVERLAY) || t.location === LOC.GRAVE || (!(t.location & (LOC.DECK | LOC.HAND)) && !faceDown(t.position));
        return open ? m : { ...m, card: 0 };
      }
      case MSG.DRAW: return m.player === p ? m : { ...m, drawn: m.drawn.map((d) => (faceDown(d.position) || !(d.position & POS.FACEUP) ? hide(d) : d)) };
      case MSG.SET: return m.controller === p ? m : hide(m);
      case MSG.POS_CHANGE: return m.controller === p || !faceDown(m.position) ? m : hide(m);
      case MSG.SHUFFLE_HAND: case MSG.SHUFFLE_EXTRA: return m.player === p ? m : { ...m, cards: m.cards.map(() => 0) };
      case MSG.CONFIRM_CARDS: return m.player === p || m.cards.every((c) => c.location !== LOC.DECK) ? m : null;
      case MSG.DECK_TOP: return faceDown(m.position) ? { ...m, code: 0 } : m;
      case MSG.SWAP: return { type: MSG.SWAP };
      case MSG.UPDATE_DATA: case MSG.UPDATE_CARD: case MSG.WAITING: case MSG.START: return null;
      default: return m;
    }
  }

  viewPrompt(m, p) {
    const mask = (c) => (c && c.controller !== p && c.position && faceDown(c.position) && (c.location & (LOC.MZONE | LOC.SZONE | LOC.REMOVED)) ? { ...c, code: 0 } : c);
    const out = { ...m };
    for (const k of ['selects', 'select_cards', 'unselect_cards', 'cards', 'selects_must']) if (Array.isArray(out[k])) out[k] = out[k].map(mask);
    return out;
  }

  // ---- the whole table as player p sees it
  snapshot(p) {
    if (!this.duel) return null;
    const { lib, duel } = this;
    const q = (controller, location, flags) => plain(lib.duelQueryLocation(duel, { flags, controller, location }) ?? []);
    const players = [0, 1].map((c) => {
      const own = c === p;
      const field = (loc, n) => {
        const list = q(c, loc, FIELD_FLAGS);
        return Array.from({ length: n }, (_, i) => {
          const x = list[i];
          if (!x || x.code === undefined) return null;
          if (faceDown(x.position) && !own) return { code: 0, position: x.position, overlay: [] };
          return {
            code: x.code, position: x.position, level: x.level, rank: x.rank, attribute: x.attribute, race: x.race, atk: x.attack | 0, def: x.defense | 0,
            batk: x.baseAttack, bdef: x.baseDefense, owner: x.owner, overlay: x.overlayCards ?? [], counters: x.counters ?? {}, link: x.link, disabled: !!((x.status ?? 0) & STATUS_DISABLED),
          };
        });
      };
      const hand = q(c, LOC.HAND, PILE_FLAGS).map((x) => (own || x?.isPublic ? { code: x.code } : { code: 0 }));
      const pile = (loc) => q(c, loc, PILE_FLAGS).filter(Boolean).map((x) => ({ code: faceDown(x.position) && !own ? 0 : x.code, position: x.position, owner: x.owner }));
      const extra = q(c, LOC.EXTRA, PILE_FLAGS).filter(Boolean).map((x) => ({ code: own || !faceDown(x.position) ? x.code : 0, position: x.position }));
      return { lp: this.lp[c], deck: lib.duelQueryCount(duel, c, LOC.DECK), hand, mzone: field(LOC.MZONE, 7), szone: field(LOC.SZONE, 8), grave: pile(LOC.GRAVE), removed: pile(LOC.REMOVED), extra };
    });
    return { players, turn: this.turn, turnPlayer: this.turnPlayer, phase: this.phase };
  }
}

/** Deck rules: 40-60 cards, up to 15 in the Extra Deck, 3 copies of a name. Returns a list of problems (empty = legal). */
export function checkDeck(deck, cards) {
  const problems = [], count = new Map();
  if (deck.main.length < 40 || deck.main.length > 60) problems.push(`The Main Deck has ${deck.main.length} cards. It needs 40 to 60.`);
  if (deck.extra.length > 15) problems.push(`The Extra Deck has ${deck.extra.length} cards. The limit is 15.`);
  for (const [list, wantExtra] of [[deck.main, false], [deck.extra, true]]) for (const code of list) {
    const c = cards.get(code);
    if (!c) { problems.push(`Card ${code} isn't in the simulator.`); continue; }
    if (((c[F.TYPE] & EXTRA_TYPES) !== 0) !== wantExtra) problems.push(`${c[F.NAME]} is in the wrong part of the deck.`);
    const key = baseCode(code, cards);
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  for (const [code, n] of count) if (n > 3) problems.push(`${cards.get(code)?.[F.NAME] ?? code}: ${n} copies. The limit is 3.`);
  return problems;
}

// A small repeatable shuffle, so the same seed always gives the same duel.
export function shuffle(list, seed, salt) {
  let s = (Number(BigInt(seed[0]) & 0xffffffffn) ^ Math.imul(salt + 1, 0x9e3779b9) ^ Number(BigInt(seed[1]) & 0xffffffffn)) >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
