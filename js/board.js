// The duel table: where every card is, how it moves, and all the effects.
import { LOC, POS, MSG, TYPE, EXTRA_TYPES, F, PHASE_NAMES } from './const.js';
import { DB, face, cardName, describe, sys, STR, attrName, raceName, ATTR_COLORS } from './cards.js';
import { sound } from './sound.js';

const W = 1080, H = 840, MID = 540;
const DESTROY = 1, MATERIAL = 8;
const isDown = (pos) => (pos & POS.FACEDOWN) !== 0 && !(pos & POS.FACEUP);
const isDef = (pos) => (pos & POS.DEFENSE) !== 0;
export const keyOf = (c, loc, seq) => `${c}:${loc}:${seq}`;
const FRAME_GLOW = { synchro: '#ffffff', fusion: '#b77cff', xyz: '#ffe27a', link: '#58b6ff', ritual: '#7fb0ff' };

export class Board {
  constructor(root, me, on) {
    Object.assign(this, { root, me, on, speed: 1, cards: new Map(), hand: [[], []], piles: new Map(), zones: new Map(), lp: [8000, 8000], state: null });
    root.innerHTML = '';
    this.stage = document.createElement('div'); this.stage.className = 'stage';
    this.stage.innerHTML = '<div class="mat"></div><div class="zones"></div><div class="layer"></div><canvas class="fx" width="1080" height="840"></canvas><div class="over"></div>';
    root.append(this.stage);
    this.layer = this.stage.querySelector('.layer'); this.over = this.stage.querySelector('.over');
    this.fx = new Sparks(this.stage.querySelector('.fx'));
    this.buildZones();
    this.fit = () => { const r = root.getBoundingClientRect(); if (r.width) { const s = Math.min(r.width / W, r.height / H); this.stage.style.transform = `translate(${(r.width - W * s) / 2}px,${(r.height - H * s) / 2}px) scale(${s})`; } };
    this.watch = new ResizeObserver(this.fit); this.watch.observe(root); this.fit();
  }
  destroy() { this.watch.disconnect(); this.fx.stop(); this.root.innerHTML = ''; }

  // ---- geometry (my side is always at the bottom)
  xy(c, loc, seq) {
    let x = MID, y = 400;
    if (loc === LOC.MZONE) { if (seq < 5) { x = MID + (seq - 2) * 122; y = 522; } else { x = MID + (seq === 5 ? -122 : 122); y = 400; } }
    else if (loc === LOC.SZONE) { if (seq === 5) { x = 174; y = 510; } else { x = MID + ((seq === 6 ? 0 : seq === 7 ? 4 : seq) - 2) * 122; y = 640; } }
    else if (loc === LOC.GRAVE) { x = 906; y = 500; } else if (loc === LOC.DECK) { x = 906; y = 650; }
    else if (loc === LOC.EXTRA) { x = 174; y = 650; } else if (loc === LOC.REMOVED) { x = 1012; y = 500; }
    else if (loc === LOC.HAND) { const n = Math.max(this.hand[c]?.length ?? 1, 1), gap = Math.min(92, 600 / n); x = MID + (seq - (n - 1) / 2) * gap; y = 764; }
    return c === this.me ? { x, y } : { x: W - x, y: loc === LOC.HAND ? 34 : 800 - y };
  }
  buildZones() {
    const box = this.stage.querySelector('.zones');
    const add = (c, loc, seq, cls, label) => {
      const { x, y } = this.xy(c, loc, seq), z = document.createElement('div');
      z.className = `zone ${cls} ${c === this.me ? 'mine' : 'theirs'}`; z.style.left = x + 'px'; z.style.top = y + 'px'; if (label) z.dataset.label = label;
      z.onclick = () => this.on.zone?.(c, loc, seq);
      box.append(z); this.zones.set(keyOf(c, loc, seq), z); return z;
    };
    for (const c of [0, 1]) {
      for (let i = 0; i < 5; i++) { add(c, LOC.MZONE, i, 'm'); add(c, LOC.SZONE, i, 's'); }
      add(c, LOC.SZONE, 5, 'f', 'Field');
      for (const [loc, name] of [[LOC.GRAVE, 'GY'], [LOC.DECK, 'Deck'], [LOC.EXTRA, 'Extra'], [LOC.REMOVED, 'Banished']]) {
        const { x, y } = this.xy(c, loc, 0), p = document.createElement('button');
        p.className = `pile p${loc} ${c === this.me ? 'mine' : 'theirs'}`; p.style.left = x + 'px'; p.style.top = y + 'px';
        p.innerHTML = `<div class="top"></div><span class="count">0</span><span class="lab">${name}</span>`;
        p.setAttribute('aria-label', `${c === this.me ? 'Your' : "Opponent's"} ${name}`);
        p.onclick = () => this.on.pile?.(c, loc);
        this.layer.append(p); this.piles.set(`${c}:${loc}`, p);
      }
    }
    for (const s of [5, 6]) { add(this.me, LOC.MZONE, s, 'e', 'Extra'); this.zones.set(keyOf(1 - this.me, LOC.MZONE, s === 5 ? 6 : 5), this.zones.get(keyOf(this.me, LOC.MZONE, s))); }
  }

  // ---- card objects
  make(code, down, at) {
    const el = document.createElement('div'); el.className = 'card'; el.tabIndex = -1;
    el.innerHTML = '<div class="inner"><div class="front"></div><div class="back"></div></div><div class="badge"></div>';
    const o = { el, code: -1, cur: { x: at.x, y: at.y, r: 0, s: 1 }, c: 0, loc: 0, seq: 0, pos: 0 };
    this.setCode(o, code); this.turn(o, down, true);
    el.style.transform = tf(o.cur);
    el.onclick = (e) => { e.stopPropagation(); this.on.card?.(o, e); };
    el.onmouseenter = () => this.on.look?.(o.code, o.live);
    el.ondblclick = (e) => { e.stopPropagation(); this.on.dbl?.(o); };
    el.oncontextmenu = (e) => { e.preventDefault(); if (o.code) this.on.zoom?.(o.code, o.live); };
    let press; el.ontouchstart = () => { this.on.look?.(o.code, o.live); press = setTimeout(() => o.code && this.on.zoom?.(o.code, o.live), 450); }; el.ontouchend = el.ontouchmove = () => clearTimeout(press);
    el.onpointerdown = (e) => this.grab(o, e);
    this.layer.append(el);
    return o;
  }
  // ---- dragging: a glowing card follows the pointer, and the place it is dropped goes to on.drop
  grab(o, down) {
    if (down.button || !this.on.canDrag?.(o)) return;
    let on = false, spot = null, at = null;
    const place = (e) => { const r = this.stage.getBoundingClientRect(), s = r.width / W; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
    const move = (e) => {
      if (e.pointerId !== down.pointerId) return;
      if (!on) { if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 8) return; on = true; o.el.classList.add('drag'); this.on.dragStart?.(); }
      at = place(e); o.el.style.transform = tf({ ...at, r: 0, s: 1.14 });
      const next = this.zoneAt(at); if (next?.el !== spot?.el) { spot?.el.classList.remove('drop'); next?.el.classList.add('drop'); } spot = next;
    };
    const stop = (e) => {
      if (e.pointerId !== down.pointerId) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
      if (!on) return;
      o.el.classList.remove('drag'); spot?.el.classList.remove('drop');
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 40); // letting go is not a click
      if (!o.el.isConnected) return;
      const home = this.restPose(o.c, o.loc, o.seq, o.pos); o.cur = { ...at, r: 0, s: 1.14 };
      if (e.type === 'pointercancel' || !this.on.drop(o, spot, at.y < 690)) this.go(o, home, 200);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  }
  zoneAt(p) {
    for (const [k, el] of this.zones) { const [c, loc, seq] = k.split(':').map(Number), z = this.xy(c, loc, seq); if (Math.abs(z.x - p.x) < 60 && Math.abs(z.y - p.y) < 58) return { c, loc, seq, el }; }
    return null;
  }
  setCode(o, code) { if (o.code === code) return; o.code = code; const f = o.el.querySelector('.front'); f.innerHTML = ''; if (code) f.append(face(code)); }
  turn(o, down, now) { o.down = down; o.el.classList.toggle('now', !!now); o.el.classList.toggle('down', down || !o.code); }
  wait(ms) { return this.speed ? new Promise((r) => setTimeout(r, ms * this.speed)) : Promise.resolve(); }
  go(o, to, ms = 320, ease = 'cubic-bezier(.2,.8,.25,1)', lift = 0) {
    const from = o.cur; o.cur = { ...from, ...to };
    const end = tf(o.cur); o.el.style.transform = end;
    const d = ms * this.speed;
    if (!d) return Promise.resolve();
    const mid = { x: (from.x + o.cur.x) / 2, y: (from.y + o.cur.y) / 2, r: (from.r + o.cur.r) / 2, s: Math.max(from.s, o.cur.s) + lift };
    o.el.style.zIndex = 60;
    o.el.animate(lift ? [{ transform: tf(from) }, { transform: tf(mid) }, { transform: end }] : [{ transform: tf(from) }, { transform: end }], { duration: d, easing: ease });
    // a timer, not animation.finished: browsers pause animations in hidden tabs and the duel must not stall there
    return new Promise((r) => setTimeout(() => { o.el.style.zIndex = ''; r(); }, d));
  }
  restPose(c, loc, seq, pos) { const p = this.xy(c, loc, seq); return { ...p, r: isDef(pos) && loc === LOC.MZONE ? -90 : 0, s: loc === LOC.HAND ? (c === this.me ? 1.14 : 0.82) : 1 }; }
  take(l) {
    if (l.location === LOC.HAND) { const h = this.hand[l.controller], i = l.sequence < h.length ? l.sequence : h.length - 1; return i >= 0 ? h.splice(i, 1)[0] : null; }
    const k = keyOf(l.controller, l.location, l.sequence), o = this.cards.get(k); this.cards.delete(k); return o ?? null;
  }
  at(c, loc, seq) { return loc === LOC.HAND ? this.hand[c][seq] : this.cards.get(keyOf(c, loc, seq)); }
  layoutHand(c, ms = 260) { this.hand[c].forEach((o, i) => { Object.assign(o, { c, loc: LOC.HAND, seq: i }); o.el.classList.toggle('hand', c === this.me); this.go(o, this.restPose(c, LOC.HAND, i, 0), ms); }); }
  drop(o) { o?.el.remove(); }
  colorOf(code) { const c = DB.get(code); if (!c) return '#ffd98a'; return c[F.TYPE] & 1 ? ATTR_COLORS[attrName(c[F.ATTR])] ?? '#ffd98a' : c[F.TYPE] & TYPE.SPELL ? '#2fbf9b' : '#d05a9b'; }

  // ---- match the table to the engine's own picture of it
  sync(state) {
    if (!state) return;
    this.state = state;
    state.players.forEach((p, c) => {
      while (this.hand[c].length > p.hand.length) this.drop(this.hand[c].pop());
      while (this.hand[c].length < p.hand.length) this.hand[c].push(this.make(0, true, this.xy(c, LOC.DECK, 0)));
      p.hand.forEach((h, i) => { const o = this.hand[c][i]; this.setCode(o, h.code); this.turn(o, !h.code); o.live = null; o.el.querySelector('.badge').innerHTML = ''; o.el.classList.remove('off'); });
      this.layoutHand(c);
      for (const [loc, list] of [[LOC.MZONE, p.mzone], [LOC.SZONE, p.szone]]) list.forEach((x, seq) => {
        const k = keyOf(c, loc, seq); let o = this.cards.get(k);
        if (!x) { if (o) { this.drop(o); this.cards.delete(k); } return; }
        if (!o) { o = this.make(x.code, isDown(x.position), this.xy(c, loc, seq)); this.cards.set(k, o); }
        Object.assign(o, { c, loc, seq, pos: x.position, live: x }); o.el.classList.remove('hand');
        this.setCode(o, x.code); this.turn(o, isDown(x.position));
        const pose = this.restPose(c, loc, seq, x.position);
        if (pose.x !== o.cur.x || pose.y !== o.cur.y || pose.r !== o.cur.r || pose.s !== o.cur.s) this.go(o, pose, 200);
        this.badge(o, x, loc);
      });
      for (const [loc, list] of [[LOC.GRAVE, p.grave], [LOC.REMOVED, p.removed], [LOC.EXTRA, p.extra]]) this.pile(c, loc, list.length, loc === LOC.EXTRA ? 0 : list.at(-1)?.code ?? -1);
      this.pile(c, LOC.DECK, p.deck, 0);
      if (this.lp[c] !== p.lp) this.setLP(c, p.lp);
    });
    this.on.turn?.(state);
  }
  pile(c, loc, n, top) {
    const p = this.piles.get(`${c}:${loc}`); p.querySelector('.count').textContent = n; p.classList.toggle('empty', !n);
    const t = p.querySelector('.top'), want = n ? String(top) : '';
    if (t.dataset.code !== want) { t.dataset.code = want; t.innerHTML = ''; if (n && top > 0) t.append(face(top)); t.classList.toggle('back', !!n && top <= 0); }
  }
  badge(o, x, loc) {
    const b = o.el.querySelector('.badge'), c = DB.get(x.code); let html = '';
    if (x.code && c && !isDown(x.position)) {
      if (loc === LOC.MZONE) {
        const cl = (a, z) => (a > z ? 'up' : a < z ? 'down' : ''), def = isDef(x.position);
        html = `<span class="${def ? 'dim' : ''} ${cl(x.atk, c[F.ATK])}">${x.atk}</span>${c[F.TYPE] & TYPE.LINK ? '' : `<i>/</i><span class="${def ? '' : 'dim'} ${cl(x.def, c[F.DEF])}">${x.def}</span>`}`;
        if (x.overlay?.length) html += `<em>●${x.overlay.length}</em>`;
      }
      const n = Object.values(x.counters ?? {}).reduce((a, v) => a + v, 0); if (n) html += `<em>◆${n}</em>`;
    }
    b.innerHTML = html; b.classList.toggle('flat', isDef(x.position) && loc === LOC.MZONE);
    o.el.classList.toggle('off', !!x.disabled && !isDown(x.position));
    o.el.classList.toggle('guest', x.owner !== undefined && x.owner !== o.c && !!x.code);
    o.el.dataset.owner = x.owner === this.me ? 'Yours' : 'Theirs';
  }
  setLP(c, n) {
    const from = this.lp[c]; this.lp[c] = n; const t0 = performance.now(), d = 600 * this.speed;
    const tick = () => { const k = d ? Math.min(1, (performance.now() - t0) / d) : 1; this.on.lp?.(c, Math.round(from + (n - from) * k)); if (k < 1 && this.lp[c] === n) setTimeout(tick, 30); };
    tick();
  }

  // ---- playing out what just happened
  async play(events) {
    for (let i = 0; i < events.length; i++) { try { await this.event(events[i], events[i + 1]); } catch (e) { console.warn('animation skipped', e); } }
  }
  async event(e, next) {
    const who = (c) => (c === this.me ? 'You' : this.on.foe ?? 'Opponent'), say = (t, code) => this.on.log?.(t, code);
    switch (e.type) {
      case MSG.MOVE: return this.move(e, next);
      case MSG.DRAW: {
        say(`${who(e.player)} drew ${e.drawn.length === 1 ? 'a card' : e.drawn.length + ' cards'}`);
        for (const d of e.drawn) { const o = this.make(d.code, true, this.xy(e.player, LOC.DECK, 0)); this.hand[e.player].push(o); sound('draw'); this.layoutHand(e.player, 300); if (d.code) { await this.wait(60); this.turn(o, false); } await this.wait(90); }
        return this.wait(160);
      }
      case MSG.NEW_TURN: this.turnNo = (this.state?.turn ?? 0); say(`— ${who(e.player)}${e.player === this.me ? 'r' : "'s"} turn —`); sound('turn'); return this.banner(e.player === this.me ? 'Your turn' : `${this.on.foe ?? 'Opponent'}'s turn`, e.player === this.me ? 'mine' : 'theirs');
      case MSG.NEW_PHASE: this.on.phase?.(e.phase); if (e.phase === 8) return this.banner('Battle Phase', 'battle', 480); return this.wait(90);
      case MSG.SUMMONING: case MSG.SPSUMMONING: case MSG.FLIPSUMMONING: return this.summon(e, who(e.controller));
      case MSG.SET: { const o = this.at(e.controller, e.location, e.sequence); say(`${who(e.controller)} Set a card`); sound('set'); if (o) this.ring(o.cur, '#9db0d8', 70); return this.wait(120); }
      case MSG.POS_CHANGE: { const o = this.at(e.controller, e.location, e.sequence); if (o) { if (e.code) this.setCode(o, e.code); this.turn(o, isDown(e.position)); sound('set'); await this.go(o, this.restPose(e.controller, e.location, e.sequence, e.position), 260); } return undefined; }
      case MSG.CHAINING: {
        (this.chain ??= []).push({ code: e.code, mine: e.triggering_controller === this.me, text: describe(e.description) }); this.on.chain?.(this.chain);
        const text = describe(e.description); say(`${who(e.triggering_controller)} activated ${cardName(e.code)}${text ? ': ' + text : ''}`, e.code);
        const o = e.location & (LOC.MZONE | LOC.SZONE | LOC.HAND) ? this.at(e.controller, e.location, e.sequence) : null, at = o?.cur ?? this.xy(e.controller, e.location, e.sequence);
        if (o) { this.setCode(o, e.code); if (e.location !== LOC.HAND || e.controller === this.me) this.turn(o, false); o.el.classList.add('cast'); setTimeout(() => o.el.classList.remove('cast'), 900 * this.speed); }
        sound('activate'); this.ring(at, this.colorOf(e.code), 120); this.fx.burst(at.x, at.y, this.colorOf(e.code), 26 * !!this.speed);
        return this.splash(e.code, e.chain_size > 1 ? `Chain Link ${e.chain_size}` : 'Activate', at);
      }
      case MSG.CHAIN_SOLVING: { const l = this.chain?.[e.chain_size - 1] ?? this.chain?.at(-1); if (l) { l.now = true; this.on.chain?.(this.chain); } return undefined; }
      case MSG.CHAIN_SOLVED: this.chain?.pop(); this.on.chain?.(this.chain ?? []); return undefined;
      case MSG.CHAIN_END: this.chain = []; this.on.chain?.(this.chain); return undefined;
      case MSG.CHAIN_NEGATED: case MSG.CHAIN_DISABLED: say('It was negated'); sound('negate'); return this.banner('Negated', 'negate', 560);
      case MSG.BECOME_TARGET: for (const t of e.cards) { const o = this.at(t.controller, t.location, t.sequence), p = o?.cur ?? this.xy(t.controller, t.location, t.sequence); this.mark('target', p); if (o?.code) say(`Target: ${cardName(o.code)}`, o.code); } sound('target'); return this.wait(420);
      case MSG.ATTACK: return this.attack(e, who, say);
      case MSG.BATTLE: return this.clash(e);
      case MSG.ATTACK_DISABLED: say('The attack was stopped'); return this.banner('Attack stopped', 'negate', 480);
      case MSG.DAMAGE: case MSG.PAY_LPCOST: say(`${who(e.player)} ${e.type === MSG.DAMAGE ? 'took' : 'paid'} ${e.amount} ${e.type === MSG.DAMAGE ? 'damage' : 'LP'}`); return this.hurt(e.player, -e.amount);
      case MSG.RECOVER: say(`${who(e.player)} gained ${e.amount} LP`); return this.hurt(e.player, e.amount);
      case MSG.LPUPDATE: this.setLP(e.player, e.lp); return this.wait(200);
      case MSG.CONFIRM_CARDS: case MSG.CONFIRM_DECKTOP: case MSG.CONFIRM_EXTRATOP: { const codes = e.cards.map((c) => c.code).filter(Boolean); if (!codes.length) return undefined; say(`Revealed: ${codes.map(cardName).join(', ')}`, codes[0]); return this.reveal(codes); }
      case MSG.SHUFFLE_HAND: { const h = this.hand[e.player]; for (const o of h) this.go(o, { x: MID }, 130); await this.wait(140); e.cards.forEach((c, i) => h[i] && (this.setCode(h[i], c), this.turn(h[i], !c))); this.layoutHand(e.player, 160); return this.wait(160); }
      case MSG.SHUFFLE_DECK: { const p = this.piles.get(`${e.player}:${LOC.DECK}`); p.classList.add('shuffle'); sound('draw'); setTimeout(() => p.classList.remove('shuffle'), 420); return this.wait(200); }
      case MSG.TOSS_COIN: say('Coin: ' + e.results.map((r) => (r ? 'Heads' : 'Tails')).join(', ')); return this.banner(e.results.map((r) => (r ? 'Heads' : 'Tails')).join('  '), 'mine', 900);
      case MSG.TOSS_DICE: say('Dice: ' + e.results.join(', ')); return this.banner(e.results.map((r) => '⚀⚁⚂⚃⚄⚅'[r - 1] ?? r).join('  '), 'mine', 900);
      case MSG.ADD_COUNTER: case MSG.REMOVE_COUNTER: { const o = this.at(e.controller, e.location, e.sequence); if (o) this.ring(o.cur, '#8fd3ff', 80); say(`${e.type === MSG.ADD_COUNTER ? '+' : '−'}${e.count} ${STR.counter[e.counter_type] ?? 'Counter'}`); return this.wait(160); }
      case MSG.EQUIP: { const a = this.at(e.card.controller, e.card.location, e.card.sequence), b = this.at(e.target.controller, e.target.location, e.target.sequence); if (a && b) { this.beam(a.cur, b.cur, '#ffd98a'); sound('equip'); return this.wait(360); } return undefined; }
      case MSG.HINT: {
        if (e.hint_type === 4) { const t = `${who(e.player)} chose: ${describe(e.hint)}`; say(t); if (e.player !== this.me) this.on.toast?.(t); }
        else if (e.hint_type === 6) this.on.toast?.(`${who(e.player)} declared ${raceName(e.hint)}`);
        else if (e.hint_type === 7) this.on.toast?.(`${who(e.player)} declared ${attrName(e.hint)}`);
        else if (e.hint_type === 8) { this.on.toast?.(`${who(e.player)} declared ${cardName(e.hint)}`); say(`${who(e.player)} declared ${cardName(e.hint)}`, e.hint); }
        else if (e.hint_type === 9) this.on.toast?.(`${who(e.player)} declared ${e.hint}`);
        else if (e.hint_type === 10) return this.splash(e.hint, '', { x: MID, y: 400 });
        return undefined;
      }
      case MSG.HAND_RES: return this.banner(e.results.map((r) => ['', '✌️', '✊', '✋'][r]).join('  vs  '), 'mine', 800);
      default: return undefined;
    }
  }

  async move(e, next) {
    const { from, to } = e, pile = (l) => [LOC.DECK, LOC.GRAVE, LOC.REMOVED, LOC.EXTRA].includes(l), chainOn = next?.type === MSG.MOVE, fieldLoc = LOC.MZONE | LOC.SZONE;
    const fromOver = from.overlay_sequence !== undefined, toOver = to.overlay_sequence !== undefined;
    let o = fromOver || !from.location ? null : pile(from.location) ? null : this.take(from);
    o ??= this.make(e.card, !e.card || pile(from.location) && from.location !== LOC.GRAVE, this.xy(from.controller, from.location || LOC.MZONE, from.sequence));
    const wasCode = o.code > 0 ? o.code : e.card; if (e.card) this.setCode(o, e.card);
    o.live = null; o.el.querySelector('.badge').innerHTML = ''; o.el.classList.remove('off', 'guest');
    if ((e.reason & DESTROY) && from.location & fieldLoc) {
      sound('destroy'); o.el.classList.add('break'); this.fx.shards(o.cur.x, o.cur.y, this.colorOf(wasCode), 34 * !!this.speed); this.shake(5); await this.wait(230);
      this.on.log?.(`${cardName(wasCode)} was destroyed`, wasCode);
      o.el.classList.remove('break');
    } else if ((e.reason & MATERIAL) && from.location & fieldLoc) { this.fx.burst(o.cur.x, o.cur.y, '#fff2c4', 14 * !!this.speed); sound('material'); }
    if (from.location === LOC.HAND) this.layoutHand(from.controller);
    if (!to.location || toOver) {
      const host = toOver ? this.at(to.controller, to.location, to.sequence)?.cur ?? this.xy(to.controller, to.location, to.sequence) : o.cur;
      o.el.classList.add('fade'); const p = this.go(o, { x: host.x, y: host.y, s: 0.5 }, 260).then(() => this.drop(o));
      return chainOn ? this.wait(90) : p;
    }
    const down = to.location === LOC.HAND ? !e.card : to.location === LOC.DECK || to.location === LOC.EXTRA && isDown(to.position) || isDown(to.position) || !e.card;
    this.turn(o, down);
    let p;
    if (to.location === LOC.HAND) { this.hand[to.controller].push(o); p = this.wait(320); this.layoutHand(to.controller, 320); sound('draw'); if (e.card && from.location !== LOC.HAND) this.on.log?.(`${cardName(e.card)} → ${to.controller === this.me ? 'your' : 'their'} hand`, e.card); } else {
      p = this.go(o, this.restPose(to.controller, to.location, to.sequence, to.position), from.location & fieldLoc && to.location & fieldLoc ? 460 : 360, undefined, 0.16);
      if (pile(to.location)) { p = p.then(() => this.drop(o)); if (to.location === LOC.REMOVED) { sound('banish'); this.fx.burst(o.cur.x, o.cur.y, '#9a7bff', 14 * !!this.speed); this.on.log?.(`${cardName(e.card)} was banished`, e.card); } } else {
        const k = keyOf(to.controller, to.location, to.sequence); this.drop(this.cards.get(k)); this.cards.set(k, o);
        Object.assign(o, { c: to.controller, loc: to.location, seq: to.sequence, pos: to.position }); o.el.classList.remove('hand');
        if (from.location & fieldLoc && from.controller !== to.controller) { this.beam(this.xy(from.controller, from.location, from.sequence), this.xy(to.controller, to.location, to.sequence), '#ffb347'); this.on.log?.(`${cardName(e.card)} moved to ${to.controller === this.me ? 'your' : 'their'} field`, e.card); }
        sound('place');
      }
    }
    return chainOn ? this.wait(130) : p;
  }

  async summon(e, who) {
    const o = this.at(e.controller, e.location, e.sequence), c = DB.get(e.code), color = this.colorOf(e.code), at = o?.cur ?? this.xy(e.controller, e.location, e.sequence);
    const kind = e.type === MSG.SUMMONING ? 'Normal Summoned' : e.type === MSG.SPSUMMONING ? 'Special Summoned' : 'Flip Summoned';
    this.on.log?.(`${who} ${kind} ${cardName(e.code)}`, e.code);
    if (o) { this.setCode(o, e.code); this.turn(o, isDown(e.position)); }
    if (!this.speed) return;
    const big = c && c[F.TYPE] & EXTRA_TYPES;
    if (big) {
      const fr = c[F.TYPE] & TYPE.SYNCHRO ? 'synchro' : c[F.TYPE] & TYPE.XYZ ? 'xyz' : c[F.TYPE] & TYPE.LINK ? 'link' : 'fusion';
      sound('extra'); const beam = this.mark('column', at); beam.style.setProperty('--c', FRAME_GLOW[fr]);
      for (let i = 0; i < 3; i++) setTimeout(() => this.ring(at, FRAME_GLOW[fr], 150), i * 110 * this.speed);
      await this.splash(e.code, fr === 'link' ? 'Link Summon' : fr[0].toUpperCase() + fr.slice(1) + ' monster', at, 1050);
      this.shake(8);
    } else sound('summon');
    o?.el.classList.add('land'); setTimeout(() => o?.el.classList.remove('land'), 420);
    this.ring(at, color, big ? 220 : 140); this.fx.burst(at.x, at.y, color, big ? 70 : 34);
    await this.wait(big ? 360 : 300);
  }

  async attack(e, who, say) {
    const a = this.at(e.card.controller, e.card.location, e.card.sequence), t = e.target ? this.at(e.target.controller, e.target.location, e.target.sequence) : null;
    const to = t?.cur ?? { x: MID, y: e.card.controller === this.me ? 60 : 760 };
    say(`${cardName(a?.code)} attacks ${e.target ? (t?.code ? cardName(t.code) : 'a face-down monster') : 'directly'}`, a?.code);
    this.lunge = { a, to }; if (!a) return;
    sound('attack'); const arrow = this.beam(a.cur, to, '#ff4d3d', 900); arrow.classList.add('arrow');
    await this.wait(420);
  }
  async clash(e) {
    const a = this.at(e.card.controller, e.card.location, e.card.sequence); if (!a) return;
    const t = e.target.location ? this.at(e.target.controller, e.target.location, e.target.sequence) : null;
    const to = t?.cur ?? { x: MID, y: e.card.controller === this.me ? 60 : 760 }, home = { ...a.cur };
    if (t && t.code) this.turn(t, false);
    await this.go(a, { x: home.x + (to.x - home.x) * 0.78, y: home.y + (to.y - home.y) * 0.78, s: 1.18 }, 190, 'cubic-bezier(.6,0,1,.6)');
    sound('hit'); this.shake(9); this.fx.burst(to.x, to.y, '#ffcf5a', 46 * !!this.speed); this.mark('slash', to);
    await this.wait(110); await this.go(a, home, 260);
  }
  async hurt(c, n) {
    this.setLP(c, Math.max(0, this.lp[c] + n));
    const el = document.createElement('div'); el.className = 'num ' + (n < 0 ? 'bad' : 'good'); el.textContent = (n > 0 ? '+' : '−') + Math.abs(n); el.style.left = MID + 'px'; el.style.top = (c === this.me ? 660 : 140) + 'px';
    this.over.append(el); setTimeout(() => el.remove(), 1100 * Math.max(this.speed, 0.4));
    if (n < 0) { sound('damage'); this.shake(Math.min(16, 5 + -n / 250)); this.on.flash?.(c); } else sound('heal');
    await this.wait(520);
  }

  // ---- effects
  mark(cls, p, ms = 800) { const el = document.createElement('div'); el.className = 'mark ' + cls; el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; if (this.speed) { this.over.append(el); setTimeout(() => el.remove(), ms); } return el; }
  ring(p, color, size) { const el = this.mark('ring', p, 620); el.style.setProperty('--c', color); el.style.setProperty('--s', size + 'px'); return el; }
  beam(a, b, color, ms = 520) { const el = this.mark('beam', a, ms), dx = b.x - a.x, dy = b.y - a.y; el.style.width = Math.hypot(dx, dy) + 'px'; el.style.setProperty('--a', Math.atan2(dy, dx) + 'rad'); el.style.setProperty('--c', color); el.style.animationDuration = ms + 'ms'; return el; }
  shake(n) { if (!this.speed || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const k = [0, 1, -1, 0.6, -0.4, 0].map((v, i) => ({ translate: `${v * n}px ${(i % 2 ? -v : v) * n * 0.6}px` })); this.root.animate(k, { duration: 260 }); }
  async banner(text, cls, ms = 820) { if (!this.speed) return; const el = document.createElement('div'); el.className = 'banner ' + cls; el.innerHTML = '<span></span>'; el.firstChild.textContent = text; this.over.append(el); el.style.animationDuration = ms * this.speed + 'ms'; await this.wait(ms * 0.8); setTimeout(() => el.remove(), ms * this.speed * 0.25); }
  async splash(code, label, at, ms = 760) {
    if (!this.speed || !code) return;
    const el = document.createElement('div'); el.className = 'splash'; el.style.setProperty('--fx', at.x - MID + 'px'); el.style.setProperty('--fy', at.y - 400 + 'px'); el.style.setProperty('--c', this.colorOf(code)); el.style.animationDuration = ms * this.speed + 'ms';
    el.append(face(code, 'full')); if (label) { const l = document.createElement('b'); l.textContent = label; el.append(l); }
    this.over.append(el); this.on.look?.(code); await this.wait(ms * 0.92); setTimeout(() => el.remove(), ms * this.speed * 0.1);
  }
  async reveal(codes) {
    const el = document.createElement('div'); el.className = 'reveal'; for (const c of codes.slice(0, 6)) el.append(face(c, 'full')); el.style.setProperty('--n', Math.min(6, codes.length));
    this.over.append(el); sound('reveal'); this.on.look?.(codes[0]); await this.wait(codes.length > 1 ? 1700 : 1100); el.remove();
  }

  // ---- highlights used by the questions
  clearHighlights() { this.stage.querySelectorAll('.can,.picked,.maybe').forEach((x) => x.classList.remove('can', 'picked', 'maybe')); this.stage.querySelectorAll('.preview').forEach((x) => x.remove()); }
  /** A label over a card, such as what an attack on it would do. kind: good, bad or even. */
  preview(el, text, kind) { const p = document.createElement('div'); p.className = 'preview ' + kind; p.textContent = text; el.append(p); }
  el(c, loc, seq) { return loc & (LOC.HAND | LOC.MZONE | LOC.SZONE) ? this.at(c, loc, seq)?.el : this.piles.get(`${c}:${loc}`); }
}
const tf = (p) => `translate(${p.x}px,${p.y}px) rotate(${p.r}deg) scale(${p.s})`;

// Small particle effects on a canvas above the table
class Sparks {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.list = []; this.on = false; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; }
  stop() { this.dead = true; }
  add(p) { if (this.still || this.list.length > 900) return; this.list.push(p); if (!this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame(() => this.tick()); } }
  burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 260; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45 + Math.random() * 0.45, t: 0, size: 1.5 + Math.random() * 3.5, color, g: 260 }); } }
  shards(x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 80 + Math.random() * 300; this.add({ x: x + (Math.random() - 0.5) * 70, y: y + (Math.random() - 0.5) * 100, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, life: 0.5 + Math.random() * 0.5, t: 0, size: 5 + Math.random() * 11, color: i % 3 ? color : '#f7e9c8', g: 620, spin: Math.random() * 12 - 6, shard: true }); } }
  tick() {
    if (this.dead) return;
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), g = this.g; this.last = now;
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    this.list = this.list.filter((p) => (p.t += dt) < p.life);
    for (const p of this.list) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.t / p.life;
      g.globalAlpha = k; g.fillStyle = p.color;
      if (p.shard) { g.save(); g.translate(p.x, p.y); g.rotate(p.spin * p.t); g.beginPath(); g.moveTo(-p.size / 2, -p.size / 3); g.lineTo(p.size / 2, 0); g.lineTo(-p.size / 4, p.size / 2); g.fill(); g.restore(); } else { g.beginPath(); g.arc(p.x, p.y, p.size * k, 0, 6.283); g.fill(); }
    }
    g.globalAlpha = 1;
    if (this.list.length) requestAnimationFrame(() => this.tick()); else { g.clearRect(0, 0, this.cv.width, this.cv.height); this.on = false; }
  }
}
export { PHASE_NAMES, sys };
