// Numbers used by the rules engine (ygopro-core). Kept in one place so nothing else needs to know them.
export const LOC = { DECK: 1, HAND: 2, MZONE: 4, SZONE: 8, GRAVE: 16, REMOVED: 32, EXTRA: 64, OVERLAY: 128 };
export const POS = { FACEUP_ATTACK: 1, FACEDOWN_ATTACK: 2, FACEUP_DEFENSE: 4, FACEDOWN_DEFENSE: 8, FACEUP: 5, FACEDOWN: 10, ATTACK: 3, DEFENSE: 12 };
export const TYPE = {
  MONSTER: 1, SPELL: 2, TRAP: 4, NORMAL: 0x10, EFFECT: 0x20, FUSION: 0x40, RITUAL: 0x80, TRAPMONSTER: 0x100, SPIRIT: 0x200,
  UNION: 0x400, GEMINI: 0x800, TUNER: 0x1000, SYNCHRO: 0x2000, TOKEN: 0x4000, QUICKPLAY: 0x10000, CONTINUOUS: 0x20000,
  EQUIP: 0x40000, FIELD: 0x80000, COUNTER: 0x100000, FLIP: 0x200000, TOON: 0x400000, XYZ: 0x800000, PENDULUM: 0x1000000, LINK: 0x4000000,
};
export const EXTRA_TYPES = TYPE.FUSION | TYPE.SYNCHRO | TYPE.XYZ | TYPE.LINK;

export const MSG = {
  RETRY: 1, HINT: 2, WAITING: 3, START: 4, WIN: 5, UPDATE_DATA: 6, UPDATE_CARD: 7,
  SELECT_BATTLECMD: 10, SELECT_IDLECMD: 11, SELECT_EFFECTYN: 12, SELECT_YESNO: 13, SELECT_OPTION: 14, SELECT_CARD: 15,
  SELECT_CHAIN: 16, SELECT_PLACE: 18, SELECT_POSITION: 19, SELECT_TRIBUTE: 20, SORT_CHAIN: 21, SELECT_COUNTER: 22,
  SELECT_SUM: 23, SELECT_DISFIELD: 24, SORT_CARD: 25, SELECT_UNSELECT_CARD: 26,
  CONFIRM_DECKTOP: 30, CONFIRM_CARDS: 31, SHUFFLE_DECK: 32, SHUFFLE_HAND: 33, SWAP_GRAVE_DECK: 35, SHUFFLE_SET_CARD: 36,
  REVERSE_DECK: 37, DECK_TOP: 38, SHUFFLE_EXTRA: 39, NEW_TURN: 40, NEW_PHASE: 41, CONFIRM_EXTRATOP: 42,
  MOVE: 50, POS_CHANGE: 53, SET: 54, SWAP: 55, FIELD_DISABLED: 56, SUMMONING: 60, SUMMONED: 61, SPSUMMONING: 62, SPSUMMONED: 63,
  FLIPSUMMONING: 64, FLIPSUMMONED: 65, CHAINING: 70, CHAINED: 71, CHAIN_SOLVING: 72, CHAIN_SOLVED: 73, CHAIN_END: 74,
  CHAIN_NEGATED: 75, CHAIN_DISABLED: 76, CARD_SELECTED: 80, RANDOM_SELECTED: 81, BECOME_TARGET: 83, DRAW: 90, DAMAGE: 91,
  RECOVER: 92, EQUIP: 93, LPUPDATE: 94, CARD_TARGET: 96, CANCEL_TARGET: 97, PAY_LPCOST: 100, ADD_COUNTER: 101,
  REMOVE_COUNTER: 102, ATTACK: 110, BATTLE: 111, ATTACK_DISABLED: 112, DAMAGE_STEP_START: 113, DAMAGE_STEP_END: 114,
  MISSED_EFFECT: 120, TOSS_COIN: 130, TOSS_DICE: 131, ROCK_PAPER_SCISSORS: 132, HAND_RES: 133, ANNOUNCE_RACE: 140,
  ANNOUNCE_ATTRIB: 141, ANNOUNCE_CARD: 142, ANNOUNCE_NUMBER: 143, CARD_HINT: 160, PLAYER_HINT: 165,
};
export const PROMPTS = new Set([10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 132, 140, 141, 142, 143]);

// Reply types understood by ocgcore-wasm
export const RES = {
  BATTLECMD: 0, IDLECMD: 1, EFFECTYN: 2, YESNO: 3, OPTION: 4, CARD: 5, UNSELECT: 7, CHAIN: 8, DISFIELD: 9, PLACE: 10,
  POSITION: 11, TRIBUTE: 12, COUNTER: 13, SUM: 14, SORT: 15, RACE: 16, ATTRIB: 17, ANNOUNCE_CARD: 18, NUMBER: 19, RPS: 20,
};
export const IDLE = { SUMMON: 0, SPSUMMON: 1, POS: 2, MSET: 3, SSET: 4, ACTIVATE: 5, TO_BP: 6, TO_EP: 7 };
export const BATTLE = { CHAIN: 0, ATTACK: 1, TO_M2: 2, TO_EP: 3 };
export const PHASE_NAMES = { 1: 'Draw Phase', 2: 'Standby Phase', 4: 'Main Phase 1', 8: 'Battle Phase', 16: 'Battle Step', 32: 'Damage Step', 64: 'Damage Calculation', 128: 'Battle Phase', 256: 'Main Phase 2', 512: 'End Phase' };

// Field order inside one entry of data/cards.json
export const F = { CODE: 0, ALIAS: 1, SETS: 2, TYPE: 3, ATK: 4, DEF: 5, LEVEL: 6, RACE: 7, ATTR: 8, NAME: 9, DESC: 10, STRS: 11 };

// Which places are free in a SELECT_PLACE mask. The low 16 bits are the choosing player's side.
export function freePlaces(mask, player) {
  const out = [];
  for (let side = 0; side < 2; side++) {
    const half = side === 0 ? mask & 0xffff : mask >>> 16;
    for (let s = 0; s < 7; s++) if (!(half & (1 << s))) out.push({ player: side === 0 ? player : 1 - player, location: LOC.MZONE, sequence: s });
    for (let s = 0; s < 8; s++) if (!(half & (1 << (s + 8)))) out.push({ player: side === 0 ? player : 1 - player, location: LOC.SZONE, sequence: s });
  }
  return out;
}

// Can the chosen cards add up to the total a SELECT_SUM asks for? Each card may count as one of two values.
export function sumOk(p, chosen) {
  const cards = [...p.selects_must, ...chosen.map((i) => p.selects[i])];
  const vals = cards.map((c) => { const a = c.amount & 0xffff, b = c.amount >>> 16; return b ? [a, b] : [a]; });
  const n = chosen.length;
  if (p.select_max === 0) {
    if (n < p.min || (p.max && n > p.max)) return false;
    let sums = new Set([0]);
    for (const v of vals) { const next = new Set(); for (const s of sums) for (const x of v) next.add(s + x); sums = next; }
    return sums.has(p.amount);
  }
  // "total or more", with no unnecessary card
  let total = 0, least = Infinity;
  for (const v of vals) { const m = Math.max(...v); total += m; least = Math.min(least, m); }
  return n > 0 && total >= p.amount && total - least < p.amount;
}

// Alternate artworks share their original's rules, so duels always use the original card.
export function baseCode(code, cards) { const a = cards.get(code)?.[F.ALIAS]; return a && Math.abs(a - code) < 20 && cards.has(a) ? a : code; }

// "Declare a card name" comes with a little program describing which cards are allowed (a list of 64-bit numbers as text).
export function announceFilter(opcodes) {
  const ops = opcodes.map((o) => BigInt(o));
  const BASE = 0x4000000000000000n;
  return (c) => {
    const type = BigInt(c[F.TYPE]), st = []; let alias = false, token = false;
    const two = (f) => { if (st.length >= 2) { const b = st.pop(), a = st.pop(); st.push(f(a, b)); } };
    const one = (f) => { if (st.length) st.push(f(st.pop())); };
    const yes = (b) => (b ? 1n : 0n);
    const inSet = (want) => c[F.SETS].some((s) => { const v = Number(want); return (s & 0xfff) === (v & 0xfff) && (s & v) === v; });
    for (const op of ops) {
      if (op < BASE) { st.push(op); continue; }
      switch (Number((op - BASE) >> 32n)) {
        case 0: two((a, b) => a + b); break; case 1: two((a, b) => a - b); break; case 2: two((a, b) => a * b); break; case 3: two((a, b) => (b ? a / b : 0n)); break;
        case 4: two((a, b) => yes(a && b)); break; case 5: two((a, b) => yes(a || b)); break; case 6: one((a) => -a); break; case 7: one((a) => yes(!a)); break;
        case 8: two((a, b) => a & b); break; case 9: two((a, b) => a | b); break; case 0x10: one((a) => ~a); break; case 0x11: two((a, b) => a ^ b); break;
        case 0x12: two((a, b) => a << b); break; case 0x13: two((a, b) => a >> b); break; case 0x14: alias = true; break; case 0x15: token = true; break;
        case 0x100: one((a) => yes(a === BigInt(c[F.CODE]))); break; case 0x101: one((a) => yes(inSet(a))); break; case 0x102: one((a) => yes(type & a)); break;
        case 0x103: one((a) => yes(BigInt(c[F.RACE]) & a)); break; case 0x104: one((a) => yes(BigInt(c[F.ATTR]) & a)); break;
        case 0x105: st.push(BigInt(c[F.CODE])); break; case 0x106: st.push(BigInt(c[F.SETS][0] ?? 0)); break; case 0x107: st.push(type); break;
        case 0x108: st.push(BigInt(c[F.RACE])); break; case 0x109: st.push(BigInt(c[F.ATTR])); break;
        default: return false;
      }
    }
    return st.length === 1 && st[0] !== 0n && (alias || !c[F.ALIAS]) && (token || !(c[F.TYPE] & TYPE.TOKEN));
  };
}
