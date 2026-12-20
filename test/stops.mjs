// How many times can this end board stop the opponent on their turn? Each Pawn can only be spent once.
import { F } from '../js/const.js';
const A = 'Agniranga ';
export function score(s, { cards, name, blank = 'Dark Magician' }) {
  const me = s.players[0], foe = s.players[1], n = (z) => z.filter(Boolean).map((c) => name(c.code));
  const m = n(me.mzone), st = n(me.szone), h = n(me.hand), has = (x) => h.includes(A + x) || st.includes(A + x), raja = st.includes(A + 'Raja');
  const ours = (z) => z.filter((c) => c && c.owner === 0 && name(c.code).startsWith(A + 'Pawn')).length;
  const back = ours(foe.szone), front = ours(foe.mzone) + (h.includes(A + 'Pawn Soot') ? 1 : 0); // Soot jumps in from the hand on their turn
  let home = m.filter((x) => x.startsWith(A + 'Pawn')).length, theirs = front + back;
  let gate = back + (raja && ours(foe.mzone) ? 1 : 0); // Raja moves one into the back row in their Standby Phase
  const why = [];
  const K = 'Halcyon ', mine = m.filter((x) => x.startsWith(K));
  if (m.includes(K + 'Paladin Aster')) why.push('Aster negate');
  if (m.includes(K + 'Sovereign Solstice')) why.push('Solstice negates a Summon');
  if (m.includes(K + 'Warden Corona')) why.push('Corona bounce');
  if (m.includes(K + 'Knight Eclipse')) why.push('Eclipse banish');
  if (h.includes(K + 'Rally') || st.includes(K + 'Rally')) why.push('Rally');
  if ((h.includes(K + 'Oath') || st.includes(K + 'Oath')) && m.filter(Boolean).length < 5) why.push('Oath makes an Xyz on their turn');
  if (h.includes(K + 'Sentinel') && mine.length) why.push('Sentinel makes an Xyz on their turn');
  if (m.includes(A + 'Airavata')) why.push('Airavata negate');
  if (m.includes(A + 'Mantri') && ours(foe.mzone)) why.push('Mantri drops a Pawn and captures');
  if (m.includes(A + 'Maharani')) why.push('Maharani equip');
  if (m.includes('Infernoble Knight Emperor Charles')) why.push(m.includes(A + 'Maharani') ? 'Charles destroys when Maharani equips' : 'Charles destroys in the End Phase');
  if (has('Gambit') && home) { why.push('Gambit'); home--; } else if (has('Gambit') && theirs > 1) { why.push('Gambit'); theirs--; } // keeps the last Pawn for something else
  const gambitLeft = has('Gambit') && !why.includes('Gambit');
  const spend = (w, gateOnly) => { if (theirs < 1 || (gateOnly && gate < 1)) return; why.push(w); theirs--; gate = Math.min(gate, theirs); };
  if (raja) spend('Raja promotes when they Summon', true);
  if (has('Promotion')) spend('Promotion', true);
  const handPawns = h.filter((x) => x.startsWith(A + 'Pawn') && x !== A + 'Pawn Soot').length; // v4: Maharani can pay from the hand
  if (m.includes(A + 'Maharani')) { if (theirs > 0) spend('Maharani negate'); else if (handPawns) why.push('Maharani negate (Pawn from hand)'); }
  if (gambitLeft) spend('Gambit');
  if (m.includes('Snake-Eyes Flamberge Dragon') && [...me.szone, ...foe.szone].some((c) => c && c.owner === 0 && cards.get(c.code)[F.TYPE] & 1)) why.push('Flamberge Summons back');
  const stops = why.length, extra = m.includes('Infernoble Knight Captain Roland') ? 0.3 : 0; // Roland finds Rani for later
  return { v: stops + extra + m.length * 0.04 + h.filter((x) => x !== blank).length * 0.1 + back * 0.1, stops, why, m, st, h, foe: [...n(foe.mzone).map((x) => x + ' (their Monster Zone)'), ...n(foe.szone).map((x) => x + ' (their back row)')] };
}
