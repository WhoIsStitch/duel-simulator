// Connects two browsers directly to each other. PeerJS's free public server only introduces them; the duel itself doesn't pass through it.
const PREFIX = 'agniranga-duel-v1-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % LETTERS.length]).join('');

let loading;
function peerLib() {
  loading ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'engine/peerjs.min.js'; s.onload = () => ok(window.Peer); s.onerror = () => no(new Error('The online part could not be loaded.')); document.head.append(s); });
  return loading;
}
const FRIENDLY = {
  'peer-unavailable': "No room with that code is open. Check the code, and that your friend's page is still open.",
  'unavailable-id': 'That room code is already in use. Make a new room.',
  network: "Can't reach the matchmaking server. Check your internet connection.", 'server-error': "The matchmaking server isn't answering. Try again in a minute.",
  'browser-incompatible': "This browser can't do direct connections.", webrtc: 'The direct connection failed. A strict firewall or VPN can cause this.',
};

class Link extends EventTarget {
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  on(type, fn) { this.addEventListener(type, (e) => fn(e.detail)); return this; }
  attach(conn) {
    this.conn = conn;
    // Sent as text through PeerJS's default channel, which splits long messages. Its "json" channel refuses anything over 16 KB.
    conn.on('data', (d) => { let m; try { m = JSON.parse(d, (k, v) => (typeof v === 'string' ? v.replace(/[<>]/g, '') : v)); /* nothing from the other player can become page code */ } catch { return; } if (m.t === 'ping') return; if (conn === this.conn) this.emit('message', m); });
    conn.on('close', () => { if (conn === this.conn) { this.conn = null; this.emit('lost'); } });
    conn.on('error', () => {});
    conn.on('iceStateChanged', (s) => { if (s === 'disconnected' || s === 'failed') { if (conn === this.conn) { this.conn = null; this.emit('lost'); } } });
    clearInterval(this.beat); this.beat = setInterval(() => this.send({ t: 'ping' }), 10000);
  }
  send(m) { if (this.conn?.open) { this.conn.send(JSON.stringify(m)); return true; } return false; }
  close() { clearInterval(this.beat); const c = this.conn; this.conn = null; c?.close(); this.peer?.destroy(); }
  fail(e) { this.emit('problem', FRIENDLY[e.type] ?? 'The connection failed: ' + (e.message ?? e.type)); }
}

/** Open a room. Emits ready, joined, message, lost, problem. */
export async function hostRoom(code) {
  const Peer = await peerLib(), link = new Link();
  link.peer = new Peer(PREFIX + code);
  link.peer.on('open', () => link.emit('ready', code));
  link.peer.on('error', (e) => link.fail(e));
  link.peer.on('disconnected', () => { if (!link.peer.destroyed) setTimeout(() => !link.peer.destroyed && link.peer.reconnect(), 1500); });
  link.peer.on('connection', (conn) => conn.on('open', () => {
    if (link.conn?.open) { conn.send(JSON.stringify({ t: 'full' })); setTimeout(() => conn.close(), 500); return; }
    link.attach(conn); link.emit('joined');
  }));
  return link;
}

/** Join a room. Emits joined, message, lost, problem. Keeps trying to get back in if the connection drops. */
export async function joinRoom(code) {
  const Peer = await peerLib(), link = new Link();
  link.peer = new Peer();
  const dial = () => {
    if (link.peer.destroyed) return;
    const conn = link.peer.connect(PREFIX + code, { reliable: true });
    const timer = setTimeout(() => { if (!conn.open) link.emit('problem', "The room was found but the direct connection didn't open. A strict firewall or VPN can cause this."); }, 20000);
    conn.on('open', () => { clearTimeout(timer); link.attach(conn); link.emit('joined'); });
  };
  link.redial = dial;
  link.peer.on('open', dial);
  link.peer.on('error', (e) => link.fail(e));
  return link;
}
