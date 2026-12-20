// Screens, decks, settings and the duel session (with a friend or against the practice opponent).
import { LOC, MSG, F, EXTRA_TYPES, TYPE, PHASE_NAMES, baseCode } from './const.js';
import { DB, loadData, face, infoHTML, cardName, search, setOfficialArt, artFor, sys, STR, frameOf, forgetFaces } from './cards.js';
import { Board } from './board.js';
import { Prompter } from './prompts.js';
import { Bot } from './bot.js';
import { checkDeck } from './duel-host.js';
import { hostRoom, joinRoom, newCode } from './net.js';
import { sound, setVolume } from './sound.js';

const VERSION = 1; // both players need the same number
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, cls, text, kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== '') e.textContent = text; if (kids) e.append(...kids); return e; };
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('duel.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('duel.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const prefs = { name: '', deck: 'agniranga', foeDeck: 'blue-eyes', speed: 1, volume: 0.5, art: true, text: 17, auto: 'auto', place: false, lethal: 'button', warnAttack: true, ...store.get('prefs', {}) };
const savePrefs = () => store.set('prefs', prefs);
const decks = new Map(); // id -> { id, name, about, main, extra, own }
const playerName = () => prefs.name.trim().slice(0, 20) || 'Player';
const called = (name) => (!name || name === 'Player' ? 'Your friend' : name); // someone who didn't type a name

function toast(text) { const box = $('#toasts'); for (const t of [...box.children]) if (t.textContent === text) t.remove(); while (box.children.length > 1) box.firstChild.remove(); const t = h('div', 'toast', text); box.append(t); setTimeout(() => t.remove(), 3600); }
function show(id) { for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== id; window.scrollTo(0, 0); }

// ---------------------------------------------------------------- reading a card
let looking = 0, lookingAsk = 0;
function look(code, live, ask) { if (!code) return; looking = code; lookingAsk = ask; const p = $('#info'); if (p) { p.innerHTML = infoHTML(code, live, ask); const pic = $('#infoPic'); if (pic.dataset.code !== String(code)) { pic.dataset.code = code; pic.replaceChildren(face(code, 'full')); } const m = p.querySelector('mark.focus'); if (m) m.scrollIntoView({ block: 'nearest' }); else $('#infoScroll').scrollTop = 0; } }
function zoom(code, live, ask = code === looking ? lookingAsk : 0) {
  if (!code) return; const z = $('#zoom'); z.replaceChildren();
  const box = h('div', 'zoombox'), pic = h('div', 'zoompic'), txt = h('div', 'zoomtext'); pic.append(face(code, 'full')); txt.innerHTML = infoHTML(code, live, ask);
  const tools = h('div', 'zoomtools'); for (const [l, d, a] of [['A−', -2, 'Smaller text'], ['A+', 2, 'Bigger text']]) { const b = h('button', '', l); b.setAttribute('aria-label', a); b.onclick = () => setText(prefs.text + d); tools.append(b); }
  const x = h('button', 'main', 'Close'); x.onclick = closeZoom; tools.append(x); box.append(pic, h('div', 'zoomside')); box.lastChild.append(txt, tools); z.append(box); z.classList.add('open'); z.onclick = (e) => { if (e.target === z) closeZoom(); }; x.focus({ preventScroll: true });
}
const closeZoom = () => $('#zoom').classList.remove('open');
function skipAnimations() { const v = session?.view; if (v?.busy) { v.skip = true; v.board.speed = 0; } }
async function fullScreen(on) { try { if (on) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape').catch(() => {}); } else await document.exitFullscreen(); } catch { /* not allowed here */ } }
const phoneFull = () => { if (matchMedia('(pointer:coarse) and (max-height:600px), (pointer:coarse) and (max-width:600px)').matches && !document.fullscreenElement) fullScreen(true); }; // needs the tap that started the duel
function setText(n) { prefs.text = Math.max(13, Math.min(32, n)); document.documentElement.style.setProperty('--read', prefs.text + 'px'); savePrefs(); }

// ---------------------------------------------------------------- one duel on screen
class DuelView {
  constructor(me, names, send, { onAgain, onLeave, replayable = true }) {
    names = names.map((n, i) => (i === me ? n : called(n)));
    Object.assign(this, { me, names, send, onAgain, onLeave, replayable, queue: [], busy: false, stats: [0, 1].map(() => ({ dmg: 0, big: 0, act: 0, sum: 0 })), turns: 0 });
    $('#chat').hidden = true;
    show('duel'); $('#result').classList.remove('open'); $('#log').replaceChildren(); $('#net').hidden = true; $('#chain').hidden = true;
    this.board = new Board($('#table'), me, {
      card: (o, e) => this.prompter.onCard(o, e), dbl: (o) => this.prompter.onDbl(o), canDrag: (o) => this.prompter.canDrag(o), dragStart: () => this.prompter.closeMenu(), drop: (o, z, t) => this.prompter.onDrop(o, z, t), pile: (c, l) => this.prompter.onPile(c, l), zone: (c, l, s) => this.prompter.onZone(c, l, s), look, zoom, toast, foe: names[1 - me],
      log: (t, code) => this.log(t, code), chain: (list) => this.chain(list), lp: (c, n) => this.lp(c, n), flash: (c) => { const b = $(c === me ? '#lpMe' : '#lpFoe'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); },
      phase: (p) => this.phase(p), turn: (s) => { $('#turn').textContent = `Turn ${s.turn}`; document.body.classList.toggle('myturn', s.turnPlayer === me); },
    });
    this.board.speed = prefs.speed;
    const ph = { battle: $('#toBattle'), main2: $('#toMain2'), end: $('#toEnd') };
    this.prompter = new Prompter(this.board, { bar: $('#bar'), dialog: $('#dialog'), menu: $('#menu'), look, zoom, toast, phases: ph }, (r) => { this.waiting(true); send(r); });
    this.prompter.mode = prefs.auto; this.prompter.autoPlace = prefs.place; this.prompter.lethal = prefs.lethal; this.prompter.warnAttack = prefs.warnAttack; this.prompter.clear();
    $('#nameMe').textContent = names[me]; $('#nameFoe').textContent = names[1 - me]; this.lp(0, 8000); this.lp(1, 8000); $('#turn').textContent = 'Get ready'; this.phase(0);
  }
  lp(c, n) { const b = $(c === this.me ? '#lpMe' : '#lpFoe'); $('b', b).textContent = n; $('i', b).style.width = Math.min(100, n / 80) + '%'; b.classList.toggle('low', n <= 2000); }
  phase(p) { $('#phase').textContent = PHASE_NAMES[p] ?? ''; }
  chain(list) {
    const box = $('#chain'); box.hidden = !list.length; if (!list.length) { box.replaceChildren(); return; }
    box.replaceChildren(h('b', '', list.length > 1 ? `Chain (${list.length}): the top one happens first` : 'Chain'));
    [...list].reverse().forEach((l, i) => { const row = h('button', (l.mine ? 'mine' : 'theirs') + (l.now ? ' now' : ''), `${list.length - i}. ${cardName(l.code)}`); row.title = l.text || ''; row.onmouseenter = () => look(l.code); row.onclick = () => zoom(l.code); box.append(row); });
  }
  log(text, code) { const l = $('#log'), e = h(code ? 'button' : 'p', text.startsWith('—') ? 'turnline' : '', text.replace(/^— | —$/g, '')); if (code) { e.onclick = () => zoom(code); e.onmouseenter = () => look(code); } const stick = l.scrollHeight - l.scrollTop - l.clientHeight < 60; l.append(e); while (l.children.length > 400) l.firstChild.remove(); if (stick) l.scrollTop = l.scrollHeight; }
  waiting(on) { $('#wait').hidden = !on; $('#wait span').textContent = `Waiting for ${this.names[1 - this.me]}`; }
  update(u) { this.queue.push(u); if (!this.busy) this.run(); }
  async run() {
    this.busy = true;
    while (this.queue.length && !this.dead) {
      const u = this.queue.shift(); this.board.speed = this.queue.length > 3 || this.skip ? 0 : prefs.speed;
      for (const e of u.events) if (e.type === MSG.CHAINING) this.prompter.lastChain = e.code; else if (e.type === MSG.CHAIN_END) this.prompter.lastChain = 0;
      this.prompter.note(u.events); this.count(u);
      if (u.events.length) { this.prompter.closeMenu(); this.waiting(false); }
      await this.board.play(u.events); if (this.dead) return;
      if (u.state) { this.board.sync(u.state); this.phase(u.state.phase); }
      if (u.over) { this.prompter.clear(); this.waiting(false); this.finish(u.over); } else if (u.prompt) { this.skip = false; this.waiting(false); this.prompter.ask(u.prompt, u.state); } else if (!this.queue.length) this.waiting(u.waitingFor === 1 - this.me);
    }
    this.busy = false;
  }
  /** Keep score for the summary at the end. */
  count(u) {
    if (u.state?.turn) this.turns = u.state.turn;
    for (const e of u.events) {
      if (e.type === MSG.DAMAGE) { const s = this.stats[1 - e.player]; if (s) { s.dmg += e.amount; s.big = Math.max(s.big, e.amount); } }
      else if (e.type === MSG.CHAINING) { const s = this.stats[e.triggering_controller]; if (s) s.act++; }
      else if (e.type === MSG.SUMMONING || e.type === MSG.SPSUMMONING) { const s = this.stats[e.controller]; if (s) s.sum++; }
    }
  }
  summary() {
    const row = (label, f) => h('tr', '', '', [h('th', '', label), ...[this.me, 1 - this.me].map((p) => h('td', '', String(f(this.stats[p]))))]);
    return h('table', 'summary', '', [h('tr', '', '', [h('th', '', `${this.turns} turns`), h('th', '', 'You'), h('th', '', this.names[1 - this.me])]),
      row('Damage dealt', (s) => s.dmg), row('Biggest hit', (s) => s.big), row('Monsters Summoned', (s) => s.sum), row('Effects used', (s) => s.act)]);
  }
  /** Quick chat in online duels: only these lines can be sent. */
  chatFrom(name, i) { const t = CHAT[i]; if (!t) return; toast(`${name}: ${t}`); this.log(`${name}: “${t}”`); sound('click'); }
  finish(over) {
    const won = over.winner === this.me, draw = over.winner > 1; sound(won ? 'win' : 'lose');
    const why = typeof over.reason === 'number' ? STR.victory[over.reason] ?? '' : { surrender: won ? `${this.names[1 - this.me]} surrendered.` : 'You surrendered.', left: `${this.names[1 - this.me]} left.` }[over.reason] ?? '';
    const r = $('#result'); r.className = 'open ' + (draw ? '' : won ? 'won' : 'lost'); $('h2', r).textContent = draw ? 'Draw' : won ? 'You win' : 'You lose'; $('p', r).textContent = why; $('.summary', r)?.remove(); $('p', r).after(this.summary());
    $('#again').hidden = !this.replayable; $('#again').disabled = false; $('#again').textContent = 'Play again'; $('#again').onclick = () => { $('#again').disabled = true; $('#again').textContent = 'Waiting for the other player'; this.onAgain(); }; $('#leave').onclick = () => this.onLeave(); $('#look').onclick = () => r.classList.remove('open');
  }
  destroy() { this.dead = true; this.prompter.clear(); this.board.destroy(); }
}

// ---------------------------------------------------------------- the engine, for whoever hosts the duel
const CHAT = ['Hello!', 'Good luck!', 'Thinking…', 'Nice play!', 'Oops', 'Good game!'];
/** Show the quick chat buttons for an online duel. send(i) sends line i. */
function chatOn(view, send) {
  let last = 0; const box = $('#chat'); box.hidden = false;
  box.replaceChildren(...CHAT.map((t, i) => { const b = h('button', 'ghost', t); b.onclick = () => { if (Date.now() - last < 1500) return; last = Date.now(); send(i); view.log(`You: “${t}”`); }; return b; }));
}
class Engine {
  constructor(onUpdate) {
    this.n = 0; this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = ({ data: d }) => { if (d.t === 'update') { if (d.id === this.n) onUpdate(d.p, d.u); } else if (d.t === 'error') toast('The duel engine had a problem: ' + d.text); else if (d.t === 'log') console.warn('[engine]', d.text); else if (d.t === 'progress') { const s = $('#loadText'); if (s) s.textContent = `Getting the cards ready: ${d.done} of ${d.of}`; } };
    this.w.onerror = (e) => toast('The duel engine could not start. ' + (e.message ?? ''));
  }
  start(list) { this.n++; this.w.postMessage({ t: 'start', id: this.n, decks: list.map((d) => ({ main: d.main, extra: d.extra })), seed: [...crypto.getRandomValues(new Uint32Array(4))] }); }
  respond(p, r) { this.w.postMessage({ t: 'respond', p, r }); }
  surrender(p) { this.w.postMessage({ t: 'surrender', p }); }
  stop() { this.w.terminate(); }
}

let session = null;
function leave() { session?.close(); session = null; document.body.classList.remove('myturn'); $('#load').hidden = true; $('#zoom').classList.remove('open'); if (location.hash) history.replaceState(null, '', location.pathname + location.search); home(); }
async function coinToss(first, names, me) {
  const c = $('#coin'); c.classList.add('open'); $('#load').hidden = true; $('p', c).textContent = 'Who goes first?'; const coin = $('.coin', c); coin.className = 'coin'; void coin.offsetWidth; coin.classList.add(first === me ? 'heads' : 'tails'); sound('turn');
  await new Promise((r) => setTimeout(r, prefs.speed ? 1500 : 300)); $('p', c).textContent = first === me ? 'You go first' : `${names} goes first`; await new Promise((r) => setTimeout(r, prefs.speed ? 900 : 400)); c.classList.remove('open');
}

/** Host of a duel. The other seat is either the practice opponent or a friend over the network. Seat 0 always goes first. */
class HostSession {
  constructor({ myDeck, foeDeck, foeName, link }) { Object.assign(this, { myDeck, foeDeck, foeName, link }); this.engine = new Engine((p, u) => this.route(p, u)); this.first = Math.random() < 0.5; }
  async begin() {
    this.again = new Set(); this.view?.destroy(); $('#load').hidden = false; $('#loadText').textContent = 'Getting the cards ready';
    this.me = this.first ? 0 : 1; this.hold = []; this.last = null; this.over = false;
    const names = this.me === 0 ? [playerName(), this.foeName] : [this.foeName, playerName()], list = this.me === 0 ? [this.myDeck, this.foeDeck] : [this.foeDeck, this.myDeck];
    this.names = names; this.link?.send({ t: 'start', seat: 1 - this.me, names });
    if (!this.link) this.bot = new Bot(1 - this.me, DB);
    this.engine.start(list);
    await coinToss(0, this.foeName, this.me); if (this.closed) return;
    this.view = new DuelView(this.me, names, (r) => this.engine.respond(this.me, r), { onAgain: () => this.wantAgain('me'), onLeave: leave });
    this.view.surrender = () => this.engine.surrender(this.me); if (this.link) chatOn(this.view, (i) => this.link.send({ t: 'chat', i }));
    const held = this.hold; this.hold = null; held.forEach((u) => this.view.update(u));
  }
  route(p, u) {
    if (u.over) { this.over = true; this.first = u.over.winner === 1 - this.me; } // the loser of a duel goes first in the next one
    if (p === this.me) { if (this.hold) this.hold.push(u); else this.view.update(u); return; }
    if (this.link) { this.last = u; this.link.send({ t: 'update', u }); return; }
    this.bot.observe(u);
    if (u.prompt) { const think = u.prompt.type === MSG.SELECT_CHAIN || u.prompt.type === MSG.SELECT_PLACE ? 60 : 420; const n = this.engine.n, r = this.bot.answer(u.prompt, u.state); const go = () => { if (this.closed || n !== this.engine.n) return; if (this.hold || this.view?.busy && prefs.speed) { setTimeout(go, 120); return; } this.engine.respond(p, r); }; setTimeout(go, think * prefs.speed); }
  }
  message(m) {
    if (m.t === 'chat') { this.view?.chatFrom(this.foeName, m.i); return; }
    if (m.t === 'respond') this.engine.respond(1 - this.me, m.r); else if (m.t === 'surrender') this.engine.surrender(1 - this.me); else if (m.t === 'again') this.wantAgain('foe');
  }
  resume() { this.net(''); this.link.send({ t: 'start', seat: 1 - this.me, names: this.names, resume: true }); if (this.last) this.link.send({ t: 'update', u: { ...this.last, events: [] } }); }
  wantAgain(who) { this.again.add(who); if (!this.link || this.again.size === 2) this.begin(); else if (who === 'foe') toast(`${this.foeName} wants to play again`); }
  net(text) { $('#net').hidden = !text; $('#net').textContent = text; }
  close() { this.closed = true; this.engine.stop(); this.view?.destroy(); this.link?.close(); }
}

class GuestSession {
  constructor(link) { this.link = link; this.hold = null; }
  async message(m) {
    if (m.t === 'start') {
      this.view?.destroy(); this.hold = []; m.names[m.seat] = playerName(); this.names = m.names; this.me = m.seat;
      if (!m.resume) await coinToss(0, called(m.names[1 - m.seat]), m.seat); if (this.closed) return;
      this.view = new DuelView(m.seat, m.names, (r) => { if (!this.link.send({ t: 'respond', r })) toast('Not connected. Your choice will be asked again when you are back.'); }, { onAgain: () => this.link.send({ t: 'again' }), onLeave: leave });
      this.view.surrender = () => this.link.send({ t: 'surrender' }); chatOn(this.view, (i) => this.link.send({ t: 'chat', i }));
      const held = this.hold; this.hold = null; held.forEach((u) => this.view.update(u));
    } else if (m.t === 'update') { if (this.hold) this.hold.push(m.u); else this.view?.update(m.u); }
    else if (m.t === 'chat') this.view?.chatFrom(this.names[1 - this.me], m.i);
  }
  net(text) { $('#net').hidden = !text; $('#net').textContent = text; }
  close() { this.closed = true; this.view?.destroy(); this.link.close(); }
}

// ---------------------------------------------------------------- rooms
const cleanDeck = (d) => ({ name: String(d?.name ?? 'Deck').slice(0, 40), main: (d?.main ?? []).slice(0, 60).map(Number), extra: (d?.extra ?? []).slice(0, 15).map(Number) });
function deckReady(d) { const bad = d ? checkDeck(d, DB) : ['Choose a deck first.']; if (bad.length) toast(bad[0]); return !bad.length; }

async function openRoom() {
  const deck = decks.get(prefs.deck); if (!deckReady(deck)) return;
  const code = newCode(); show('room'); $('#roomTitle').textContent = 'Opening a room'; $('#roomCode').textContent = ''; $('#roomText').textContent = 'One moment.'; $('#copyLink').hidden = true; $('#startDuel').hidden = true;
  let link; try { link = await hostRoom(code); } catch (e) { toast(e.message); home(); return; }
  let token = null; session = { close: () => link.close() };
  link.on('ready', () => { $('#roomTitle').textContent = 'Your room is open'; $('#roomCode').textContent = code; $('#roomText').textContent = 'Send your friend the code or the link, and keep this page open.'; $('#copyLink').hidden = false; })
    .on('problem', (t) => { if (!session?.view) { $('#roomTitle').textContent = 'Something went wrong'; $('#roomText').textContent = t; } else toast(t); })
    .on('lost', () => { if (session?.view) { if (!session.over) session.net(`${session.foeName} lost the connection. The duel is paused until they come back.`); } else { $('#roomText').textContent = 'Your friend left. The room is still open.'; $('#startDuel').hidden = true; token = null; } })
    .on('message', (m) => {
      if (m.t === 'hello') {
        if (m.version !== VERSION) { link.send({ t: 'sorry', text: 'You have different versions. Both of you should reload the page.' }); return; }
        if (token && m.token === token && session?.view) { session.resume(); return; }
        if (token && m.token !== token) { link.send({ t: 'sorry', text: 'This room is full.' }); return; }
        const foeDeck = cleanDeck(m.deck), bad = checkDeck(foeDeck, DB); if (bad.length) { link.send({ t: 'sorry', text: 'Your deck can\'t be used: ' + bad[0] }); return; }
        token = m.token; const foeName = called(String(m.name ?? '').slice(0, 20)); link.send({ t: 'welcome', name: playerName() });
        $('#roomTitle').textContent = `${foeName} is here`; $('#roomText').textContent = `They're playing ${foeDeck.name}.`; const b = $('#startDuel'); b.hidden = false; b.focus();
        b.onclick = () => { b.hidden = true; session = new HostSession({ myDeck: deck, foeDeck, foeName, link }); session.begin(); }; sound('turn');
      } else if (session?.message) session.message(m);
    });
  $('#copyLink').onclick = async () => { const url = `${location.origin}${location.pathname}#join=${code}`; try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { prompt('Copy this link', url); } };
}

async function enterRoom(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (code.length !== 6) { toast('A room code has 6 letters and numbers.'); return; }
  const deck = decks.get(prefs.deck); if (!deckReady(deck)) return;
  let token = sessionStorage.getItem('duel.token'); if (!token) { token = newCode() + newCode(); sessionStorage.setItem('duel.token', token); }
  show('room'); $('#roomTitle').textContent = 'Joining'; $('#roomCode').textContent = code; $('#roomText').textContent = 'Looking for the room.'; $('#copyLink').hidden = true; $('#startDuel').hidden = true;
  let link, tries = 0; try { link = await joinRoom(code); } catch (e) { toast(e.message); home(); return; }
  const s = new GuestSession(link); session = s;
  link.on('joined', () => { tries = 0; s.net(''); link.send({ t: 'hello', version: VERSION, token, name: playerName(), deck: { name: deck.name, main: deck.main, extra: deck.extra } }); })
    .on('message', (m) => { if (m.t === 'welcome') { $('#roomTitle').textContent = m.name && m.name !== 'Player' ? `You're in ${String(m.name).slice(0, 20)}'s room` : "You're in the room"; $('#roomText').textContent = 'Waiting for them to start the duel.'; } else if (m.t === 'sorry' || m.t === 'full') { $('#roomTitle').textContent = "You can't join"; $('#roomText').textContent = m.text ?? 'This room is full.'; } else s.message(m); })
    .on('problem', (t) => { if (s.view && tries < 40) { tries++; setTimeout(() => !s.closed && link.redial(), 3000); } else { $('#roomTitle').textContent = 'Something went wrong'; $('#roomText').textContent = t; } })
    .on('lost', () => { if (s.view) { s.net('Connection lost. Trying to get back in.'); setTimeout(() => !s.closed && link.redial(), 1500); } else { $('#roomTitle').textContent = 'The room closed'; $('#roomText').textContent = 'Ask your friend to open a new one.'; } });
}

function practice() {
  const deck = decks.get(prefs.deck), foe = decks.get(prefs.foeDeck) ?? [...decks.values()][0]; if (!deckReady(deck) || !deckReady(foe)) return;
  session = new HostSession({ myDeck: deck, foeDeck: foe, foeName: 'Practice bot' }); session.begin();
}

// ---------------------------------------------------------------- home and decks
const cover = (d) => d.main.find((c) => c >= 912000300 && c < 912000400) ? 912000301 : d.main.find((c) => c >= 912000200 && c < 912000300) ? 912000208 : d.main.find((c) => c >= 912000100 && c < 912000200) ? 912000111 : d.main.find((c) => c >= 912000000 && c < 912000100) ? 912000007 : d.main.find((c) => DB.get(c)?.[F.TYPE] & 1 && (DB.get(c)[F.LEVEL] & 0xff) >= 7) ?? d.main[0] ?? d.extra[0];
function deckCard(d, chosen, onclick) { const b = h('button', 'deck' + (chosen ? ' chosen' : '')); b.setAttribute('aria-pressed', chosen); const a = h('div', 'cover'); artFor(cover(d)).then((u) => { if (u) a.style.backgroundImage = `url("${u}")`; }); b.append(a, h('b', '', d.name), h('span', '', d.about || `${d.main.length} cards, ${d.extra.length} in the Extra Deck`)); b.onclick = onclick; return b; }
function home() {
  show('home'); $('#name').value = prefs.name;
  $('#decks').replaceChildren(...[...decks.values()].map((d) => deckCard(d, d.id === prefs.deck, () => { prefs.deck = d.id; savePrefs(); sound('click'); home(); })));
  const s = $('#foeDeck'); s.replaceChildren(...[...decks.values()].map((d) => { const o = h('option', '', d.name); o.value = d.id; o.selected = d.id === prefs.foeDeck; return o; }));
}
const saveDecks = () => store.set('decks', [...decks.values()].filter((d) => d.own).map(({ id, name, main, extra }) => ({ id, name, main, extra })));

let edit = null;
function openEditor(d) { edit = d.own ? { ...d, main: [...d.main], extra: [...d.extra] } : { ...d, id: 'own-' + Date.now(), name: d.name + ' (copy)', about: '', own: true, main: [...d.main], extra: [...d.extra] }; show('editor'); $('#deckName').value = edit.name; $('#deleteDeck').hidden = !decks.get(edit.id); $('#find').value = ''; drawResults(); drawDeck(); }
const order = (code) => { const c = DB.get(code), f = c ? ['normal', 'effect', 'ritual', 'fusion', 'synchro', 'xyz', 'link', 'spell', 'trap'].indexOf(frameOf(c)) : 99; return [f, c?.[F.NAME] ?? '']; };
const sortCards = (l) => l.sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1].localeCompare(y[1]); });
function cardTile(code, onclick, title) { const t = h('button', 'tile'); t.append(face(code)); t.onmouseenter = t.onfocus = () => look2(code); t.onclick = onclick; t.oncontextmenu = (e) => { e.preventDefault(); zoom(code); }; t.setAttribute('aria-label', title); return t; }
function look2(code) { looking = code; $('#editInfo').innerHTML = infoHTML(code); const p = $('#editPic'); if (p.dataset.code !== String(code)) { p.dataset.code = code; p.replaceChildren(face(code, 'full')); p.onclick = () => zoom(code); } }
function drawDeck() {
  for (const [id, key] of [['#mainCards', 'main'], ['#extraCards', 'extra']]) { sortCards(edit[key]); $(id).replaceChildren(...edit[key].map((c, i) => cardTile(c, () => { edit[key].splice(i, 1); sound('click'); drawDeck(); }, `Remove ${cardName(c)}`))); }
  $('#mainCount').textContent = `Main Deck: ${edit.main.length}`; $('#extraCount').textContent = `Extra Deck: ${edit.extra.length}`; const bad = checkDeck(edit, DB); $('#deckCheck').textContent = bad[0] ?? 'Ready to play'; $('#deckCheck').classList.toggle('bad', !!bad.length);
}
function addCard(code) { const list = DB.get(code)[F.TYPE] & EXTRA_TYPES ? edit.extra : edit.main; if (list.filter((c) => baseCode(c, DB) === baseCode(code, DB)).length >= 3) { toast('You already have 3 copies.'); return; } if (list === edit.extra ? list.length >= 15 : list.length >= 60) { toast('That part of the deck is full.'); return; } list.push(code); sound('place'); drawDeck(); }
function drawResults() { const q = $('#find').value, found = q.trim() ? search(q, { filter: (c) => !(c[F.TYPE] & TYPE.TOKEN) }) : [...DB.values()].filter((c) => c[F.CODE] >= 912000000 && c[F.CODE] < 913000000 && !(c[F.TYPE] & TYPE.TOKEN)); $('#results').replaceChildren(...found.map((c) => cardTile(c[F.CODE], () => addCard(c[F.CODE]), `Add ${c[F.NAME]}`))); if (!found.length) $('#results').append(h('p', 'sub', 'No cards match.')); }
function readYdk(text, name) {
  const d = { main: [], extra: [] }; let part = 'main', missing = 0, side = 0;
  for (const raw of text.split(/\r?\n/)) { const l = raw.trim(); if (/^#main/i.test(l)) part = 'main'; else if (/^#extra/i.test(l)) part = 'extra'; else if (/^!side/i.test(l)) part = 'side'; else if (/^\d+$/.test(l)) { const c = baseCode(Number(l), DB); if (part === 'side') side++; else if (!DB.has(c)) missing++; else d[DB.get(c)[F.TYPE] & EXTRA_TYPES ? 'extra' : 'main'].push(c); } }
  if (!d.main.length && !d.extra.length) { toast('No cards were found in that. A YDK file lists card numbers, one per line.'); return; }
  openEditor({ id: 'own-' + Date.now(), name: name || 'Imported deck', own: true, ...d }); if (missing) toast(`${missing} card${missing > 1 ? 's' : ''} in that deck ${missing > 1 ? "aren't" : "isn't"} in the simulator yet.`); else if (side) toast('The Side Deck was left out. Duels here are single games.');
}

// ---------------------------------------------------------------- start
function wire() {
  $('#name').oninput = (e) => { prefs.name = e.target.value; savePrefs(); };
  $('#host').onclick = () => { phoneFull(); openRoom(); }; $('#joinForm').onsubmit = (e) => { e.preventDefault(); phoneFull(); enterRoom($('#code').value); }; $('#practice').onclick = () => { phoneFull(); practice(); }; $('#foeDeck').onchange = (e) => { prefs.foeDeck = e.target.value; savePrefs(); };
  $('#roomBack').onclick = leave; $('#editDeck').onclick = () => openEditor(decks.get(prefs.deck)); $('#newDeck').onclick = () => openEditor({ id: 'own-' + Date.now(), name: 'New deck', own: true, main: [], extra: [] });
  $('#importDeck').onclick = () => $('#ydk').click(); $('#ydk').onchange = async (e) => { const f = e.target.files[0]; if (f) readYdk(await f.text(), f.name.replace(/\.ydk$/i, '')); e.target.value = ''; };
  let t; $('#find').oninput = () => { clearTimeout(t); t = setTimeout(drawResults, 140); }; $('#editBack').onclick = home;
  $('#saveDeck').onclick = () => { edit.name = $('#deckName').value.trim().slice(0, 40) || 'My deck'; decks.set(edit.id, edit); prefs.deck = edit.id; savePrefs(); saveDecks(); toast('Deck saved'); home(); };
  $('#deleteDeck').onclick = () => { if (confirm(`Delete "${edit.name}"? This can't be undone.`)) { decks.delete(edit.id); if (prefs.deck === edit.id) prefs.deck = 'agniranga'; savePrefs(); saveDecks(); home(); } };
  $('#exportDeck').onclick = () => { const a = h('a'); a.href = URL.createObjectURL(new Blob([`#main\n${edit.main.join('\n')}\n#extra\n${edit.extra.join('\n')}\n!side\n`], { type: 'text/plain' })); a.download = ($('#deckName').value || 'deck').replace(/[^\w -]/g, '') + '.ydk'; a.click(); };
  $('#infoPic').onclick = () => zoom(looking, null); $('#info').onclick = () => zoom(looking, null); for (const [id, d] of [['#smaller', -2], ['#bigger', 2]]) $(id).onclick = () => setText(prefs.text + d);
  $('#surrender').onclick = () => { if ($('#result').classList.contains('won') || $('#result').classList.contains('lost')) { leave(); return; } if (confirm('Give up this duel?')) session?.view?.surrender(); };
  $('#respond').onchange = (e) => { prefs.auto = e.target.value; savePrefs(); if (session?.view) session.view.prompter.mode = prefs.auto; }; $('#respond').value = prefs.auto;
  const bind = (id, key, conv, fn) => { const e = $(id); if (e.type === 'checkbox') e.checked = prefs[key]; else e.value = prefs[key]; e.onchange = () => { prefs[key] = conv(e); savePrefs(); fn?.(); }; };
  bind('#speed', 'speed', (e) => Number(e.value)); bind('#volume', 'volume', (e) => Number(e.value), () => { setVolume(prefs.volume); sound('activate'); }); bind('#art', 'art', (e) => e.checked, () => { setOfficialArt(prefs.art); forgetFaces(); toast('This applies to cards drawn from now on.'); }); bind('#lethal', 'lethal', (e) => e.value, () => { if (session?.view) session.view.prompter.lethal = prefs.lethal; }); bind('#warnAttack', 'warnAttack', (e) => e.checked, () => { if (session?.view) session.view.prompter.warnAttack = prefs.warnAttack; }); bind('#autoPlace', 'place', (e) => e.checked, () => { if (session?.view) session.view.prompter.autoPlace = prefs.place; });
  $('#howto').onclick = () => $('#guide').showModal(); $('#closeGuide').onclick = () => $('#guide').close(); if (!store.get('seenGuide', false)) { store.set('seenGuide', true); setTimeout(() => $('#guide').showModal(), 400); }
  for (const b of document.querySelectorAll('[data-settings]')) b.onclick = () => $('#settings').showModal(); $('#closeSettings').onclick = () => $('#settings').close();
  $('#skip').onclick = skipAnimations; $('#keys').onclick = () => $('#keyhelp').showModal(); $('#closeKeys').onclick = () => $('#keyhelp').close();
  $('#fullscreen').onclick = () => fullScreen(!document.fullscreenElement); $('#fullscreen').hidden = !document.documentElement.requestFullscreen;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeZoom(); session?.view?.prompter.closeMenu(); }
    if (e.target.matches('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'z' && looking) { if ($('#zoom').classList.contains('open')) closeZoom(); else zoom(looking); return; }
    if (k === '?') { $('#keyhelp').showModal(); return; }
    const v = session?.view; if (!v || $('#duel').hidden) return;
    const phase = { b: '#toBattle', m: '#toMain2', e: '#toEnd' }[k];
    if (phase) { const b = $(phase); if (!b.disabled) b.click(); return; }
    if (k === 's') { skipAnimations(); return; }
    if ((k === ' ' || k === 'Enter') && e.target.closest('button')) return;
    if (v.prompter.key(k)) e.preventDefault();
  });
  addEventListener('click', (e) => { if (!e.target.closest('#menu,.card,.pile,.tile')) session?.view?.prompter.closeMenu(); });
  addEventListener('beforeunload', (e) => { if (session?.view && !$('#result').classList.contains('open')) e.preventDefault(); });
  addEventListener('hashchange', fromLink);
}
function fromLink() { const m = /join=([A-Za-z0-9]{6})/.exec(location.hash); if (m) { $('#code').value = m[1].toUpperCase(); $('#joinHint').hidden = false; $('#host').classList.remove('main', 'big'); $('#host').textContent = 'Open my own room instead'; $('#joinForm').after($('#host')); $('#code').closest('form').scrollIntoView({ block: 'center' }); } }

try {
  setText(prefs.text); setVolume(prefs.volume); setOfficialArt(prefs.art);
  const list = fetch('decks/index.json').then((r) => r.json()).then((ids) => Promise.all(ids.map((id) => fetch(`decks/${id}.json`).then((r) => r.json()).then((d) => ({ id, ...d })))));
  const [built] = await Promise.all([list, loadData()]);
  for (const d of built) decks.set(d.id, d); for (const d of store.get('decks', [])) decks.set(d.id, { ...d, own: true });
  if (!decks.has(prefs.deck)) prefs.deck = built[0].id; wire(); home(); fromLink(); $('#boot').remove();
} catch (e) { $('#boot p').textContent = "The simulator couldn't load. " + e.message; console.error(e); }
export { LOC, sys };
