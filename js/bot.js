// A simple practice opponent. It plays legal moves with a little common sense; it is not a strong player.
// The tests use it on both sides to push thousands of decisions through the engine.
import { LOC, POS, MSG, RES, IDLE, BATTLE, TYPE, F, freePlaces, sumOk, announceFilter } from './const.js';

export class Bot {
  constructor(player, cards, random = Math.random) { Object.assign(this, { player, cards, random, used: new Map(), turn: -1, hint: 0 }); }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  some(n, k) { const idx = [...Array(n).keys()]; const out = []; while (out.length < k && idx.length) out.push(idx.splice(Math.floor(this.random() * idx.length), 1)[0]); return out; }
  atk(c) { return this.cards.get(c.code)?.[F.ATK] ?? 0; }
  // How much do we like choosing this card? Aim removal at the opponent, keep our own good cards.
  score(c) {
    const strong = this.atk(c) / 1000 + this.random();
    if (c.location & (LOC.MZONE | LOC.SZONE)) return c.controller === this.player ? -strong : 5 + strong;
    return c.location === LOC.HAND ? -strong : strong;
  }
  best(cards, k) { return cards.map((c, i) => [this.score(c), i]).sort((a, b) => b[0] - a[0]).slice(0, k).map((x) => x[1]); }

  observe(update) {
    for (const e of update.events) {
      if (e.type === MSG.HINT && e.hint_type === 3) this.hint = e.hint;
      else if (e.type === MSG.CHAINING) this.lastBy = e.triggering_controller;
      else if (e.type === MSG.CHAIN_END) this.lastBy = -1;
    }
  }

  answer(m, state) {
    if (state.turn !== this.turn) { this.turn = state.turn; this.used.clear(); }
    const wild = m.retry; // the last answer was refused, so be less clever
    const limit = (c, key, n) => { const k = key + c.code + ':' + (c.description ?? ''); const u = this.used.get(k) ?? 0; if (u >= n) return false; this.used.set(k, u + 1); return true; };
    switch (m.type) {
      case MSG.SELECT_IDLECMD: {
        const acts = m.activates.map((c, i) => [c, i]).filter(([c]) => (this.used.get('a' + c.code + ':' + (c.description ?? '')) ?? 0) < 2);
        const order = [];
        if (m.summons.length) order.push(() => { const i = this.bestAtk(m.summons); return { type: RES.IDLECMD, action: IDLE.SUMMON, index: i }; });
        if (acts.length) order.push(() => { const [c, i] = this.pick(acts); limit(c, 'a', 99); return { type: RES.IDLECMD, action: IDLE.ACTIVATE, index: i }; });
        if (m.special_summons.length && (this.used.get('sp') ?? 0) < 8) order.push(() => { this.used.set('sp', (this.used.get('sp') ?? 0) + 1); return { type: RES.IDLECMD, action: IDLE.SPSUMMON, index: this.bestAtk(m.special_summons) }; });
        if (order.length) return this.pick(order)();
        const sets = m.spell_sets.map((c, i) => [c, i]).filter(([c]) => (this.cards.get(c.code)?.[F.TYPE] ?? 0) & (TYPE.TRAP | TYPE.QUICKPLAY));
        if (sets.length && (this.used.get('set') ?? 0) < 3) { this.used.set('set', (this.used.get('set') ?? 0) + 1); return { type: RES.IDLECMD, action: IDLE.SSET, index: sets[0][1] }; }
        if (m.to_bp && !this.used.get('bp')) { this.used.set('bp', 1); return { type: RES.IDLECMD, action: IDLE.TO_BP, index: 0 }; }
        if (m.to_ep) return { type: RES.IDLECMD, action: IDLE.TO_EP, index: 0 };
        return { type: RES.IDLECMD, action: IDLE.TO_BP, index: 0 };
      }
      case MSG.SELECT_BATTLECMD: {
        const foes = state.players[1 - this.player].mzone.filter(Boolean);
        const mine = state.players[this.player].mzone;
        const weakest = Math.min(...foes.map((f) => (f.code === 0 ? 1200 : f.position & POS.DEFENSE ? f.def ?? 0 : f.atk ?? 0)), Infinity);
        const i = m.attacks.findIndex((a) => !foes.length || a.can_direct || (mine[a.sequence]?.atk ?? 0) > weakest);
        if (i >= 0) return { type: RES.BATTLECMD, action: BATTLE.ATTACK, index: i };
        if (m.to_m2 && this.random() < 0.5) return { type: RES.BATTLECMD, action: BATTLE.TO_M2, index: 0 };
        if (m.to_ep) return { type: RES.BATTLECMD, action: BATTLE.TO_EP, index: 0 };
        if (m.to_m2) return { type: RES.BATTLECMD, action: BATTLE.TO_M2, index: 0 };
        return m.attacks.length ? { type: RES.BATTLECMD, action: BATTLE.ATTACK, index: 0 } : { type: RES.BATTLECMD, action: BATTLE.CHAIN, index: 0 };
      }
      case MSG.SELECT_EFFECTYN: return { type: RES.EFFECTYN, yes: true };
      case MSG.SELECT_YESNO: return { type: RES.YESNO, yes: this.random() < 0.85 };
      case MSG.SELECT_OPTION: return { type: RES.OPTION, index: Math.floor(this.random() * m.options.length) };
      case MSG.SELECT_CHAIN: {
        if (!m.selects.length) return { type: RES.CHAIN, index: null };
        const i = Math.floor(this.random() * m.selects.length);
        if (m.forced) return { type: RES.CHAIN, index: i };
        if (this.lastBy === this.player && m.spe_count !== 0x7f && !this.wild) return { type: RES.CHAIN, index: null }; // don't negate your own card
        return (m.spe_count > 0 ? this.random() < 0.75 : this.random() < 0.15) && limit(m.selects[i], 'c', 3) ? { type: RES.CHAIN, index: i } : { type: RES.CHAIN, index: null };
      }
      case MSG.SELECT_CARD: {
        const k = Math.max(m.min, Math.min(m.max, m.selects.length) > m.min && this.random() < 0.5 ? m.min + 1 : m.min, 1);
        return { type: RES.CARD, indicies: wild ? this.some(m.selects.length, m.min || 1) : this.best(m.selects, k) };
      }
      case MSG.SELECT_TRIBUTE: {
        const idx = m.selects.map((c, i) => [this.atk(c), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        const out = []; let total = 0;
        for (const i of idx) { if (total >= m.min) break; out.push(i); total += m.selects[i].release_param || 1; }
        return { type: RES.TRIBUTE, indicies: out };
      }
      case MSG.SELECT_UNSELECT_CARD: {
        if (m.can_finish && (this.random() < 0.8 || !m.select_cards.length)) return { type: RES.UNSELECT, index: null };
        if (!m.select_cards.length) return { type: RES.UNSELECT, index: m.can_cancel || !m.unselect_cards.length ? null : 0 };
        return { type: RES.UNSELECT, index: wild ? Math.floor(this.random() * m.select_cards.length) : this.best(m.select_cards, 1)[0] };
      }
      case MSG.SELECT_SUM: {
        const n = m.selects.length;
        for (let tries = 0; tries < 400; tries++) { const pick = this.some(n, 1 + Math.floor(this.random() * Math.min(n, 5))); if (sumOk(m, pick)) return { type: RES.SUM, indicies: pick }; }
        if (n <= 14) for (let bits = 0; bits < 1 << n; bits++) { const pick = []; for (let i = 0; i < n; i++) if (bits & (1 << i)) pick.push(i); if (sumOk(m, pick)) return { type: RES.SUM, indicies: pick }; }
        return { type: RES.SUM, indicies: [0] };
      }
      case MSG.SELECT_PLACE: case MSG.SELECT_DISFIELD: {
        const free = freePlaces(m.field_mask, m.player);
        const n = Math.max(1, m.count), out = [];
        while (out.length < n && free.length) out.push(free.splice(Math.floor(this.random() * free.length), 1)[0]);
        return { type: m.type === MSG.SELECT_PLACE ? RES.PLACE : RES.DISFIELD, places: out };
      }
      case MSG.SELECT_POSITION: {
        const opts = [1, 2, 4, 8].filter((p) => m.positions & p);
        return { type: RES.POSITION, position: opts.includes(1) && this.atk(m) >= 1000 ? 1 : opts.includes(4) ? 4 : opts[0] };
      }
      case MSG.SELECT_COUNTER: {
        let need = m.count; return { type: RES.COUNTER, counters: m.cards.map((c) => { const t = Math.min(need, c.count); need -= t; return t; }) };
      }
      case MSG.SORT_CARD: case MSG.SORT_CHAIN: return { type: RES.SORT, order: null };
      case MSG.ANNOUNCE_RACE: case MSG.ANNOUNCE_ATTRIB: {
        const bits = []; for (let i = 0; i < 32; i++) if (Math.floor(m.available / 2 ** i) % 2) bits.push(2 ** i);
        const take = this.some(bits.length, m.count).map((i) => bits[i]);
        return m.type === MSG.ANNOUNCE_RACE ? { type: RES.RACE, races: take } : { type: RES.ATTRIB, attributes: take };
      }
      case MSG.ANNOUNCE_NUMBER: return { type: RES.NUMBER, value: Math.floor(this.random() * m.options.length) };
      case MSG.ANNOUNCE_CARD: return { type: RES.ANNOUNCE_CARD, card: this.declare(m) };
      case MSG.ROCK_PAPER_SCISSORS: return { type: RES.RPS, value: 1 + Math.floor(this.random() * 3) };
      default: throw new Error('The practice opponent does not know question ' + m.type);
    }
  }

  declare(m) {
    const ok = announceFilter(m.opcodes), all = [...this.cards.values()], from = Math.floor(this.random() * all.length);
    for (let i = 0; i < all.length; i++) { const c = all[(from + i) % all.length]; if (ok(c)) return c[F.CODE]; }
    return 89631139;
  }

  bestAtk(list) { let b = 0; list.forEach((c, i) => { if (this.atk(c) + this.random() * 300 > this.atk(list[b])) b = i; }); return b; }
}
