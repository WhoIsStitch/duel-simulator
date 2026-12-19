// Turns each question from the rules engine into something you can click, and your click into an answer.
import { LOC, POS, MSG, RES, IDLE, BATTLE, F, TYPE, freePlaces, sumOk, announceFilter } from './const.js';
import { DB, face, cardName, describe, sys, raceName, attrName, search, esc, PLACE_NAMES, STR, focusText, focusByEvent } from './cards.js';
import { keyOf } from './board.js';
import { sound } from './sound.js';

const ON_TABLE = LOC.HAND | LOC.MZONE | LOC.SZONE;
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Prompter {
  /** ui: { bar, dialog, menu, look(code, live), zoom(code), phase buttons } */
  constructor(board, ui, send) { Object.assign(this, { board, ui, send, hint: 0, mode: 'auto', actions: new Map(), click: null, zoneClick: null }); }

  note(events) { if (events.length) this.recent = events;
   for (const e of events) if (e.type === MSG.HINT && e.hint_type === 3) this.hint = e.hint; else if (e.type === MSG.HINT && (e.hint_type === 1 || e.hint_type === 2)) this.eventHint = e.hint; }
  title(fallback) { const t = this.hint ? (this.hint > 1048575 || STR.system[this.hint] ? describe(this.hint) : `Choose ${cardName(this.hint)}`) : ''; this.hint = 0; return t || fallback; }

  clear() {
    this.board.clearHighlights(); this.actions.clear(); this.click = this.zoneClick = null; this.pileActions = null;
    this.ui.bar.replaceChildren(); this.ui.bar.className = 'bar'; this.ui.dialog.replaceChildren(); this.ui.dialog.classList.remove('open'); this.closeMenu();
    for (const b of Object.values(this.ui.phases)) { b.disabled = true; b.classList.remove('suggest'); }
  }
  answer(r) { this.clear(); sound('click'); this.current = null; this.send(r); }

  // ---- building blocks
  bar(text, buttons = [], cls = '') {
    const { bar } = this.ui; bar.replaceChildren(h('span', 'q', text)); bar.className = 'bar on ' + cls;
    for (const [label, fn, kind] of buttons) { const b = h('button', kind ?? '', label); b.onclick = fn; bar.append(b); }
    return bar;
  }
  dialog(title, fill, { sub, wide, peek = true } = {}) {
    const d = this.ui.dialog, box = h('div', 'box' + (wide ? ' wide' : '')); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
    box.append(h('h3', '', title)); if (sub) box.append(h('p', 'sub', sub));
    const body = h('div', 'body'); box.append(body); fill(body, box);
    if (peek) { const p = h('button', 'peek', 'Hide to see the table'); p.onclick = () => { const off = d.classList.toggle('peeking'); p.textContent = off ? 'Back to the choice' : 'Hide to see the table'; }; box.append(p); }
    d.classList.remove('peeking'); d.replaceChildren(box); d.classList.add('open'); (box.querySelector('input') ?? box.querySelector('button'))?.focus({ preventScroll: true });
    return box;
  }
  buttons(title, list, opt) { return this.dialog(title, (b) => { b.classList.add('list'); for (const [label, fn, kind] of list) { const x = h('button', kind ?? '', label); x.onclick = fn; b.append(x); } }, opt); }
  tile(c, extra = '') {
    const t = h('button', 'tile ' + extra); t.append(c.code ? face(c.code) : h('div', 'face mini cardback'));
    const own = c.controller === undefined ? '' : c.controller === this.board.me ? 'Your ' : 'Their ';
    if (c.location) t.append(h('span', 'where', own + (PLACE_NAMES[c.location] ?? '')));
    t.onmouseenter = t.onfocus = () => this.ui.look(c.code); t.oncontextmenu = (e) => { e.preventDefault(); if (c.code) this.ui.zoom(c.code); };
    return t;
  }
  closeDialog() { this.ui.dialog.replaceChildren(); this.ui.dialog.classList.remove('open'); }
  closeMenu() { this.ui.menu.replaceChildren(); this.ui.menu.classList.remove('open'); }
  openMenu(o, el, list) {
    const m = this.ui.menu; m.replaceChildren(h('b', '', cardName(o.code)));
    list.forEach(([label, fn, ask], i) => { const b = h('button', '', label); if (i < 9) b.dataset.key = i + 1; if (ask) b.onmouseenter = b.onfocus = () => this.ui.look(o.code, o.live, ask); b.onclick = (e) => { e.stopPropagation(); fn(); }; m.append(b); });
    const z = h('button', 'ghost', 'Read it large'); z.onclick = (e) => { e.stopPropagation(); this.closeMenu(); this.ui.zoom(o.code, o.live); }; if (o.code) m.append(z);
    const r = el.getBoundingClientRect(); m.classList.add('open');
    const w = m.offsetWidth, hh = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; m.style.top = (r.top - hh - 8 > 8 ? r.top - hh - 8 : Math.min(innerHeight - hh - 8, r.bottom + 8)) + 'px';
    m.querySelector('button')?.focus({ preventScroll: true });
  }

  // ---- clicks coming from the table
  onCard(o, e) {
    this.ui.look(o.code, o.live);
    if (this.click) return this.click(o);
    const acts = this.actions.get(keyOf(o.c, o.loc, o.seq));
    if (acts) this.openMenu(o, o.el, acts); else this.closeMenu();
    return undefined;
  }
  /** Double-click: do the card's only action straight away. */
  onDbl(o) { if (this.click) return; const acts = this.actions.get(keyOf(o.c, o.loc, o.seq)); if (acts?.length === 1) { this.closeMenu(); acts[0][1](); } }
  /** Keyboard: press the main button of the open question, or a numbered menu item. */
  key(k) {
    const m = this.ui.menu; if (m.classList.contains('open') && /^[1-9]$/.test(k)) { m.querySelectorAll('button')[Number(k) - 1]?.click(); return true; }
    if (k === 'Enter' || k === ' ') { const b = this.ui.dialog.querySelector('.box button.main:not(:disabled)') ?? this.ui.bar.querySelector('button.main:not(:disabled)'); if (b) { b.click(); return true; } }
    return false;
  }
  canDrag(o) { return !this.click && this.actions.has(keyOf(o.c, o.loc, o.seq)); }
  /** A card was dropped. Returns true if that used it, false to send it back to where it was. */
  onDrop(o, spot, onTable) {
    const acts = this.canDrag(o) && this.actions.get(keyOf(o.c, o.loc, o.seq)); if (!acts) return false;
    if (o.loc !== LOC.HAND) {
      const attack = acts.find(([l]) => l === 'Attack');
      if (attack) { if (!spot || spot.c === this.board.me) return false; this.aim = spot; attack[1](); return false; }
      if (spot && spot.c === o.c && spot.loc === o.loc && spot.seq === o.seq) return false;
      setTimeout(() => this.openMenu(o, o.el, acts), 220); return false;
    }
    if (!onTable) return false;
    this.wish = spot && { ...spot, code: o.code };
    if (acts.length === 1) { acts[0][1](); return true; }
    setTimeout(() => this.openMenu(o, o.el, acts), 220); return false; // wait until the card is back in the hand
  }
  onPile(c, loc) {
    this.closeMenu(); const p = this.board.state?.players[c]; if (!p || loc === LOC.DECK && !this.pileHas(c, loc)) return;
    const list = loc === LOC.DECK ? [] : { [LOC.GRAVE]: p.grave, [LOC.REMOVED]: p.removed, [LOC.EXTRA]: p.extra }[loc];
    this.showPile(c, loc, list.map((x, i) => ({ ...x, sequence: i, controller: c })));
  }
  pileHas(c, loc) { return [...this.actions.keys()].some((k) => k.startsWith(`${c}:${loc}:`)); }
  showPile(c, loc, list) {
    const mine = c === this.board.me, d = h('div', 'viewer'), box = h('div', 'box wide');
    box.append(h('h3', '', `${mine ? 'Your' : 'Their'} ${PLACE_NAMES[loc]} (${list.length})`)); const body = h('div', 'grid');
    for (const x of [...list].reverse()) { const acts = this.actions.get(keyOf(c, loc, x.sequence)), t = this.tile({ code: x.code }, acts ? 'can' : ''); t.onclick = () => { this.ui.look(x.code); if (acts) this.openMenu(x, t, acts.map(([l, f]) => [l, () => { d.remove(); f(); }])); else if (x.code) this.ui.zoom(x.code); }; body.append(t); }
    if (!list.length) body.append(h('p', 'sub', 'No cards here.'));
    const close = h('button', 'ghost', 'Close'); close.onclick = () => { this.closeMenu(); d.remove(); }; d.onclick = (e) => { if (e.target === d) close.click(); };
    box.append(body, close); d.append(box); this.ui.dialog.parentElement.append(d); close.focus({ preventScroll: true });
  }
  onZone(c, loc, seq) { this.closeMenu(); this.zoneClick?.(c, loc, seq); }

  /** Pick some cards. Uses the table itself when every choice is on it, otherwise a grid. */
  choose({ title, cards, min, max, cancel, ok, done, label = 'Confirm', sub }) {
    const picked = new Set(), valid = () => (ok ? ok([...picked]) : picked.size >= min && picked.size <= max);
    const single = max === 1 && !ok, finish = () => done([...picked]);
    const table = cards.every((c) => c.location & ON_TABLE && c.overlay_sequence === undefined && this.board.el(c.controller, c.location, c.sequence)) && new Set(cards.map((c) => keyOf(c.controller, c.location, c.sequence))).size === cards.length;
    const els = []; let go;
    const flip = (i) => {
      if (single) { picked.clear(); picked.add(i); finish(); return; }
      if (picked.has(i)) picked.delete(i); else if (picked.size < max || ok) picked.add(i); else return;
      els.forEach((e, j) => e.classList.toggle('picked', picked.has(j))); sound('click');
      go.disabled = !valid(); go.textContent = `${label}${max > 1 ? ` (${picked.size})` : ''}`;
    };
    const range = single ? '' : min === max ? `Choose ${min}.` : ok ? '' : `Choose ${min} to ${max}.`;
    if (table) {
      const btns = []; if (!single) btns.push([label, finish, 'main']); if (cancel) btns.push(['Cancel', cancel, 'ghost']);
      const bar = this.bar([title, range, sub].filter(Boolean).map((x) => x.replace(/[.\s]+$/, '')).join('. '), btns, 'ask'); go = bar.querySelector('button.main'); if (go) go.disabled = !valid();
      cards.forEach((c, i) => { const el = this.board.el(c.controller, c.location, c.sequence); el.classList.add('can'); els.push(el); });
      this.click = (o) => { const i = cards.findIndex((c) => c.controller === o.c && c.location === o.loc && c.sequence === o.seq); if (i >= 0) flip(i); };
    } else {
      this.dialog(title, (b, box) => {
        const g = h('div', 'grid'); cards.forEach((c, i) => { const t = this.tile(c); t.onclick = () => { this.ui.look(c.code); flip(i); }; els.push(t); g.append(t); }); b.append(g);
        const row = h('div', 'row'); go = h('button', 'main', label); go.onclick = finish; go.disabled = !valid(); if (!single) row.append(go);
        if (cancel) { const x = h('button', 'ghost', 'Cancel'); x.onclick = cancel; row.append(x); } box.append(row);
      }, { wide: true, sub: [range, sub].filter(Boolean).join('  ') });
    }
  }

  // ---- the questions
  ask(m, state) {
    this.clear(); this.current = m; if (m.type !== MSG.SELECT_UNSELECT_CARD) this.keepTitle = ''; const { me } = this.board, warn = m.retry ? 'That choice was not allowed. ' : '';
    if (warn) this.ui.toast(warn);
    const act = (c, label, r, ask) => { const k = keyOf(c.controller, c.location, c.sequence); if (!this.actions.has(k)) this.actions.set(k, []); this.actions.get(k).push([label, () => this.answer(r), ask]); this.board.el(c.controller, c.location, c.sequence)?.classList.add('can'); };
    this.lastState = state;
    if (this.auto) {
      if (m.type === MSG.SELECT_IDLECMD || m.type === MSG.SELECT_BATTLECMD) return this.autoAttack(m, state);
      if (m.type === MSG.SELECT_CHAIN && !m.forced) return this.answer({ type: RES.CHAIN, index: null });
      if (m.type === MSG.SELECT_YESNO && this.aim) { const direct = !!this.aim.direct; if (direct) this.aim = null; return this.answer({ type: RES.YESNO, yes: direct }); }
    }
    const aim = this.aim; this.aim = null;
    if (aim && m.type === MSG.SELECT_CARD && m.min === 1 && m.max === 1) { this.attacking = null; const i = m.selects.findIndex((c) => c.controller === aim.c && c.location === aim.loc && c.sequence === aim.seq); if (i >= 0) { this.hint = 0; return this.answer({ type: RES.CARD, indicies: [i] }); } }
    if (m.type === MSG.SELECT_IDLECMD || m.type === MSG.SELECT_BATTLECMD) this.wish = null;
    switch (m.type) {
      case MSG.SELECT_IDLECMD: {
        const R = (action) => (c, i) => ({ type: RES.IDLECMD, action, index: i });
        m.summons.forEach((c, i) => act(c, 'Normal Summon', R(IDLE.SUMMON)(c, i)));
        m.special_summons.forEach((c, i) => act(c, c.location === LOC.EXTRA ? 'Summon from the Extra Deck' : 'Special Summon', R(IDLE.SPSUMMON)(c, i)));
        m.activates.forEach((c, i) => act(c, describe(c.description) || 'Activate', R(IDLE.ACTIVATE)(c, i), c.description));
        m.monster_sets.forEach((c, i) => act(c, 'Set', R(IDLE.MSET)(c, i)));
        m.spell_sets.forEach((c, i) => act(c, 'Set', R(IDLE.SSET)(c, i)));
        m.pos_changes.forEach((c, i) => { const x = state.players[c.controller].mzone[c.sequence]; act(c, x && x.position & POS.FACEDOWN ? 'Flip Summon' : x && x.position & POS.DEFENSE ? 'Change to Attack' : 'Change to Defense', R(IDLE.POS)(c, i)); });
        this.phase('battle', m.to_bp, { type: RES.IDLECMD, action: IDLE.TO_BP, index: 0 }); this.phase('end', m.to_ep, { type: RES.IDLECMD, action: IDLE.TO_EP, index: 0 }, m.to_bp && state ? this.attackersNow(state, m).map((a) => state.players[this.board.me].mzone[a.seq].code) : null);
        if (!this.actions.size) { const next = m.to_bp ? 'battle' : 'end'; this.ui.phases[next].classList.add('suggest'); this.bar(m.to_bp ? 'Nothing else to do here. Go to the Battle Phase, or end your turn.' : 'Nothing left to do. End your turn.'); }
        else this.bar('Your move. Click a glowing card, or drag it.'); if (m.to_bp) this.offerLethal(m, state); break;
      }
      case MSG.SELECT_BATTLECMD: {
        m.attacks.forEach((c, i) => { act(c, 'Attack', { type: RES.BATTLECMD, action: BATTLE.ATTACK, index: i }); const k = keyOf(c.controller, c.location, c.sequence), list = this.actions.get(k), a = list.at(-1), go = a[1]; a[1] = () => { this.attacking = { seq: c.sequence }; go(); }; });
        m.chains.forEach((c, i) => act(c, describe(c.description) || 'Activate', { type: RES.BATTLECMD, action: BATTLE.CHAIN, index: i }, c.description));
        { const left = m.attacks.map((c) => c.code); this.phase('main2', m.to_m2, { type: RES.BATTLECMD, action: BATTLE.TO_M2, index: 0 }, left); this.phase('end', m.to_ep, { type: RES.BATTLECMD, action: BATTLE.TO_EP, index: 0 }, left); }
        if (!m.attacks.length) { const next = m.to_m2 ? 'main2' : 'end'; this.ui.phases[next].classList.add('suggest'); this.bar(m.chains.length ? 'No more attacks.' : `No more attacks. ${m.to_m2 ? 'Go to Main Phase 2, or end your turn.' : 'End your turn.'}`); }
        else this.bar('Choose a monster to attack with.'); if (m.attacks.length) this.offerLethal(m, state); break;
      }
      case MSG.SELECT_CHAIN: {
        const quiet = !m.forced && (this.mode === 'off' || this.mode === 'auto' && !m.spe_count);
        if (!m.selects.length || quiet) return this.answer({ type: RES.CHAIN, index: m.forced && m.selects.length ? 0 : null });
        const byCard = new Map(); m.selects.forEach((c, i) => { const k = keyOf(c.controller, c.location, c.sequence); (byCard.get(k) ?? byCard.set(k, []).get(k)).push([c, i]); });
        for (const list of byCard.values()) for (const [c, i] of list) act(c, describe(c.description) || (m.spe_count === 0x7f ? 'Use its effect' : 'Activate'), { type: RES.CHAIN, index: i }, c.description);
        if (byCard.size === 1) { const [c] = [...byCard.values()][0][0]; this.ui.look(c.code, null, c.description); }
        const last = this.lastChain ? ` (${cardName(this.lastChain)} was just used)` : '';
        this.bar(m.forced ? 'Choose which effect happens first.' : `Do you want to respond?${last}`, m.forced ? [] : [['No, carry on', () => this.answer({ type: RES.CHAIN, index: null }), 'main']], 'ask');
        const far = m.selects.filter((c) => !(c.location & ON_TABLE)); if (far.length) { const b = h('button', '', `From ${[...new Set(far.map((c) => PLACE_NAMES[c.location]))].join(' / ')}`); b.onclick = () => { const c = far[0]; this.onPile(c.controller, c.location); }; this.ui.bar.append(b); }
        sound('target'); break;
      }
      case MSG.SELECT_EFFECTYN: {
        const text = m.description === 0 ? sys(200, cardName(m.code), PLACE_NAMES[m.location] ?? '') : m.description === 221 ? `Use the effect of "${cardName(m.code)}"?` : describe(m.description, cardName(m.code), PLACE_NAMES[m.location] ?? '');
        const ask = m.description === 0 || m.description === 221 ? { line: focusByEvent(m.code, this.triggerTests(m.code)) } : m.description;
        this.ui.look(m.code, null, ask); const el = this.board.el(m.controller, m.location, m.sequence); el?.classList.add('can');
        this.yesno(text || `Use the effect of "${cardName(m.code)}"?`, RES.EFFECTYN, m.code, focusText(m.code, ask)); break;
      }
      case MSG.SELECT_YESNO: { const from = Math.floor(m.description / 1048576), code = DB.has(from) ? from : 0; if (code) this.ui.look(code, null, m.description); this.yesno(describe(m.description, this.lastChain ? cardName(this.lastChain) : '') || 'Do you want to do this?', RES.YESNO, code, code ? focusText(code, m.description) : ''); break; }
      case MSG.SELECT_OPTION: this.buttons(this.title('Choose one'), m.options.map((d, i) => [describe(d) || `Option ${i + 1}`, () => this.answer({ type: RES.OPTION, index: i })])); break;
      case MSG.SELECT_CARD: { const atk = this.attacking; this.attacking = null; if (atk) this.attackPreview(atk, m, state); } this.choose({ title: this.title('Choose a card'), cards: m.selects, min: m.min, max: m.max, cancel: m.can_cancel ? () => this.answer({ type: RES.CARD, indicies: null }) : null, done: (x) => this.answer({ type: RES.CARD, indicies: x }) }); break;
      case MSG.SELECT_TRIBUTE: this.choose({ title: this.title('Choose monsters to Tribute'), cards: m.selects, min: m.min, max: m.max, ok: (x) => x.length > 0 && x.length <= m.max && x.reduce((a, i) => a + (m.selects[i].release_param || 1), 0) >= m.min, sub: `You need ${m.min}.`, label: 'Tribute', cancel: m.can_cancel ? () => this.answer({ type: RES.TRIBUTE, indicies: null }) : null, done: (x) => this.answer({ type: RES.TRIBUTE, indicies: x }) }); break;
      case MSG.SELECT_SUM: { const fixed = m.selects_must.map((c) => cardName(c.code)).join(', '); this.choose({ title: this.title('Choose the materials'), cards: m.selects, min: 1, max: m.selects.length, ok: (x) => sumOk(m, x), sub: `The total must be ${m.amount}${m.select_max ? ' or more' : ''}.${fixed ? ` Already counted: ${fixed}.` : ''}`, done: (x) => this.answer({ type: RES.SUM, indicies: x }) }); break; }
      case MSG.SELECT_UNSELECT_CARD: {
        const cards = [...m.select_cards, ...m.unselect_cards], n = m.select_cards.length, end = () => this.answer({ type: RES.UNSELECT, index: null });
        const title = this.title(this.keepTitle || 'Choose a card');
        this.choose({ title, cards, min: 1, max: 1, cancel: null, done: ([i]) => { this.keepTitle = title; this.answer({ type: RES.UNSELECT, index: i }); } });
        const chosen = cards.slice(n); for (const c of chosen) this.board.el(c.controller, c.location, c.sequence)?.classList.add('picked'); this.ui.dialog.querySelectorAll('.tile').forEach((t, i) => i >= n && t.classList.add('picked'));
        if (m.can_finish || m.can_cancel) { const b = h('button', m.can_finish ? 'main' : 'ghost', m.can_finish ? 'Done' : 'Cancel'); b.onclick = end; (this.ui.dialog.querySelector('.row') ?? this.ui.bar).append(b); } break;
      }
      case MSG.SELECT_PLACE: case MSG.SELECT_DISFIELD: {
        const free = freePlaces(m.field_mask, m.player), need = Math.max(1, m.count), got = [], type = m.type === MSG.SELECT_PLACE ? RES.PLACE : RES.DISFIELD;
        const wish = this.wish?.code === this.hint ? this.wish : null; // the zone a card was dragged to
        if (wish && need === 1) { const z = free.find((f) => f.location === wish.loc && (f.player === wish.c && f.sequence === wish.seq || wish.loc === LOC.MZONE && wish.seq > 4 && f.player === 1 - wish.c && f.sequence === 11 - wish.seq)); this.wish = null; if (z) { this.hint = 0; return this.answer({ type, places: [z] }); } }
        // No real choice, or the player prefers not to be asked: put it in the middle-most free zone on their own side.
        if (need === 1 && (free.length === 1 || this.autoPlace && free.every((z) => z.player === me && (z.location === LOC.SZONE || z.sequence < 5)))) return this.answer({ type, places: [[...free].sort((a, b) => Math.abs(a.sequence - 2) - Math.abs(b.sequence - 2))[0]] });
        for (const z of free) this.board.zones.get(keyOf(z.player, z.location, z.sequence))?.classList.add('can');
        const t = this.hint && DB.has(this.hint) ? `Choose a zone for ${cardName(this.hint)}` : 'Choose a zone'; this.hint = 0;
        this.bar(m.type === MSG.SELECT_DISFIELD ? `Choose ${need} zone${need > 1 ? 's' : ''}` : t, [], 'ask');
        const take = (c, loc, seq) => { const z = free.find((f) => f.location === loc && (f.player === c && f.sequence === seq || loc === LOC.MZONE && seq > 4 && f.player === 1 - c && f.sequence === 11 - seq)); if (!z || got.includes(z)) return; got.push(z); this.board.zones.get(keyOf(c, loc, seq)).classList.add('picked'); if (got.length === need) this.answer({ type, places: got }); };
        this.zoneClick = take; this.click = (o) => take(o.c, o.loc, o.seq); break;
      }
      case MSG.SELECT_POSITION: this.dialog(`Battle position for ${cardName(m.code)}`, (b) => { b.classList.add('poses'); for (const [bit, label, cls] of [[1, 'Attack', ''], [4, 'Defense', 'side'], [8, 'Set face-down', 'side down'], [2, 'Face-down Attack', 'down']]) if (m.positions & bit) { const x = h('button', 'pose ' + cls); const w = h('div', 'turn'); w.append(cls.includes('down') ? h('div', 'face mini cardback') : face(m.code)); x.append(w, h('span', '', label)); x.onclick = () => this.answer({ type: RES.POSITION, position: bit }); b.append(x); } }); break;
      case MSG.SELECT_COUNTER: this.counters(m); break;
      case MSG.SORT_CARD: case MSG.SORT_CHAIN: this.sort(m); break;
      case MSG.ANNOUNCE_RACE: case MSG.ANNOUNCE_ATTRIB: this.bits(m); break;
      case MSG.ANNOUNCE_NUMBER: this.buttons(this.title('Choose a number'), m.options.map((n, i) => [n > 1048575 ? describe(n) : String(n), () => this.answer({ type: RES.NUMBER, value: i })])); break;
      case MSG.ANNOUNCE_CARD: this.declare(m); break;
      case MSG.ROCK_PAPER_SCISSORS: this.buttons('Rock, paper, scissors', [['✌️ Scissors', () => this.answer({ type: RES.RPS, value: 1 })], ['✊ Rock', () => this.answer({ type: RES.RPS, value: 2 })], ['✋ Paper', () => this.answer({ type: RES.RPS, value: 3 })]]); break;
      default: this.ui.toast(`The simulator doesn't know question ${m.type}.`);
    }
    return undefined;
  }

  /** The attacks that win this turn: [{ seq, target }] (target = their Monster Zone, or null to attack directly), or null. */
  lethalPlan(state, attackers) {
    const me = this.board.me, foe = state.players[1 - me], lp = foe.lp;
    const A = attackers.filter((a) => a.atk > 0).sort((a, b) => a.atk - b.atk);
    const F = foe.mzone.map((x, seq) => x && { seq, down: !x.code || !!(x.position & POS.FACEDOWN), def: !!(x.position & POS.DEFENSE), atk: x.atk ?? 0, dv: x.def ?? 0 }).filter(Boolean);
    const plans = [];
    // 1: clear every monster in the way, then everyone else attacks directly
    { const free = [...A], plan = []; let dmg = 0, ok = true;
      for (const f of [...F].sort((a, b) => (b.def ? b.dv : b.atk) - (a.def ? a.dv : a.atk))) {
        if (f.down) { ok = false; break; } // a face-down monster could be anything
        const need = f.def ? f.dv + 1 : f.atk, i = free.findIndex((a) => !a.direct && a.atk >= need && (f.def || a.atk > f.atk || a.atk === f.atk)) ;
        const j = i >= 0 ? i : free.findIndex((a) => a.atk >= need && (f.def ? a.atk > f.dv : true));
        if (j < 0) { ok = false; break; }
        const a = free.splice(j, 1)[0]; if (!f.def) dmg += a.atk - f.atk; plan.push({ seq: a.seq, target: f.seq });
      }
      if (ok) { for (const a of free) { dmg += a.atk; plan.push({ seq: a.seq, target: null }); } plans.push([dmg, plan]); } }
    // 2: monsters that can attack directly do; the rest hit weaker Attack Position monsters
    { const plan = [], used = new Set(); let dmg = 0;
      for (const a of A) if (a.direct || !F.length) { dmg += a.atk; plan.push({ seq: a.seq, target: null }); }
      for (const a of [...A].reverse()) if (!a.direct && F.length) { const f = F.filter((x) => !x.down && !x.def && x.atk < a.atk && !used.has(x.seq)).sort((x, y) => y.atk - x.atk)[0]; if (f) { used.add(f.seq); dmg += a.atk - f.atk; plan.unshift({ seq: a.seq, target: f.seq }); } }
      plans.push([dmg, plan]); }
    const best = plans.filter(([d]) => d >= lp).sort((x, y) => y[1].length - x[1].length)[0];
    return best ? { damage: best[0], plan: best[1] } : null;
  }
  attackersNow(state, m) {
    const me = this.board.me, mine = state.players[me].mzone;
    if (m.type === MSG.SELECT_BATTLECMD) return m.attacks.map((a) => ({ seq: a.sequence, atk: mine[a.sequence]?.atk ?? 0, direct: !!a.can_direct }));
    return mine.map((x, seq) => x && x.code && x.position & POS.FACEUP_ATTACK && seq < 7 ? { seq, atk: x.atk ?? 0, direct: false } : null).filter(Boolean);
  }
  /** Attack for game: go to the Battle Phase and make the winning attacks, one after another. */
  autoAttack(m, state) {
    if (m.type === MSG.SELECT_IDLECMD) { if (!m.to_bp) return this.stopAuto(); this.ui.toast('Attacking for game'); return this.answer({ type: RES.IDLECMD, action: IDLE.TO_BP, index: 0 }); }
    const win = this.lethalPlan(state, this.attackersNow(state, m));
    if (!win) return this.stopAuto('You no longer have lethal, so the rest is up to you.');
    const step = win.plan.find((p) => m.attacks.some((a) => a.sequence === p.seq));
    const i = step ? m.attacks.findIndex((a) => a.sequence === step.seq) : -1;
    if (i < 0) return this.stopAuto('You no longer have lethal, so the rest is up to you.');
    this.aim = step.target === null ? { direct: true } : { c: 1 - this.board.me, loc: LOC.MZONE, seq: step.target };
    return this.answer({ type: RES.BATTLECMD, action: BATTLE.ATTACK, index: i });
  }
  offerLethal(m, state) {
    if (this.lethal === 'off') return;
    const win = this.lethalPlan(state, this.attackersNow(state, m)); if (!win) return;
    const go = () => { this.auto = true; this.closeMenu(); this.autoAttack(m, state); };
    if (this.lethal === 'auto') { setTimeout(() => this.current === m && go(), 350); return; }
    this.bar(`You can win this turn: ${win.damage} damage against ${state.players[1 - this.board.me].lp} LP.`, [['⚔ Attack for game', go, 'main']], 'ask lethal');
  }
  stopAuto(why) { this.auto = false; if (why) this.ui.toast(why); if (this.current) { const m = this.current, st = this.lastState; this.current = null; this.ask(m, st); } }
  /** What just happened, as the words a card's trigger condition would use. Most recent first. */
  triggerTests(code) {
    const out = [], ev = [...(this.recent ?? [])].reverse(), me = (e) => e.code === code || e.card === code;
    for (const e of ev) {
      if ((e.type === MSG.SUMMONING) && me(e)) out.push(/Normal Summoned|Normal or Special Summoned|is Summoned/i);
      else if (e.type === MSG.SPSUMMONING && me(e)) out.push(/Special Summoned|is Summoned/i);
      else if (e.type === MSG.FLIPSUMMONING && me(e)) out.push(/flip/i);
      else if (e.type === MSG.MOVE && me(e)) {
        const to = e.to?.location;
        if (e.reason & 1) out.push(/destroyed/i);
        if (to === LOC.GRAVE) out.push(e.from?.location & (LOC.MZONE | LOC.SZONE) ? /sent from the field to the GY|sent to the GY|leaves the field/i : /sent to the GY|discarded/i);
        else if (to === LOC.REMOVED) out.push(/banished/i); else if (to === LOC.HAND) out.push(/added to (your|the) hand|returned to the hand/i);
        else if (e.from?.location & (LOC.MZONE | LOC.SZONE) && !(to & (LOC.MZONE | LOC.SZONE))) out.push(/leaves the field/i);
      }
      else if (e.type === MSG.SUMMONING || e.type === MSG.SPSUMMONING) out.push(/opponent (Normal or )?Special Summons|monster is (Normal or )?Special Summoned|Summons? a monster/i);
      else if (e.type === MSG.NEW_PHASE) out.push(e.phase === 2 ? /Standby Phase/i : e.phase === 0x200 ? /End Phase/i : /Battle Phase|Main Phase/i);
      else if (e.type === MSG.ATTACK) out.push(/attack/i); else if (e.type === MSG.BATTLE) out.push(/battle/i); else if (e.type === MSG.DAMAGE) out.push(/damage/i);
      else if (e.type === MSG.CHAINING) out.push(/activate/i);
    }
    return out;
  }
  /** Over each monster you could attack: what would happen. */
  attackPreview(atk, m, state) {
    const me = this.board.me, a = state?.players[me].mzone[atk.seq]; if (!a) return;
    for (const c of m.selects) {
      if (c.controller === me || c.location !== LOC.MZONE) return;
      const t = state.players[c.controller].mzone[c.sequence], el = this.board.el(c.controller, c.location, c.sequence); if (!t || !el) continue;
      let text, kind;
      if (!t.code || t.position & POS.FACEDOWN) { text = 'Face-down: unknown'; kind = 'even'; }
      else if (t.position & POS.DEFENSE) { const d = a.atk - t.def; text = d > 0 ? 'Destroys it' : d === 0 ? 'Nothing happens' : `You take ${-d}`; kind = d > 0 ? 'good' : d === 0 ? 'even' : 'bad'; }
      else { const d = a.atk - t.atk; text = d > 0 ? `Destroys it · ${d} damage` : d === 0 ? 'Both are destroyed' : `Yours is destroyed · you take ${-d}`; kind = d > 0 ? 'good' : d === 0 ? 'even' : 'bad'; }
      this.board.preview(el, text, kind);
    }
  }
  /** warn: monsters that could still attack. Leaving the attacks behind asks first. */
  phase(name, on, r, warn) {
    const b = this.ui.phases[name]; b.disabled = !on;
    b.onclick = () => {
      if (!warn?.length || !this.warnAttack) return this.answer(r);
      const names = warn.map((x) => `"${cardName(x)}"`).join(', ');
      this.dialog(`${warn.length > 1 ? 'These monsters' : 'This monster'} can still attack: ${names}. ${name === 'main2' ? 'Leave the Battle Phase' : 'End your turn'} anyway?`, (box) => {
        const row = h('div', 'row'), go = h('button', 'main', name === 'main2' ? 'Yes, leave' : 'Yes, end turn'), back = h('button', 'ghost', 'Go back');
        go.onclick = () => this.answer(r); back.onclick = () => this.closeDialog(); row.append(go, back); box.append(row);
      }, { peek: false }); this.ui.dialog.querySelector('.main')?.focus({ preventScroll: true });
    };
  }
  yesno(text, type, code, quote) {
    this.dialog(text, (b) => { if (quote) b.append(h('blockquote', 'focus', quote)); if (code) { const t = this.tile({ code }); t.classList.add('lone'); t.onclick = () => this.ui.zoom(code); b.append(t); } const row = h('div', 'row'); for (const [l, v, k] of [['Yes', true, 'main'], ['No', false, 'ghost']]) { const x = h('button', k, l); x.onclick = () => this.answer({ type, yes: v }); row.append(x); } b.append(row); });
    this.ui.dialog.querySelector('.main').focus({ preventScroll: true });
  }
  counters(m) {
    const n = m.cards.map(() => 0);
    this.dialog(`Remove ${m.count} ${STR.counter[m.counter_type] ?? 'Counter'}${m.count > 1 ? 's' : ''}`, (b, box) => {
      const go = h('button', 'main', 'Confirm'); go.disabled = true; const left = () => m.count - n.reduce((a, x) => a + x, 0);
      m.cards.forEach((c, i) => { const row = h('div', 'step'), v = h('b', '', '0'); for (const [s, d] of [['−', -1], ['+', 1]]) { const x = h('button', '', s); x.onclick = () => { if (d > 0 ? left() > 0 && n[i] < c.count : n[i] > 0) { n[i] += d; v.textContent = n[i]; go.disabled = left() !== 0; } }; row.append(x, ...(d < 0 ? [v] : [])); } row.prepend(h('span', '', `${cardName(c.code)} (${c.count})`)); b.append(row); });
      go.onclick = () => this.answer({ type: RES.COUNTER, counters: n }); box.append(go);
    });
  }
  sort(m) {
    const order = [];
    this.dialog(m.type === MSG.SORT_CHAIN ? 'Choose the order of these effects' : 'Click the cards in order, top card first', (b, box) => {
      const g = h('div', 'grid'), row = h('div', 'row'), tiles = m.cards.map((c, i) => { const t = this.tile(c); t.onclick = () => { const at = order.indexOf(i); if (at >= 0) order.splice(at, 1); else order.push(i); tiles.forEach((x, j) => { x.dataset.n = order.includes(j) ? order.indexOf(j) + 1 : ''; x.classList.toggle('picked', order.includes(j)); }); go.disabled = order.length !== m.cards.length; }; g.append(t); return t; });
      const go = h('button', 'main', 'Confirm'); go.disabled = true; go.onclick = () => this.answer({ type: RES.SORT, order: m.cards.map((_, i) => order.indexOf(i)) });
      const any = h('button', 'ghost', 'Any order'); any.onclick = () => this.answer({ type: RES.SORT, order: null }); row.append(go, any); b.append(g); box.append(row);
    }, { wide: true });
  }
  bits(m) {
    const race = m.type === MSG.ANNOUNCE_RACE, all = []; for (let i = 0; i < 32; i++) if (Math.floor(m.available / 2 ** i) % 2) all.push(2 ** i);
    const pick = new Set(), send = () => this.answer(race ? { type: RES.RACE, races: [...pick] } : { type: RES.ATTRIB, attributes: [...pick] });
    this.dialog(`Declare ${m.count} ${race ? 'Type' : 'Attribute'}${m.count > 1 ? 's' : ''}`, (b) => { b.classList.add('chips'); for (const v of all) { const x = h('button', '', race ? raceName(v) : attrName(v)); x.onclick = () => { if (pick.has(v)) pick.delete(v); else pick.add(v); x.classList.toggle('picked', pick.has(v)); if (pick.size === m.count) send(); }; b.append(x); } });
  }
  declare(m) {
    const ok = announceFilter(m.opcodes);
    this.dialog('Declare a card name', (b) => {
      const q = h('input'); q.placeholder = 'Type part of a card name'; q.setAttribute('aria-label', 'Card name'); const g = h('div', 'grid'); b.append(q, g);
      q.oninput = () => { g.replaceChildren(...search(q.value, { limit: 24, filter: ok }).map((c) => { const t = this.tile({ code: c[F.CODE] }); t.append(h('span', 'where', c[F.NAME])); t.onclick = () => this.answer({ type: RES.ANNOUNCE_CARD, card: c[F.CODE] }); return t; })); };
    }, { wide: true });
  }
}
export { esc, TYPE };
