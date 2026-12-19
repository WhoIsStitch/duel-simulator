// Made by tools/build_card_look.py from the Card Maker. Change the Card Maker, not this file.
// Card Maker: draws Yu-Gi-Oh! style cards on a canvas.
// Layout numbers come from the "Yugioh: Cross Dimension" Godot project
// (data/card_layouts/*.json and the *CardTemplate.tscn scenes). Godot places
// nodes relative to the card's centre, so every position is offset by (414, 600).

const W = 828, H = 1200, OX = 414, OY = 600;

const FRAMES = {
  effect:  { label: 'Effect Monster',  monster: true,  summon: '' },
  normal:  { label: 'Normal Monster',  monster: true,  summon: '' },
  ritual:  { label: 'Ritual Monster',  monster: true,  summon: 'Ritual' },
  fusion:  { label: 'Fusion Monster',  monster: true,  summon: 'Fusion' },
  synchro: { label: 'Synchro Monster', monster: true,  summon: 'Synchro' },
  xyz:     { label: 'Xyz Monster',     monster: true,  summon: 'Xyz' },
  link:    { label: 'Link Monster',    monster: true,  summon: 'Link' },
  token:   { label: 'Token',           monster: true,  summon: '' },
  spell:   { label: 'Spell',           monster: false },
  trap:    { label: 'Trap',            monster: false },
};
const ATTR_CELL = { WIND: [0, 0], WATER: [1, 0], EARTH: [2, 0], FIRE: [0, 1], DARK: [1, 1], LIGHT: [2, 1], DIVINE: [0, 2], SPELL: [1, 2], TRAP: [2, 2] };
const SPELL_ICON = { 'Continuous': 'spell_continuous', 'Equip': 'spell_equip', 'Field': 'spell_field', 'Quick-Play': 'spell_quickplay', 'Ritual': 'spell_ritual' };
const TRAP_ICON = { 'Continuous': 'trap_continuous', 'Counter': 'trap_counter' };
const LINK_FILE = { top_left: 'TopLeft', top: 'MiddleTop', top_right: 'TopRight', left: 'MiddleLeft', right: 'MiddleRight', bottom_left: 'BottomLeft', bottom: 'MiddleBottom', bottom_right: 'BottonRight' };
const ABILITIES = ['Flip', 'Gemini', 'Spirit', 'Toon', 'Union', 'Tuner', 'Effect'];
const RACES = ['Aqua', 'Beast', 'Beast-Warrior', 'Creator God', 'Cyberse', 'Dinosaur', 'Divine-Beast', 'Dragon', 'Fairy', 'Fiend', 'Fish', 'Illusion', 'Insect', 'Machine', 'Plant', 'Psychic', 'Pyro', 'Reptile', 'Rock', 'Sea Serpent', 'Spellcaster', 'Thunder', 'Warrior', 'Winged Beast', 'Wyrm', 'Zombie'];

// Layout boxes, already converted to canvas pixels.
const ART = { x: OX - 313, y: OY - 68 - 313, size: 626 };
const ATTR = { cx: OX + 316, cy: OY - 506, size: 200 * 0.395 };
const STARS = { rightX: OX + 278, leftX: OX - 278, y: OY - 431, spacing: 51.5, size: 47.4 * 0.9 };
const NAME = { x: OX - 350, y: OY - 545, h: 77, maxSize: 81, minSize: 42, gap: 8 };
const STYPE = { right: OX + 323, y: OY - 454, h: 46, size: 37, icon: 1254 * 0.03 };
// The text box's parchment runs x 64-765, y 902-1126. Godot's positions sat 1-4px from its border,
// so everything inside the box is inset by about 12px.
const TYPELINE = { x: 76, y: 908, h: 36, size: 27 };
const TEXT_MONSTER = { x: 76, y: 945, w: 677, h: 122 };
// The Godot layout only used the top 150px of the Spell/Trap text box; the box itself runs to y=1126.
const TEXT_SPELL = { x: 76, y: 914, w: 677, h: 200 };
const TEXT_SIZE = { max: 32, min: 11 };
const RULE = { x: 76, y: 1074, w: 677, h: 3 };
const STATS = { right: 753, y: 1078, h: 44, size: 43 };
const LINK_ATK = { right: OX + 210 };
const LINK_RATING = { right: 753, y: 1079, h: 42, size: 31 };
const DARK_TEXT = 'rgb(23,18,13)';
const NAME_DARK = 'rgb(5,4,3)';

// ---------- assets ----------
const imageCache = new Map();
function loadImage(src) {
  if (!imageCache.has(src)) {
    imageCache.set(src, new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load ' + src.slice(0, 60)));
      img.src = src;
    }));
  }
  return imageCache.get(src);
}

async function loadFonts() {
  const fonts = [
    ['YGOName', 'assets/card/fonts/name.ttf'],
    ['YGOEffect', 'assets/card/fonts/effect.ttf'],
    ['YGOType', 'assets/card/fonts/type.ttf'],
    ['YGOFlavor', 'assets/card/fonts/flavor.ttf'],
  ];
  await Promise.all(fonts.map(async ([family, url]) => {
    // The card fonts stay on this computer (they aren't ours to share), so the online copy falls back to ordinary ones.
    try { const face = new FontFace(family, `url("${url}")`); await face.load(); document.fonts.add(face); } catch { /* use the fallback */ }
  }));
}

async function preloadStatic() {
  const list = Object.keys(FRAMES).map(f => `assets/card/frames/${f}.webp`)
    .concat(Object.values(LINK_FILE).map(f => `assets/card/link/${f}.webp`))
    .concat(Object.values(SPELL_ICON).concat(Object.values(TRAP_ICON)).map(f => `assets/card/icons/${f}.webp`))
    .concat(['assets/card/icons/attributes.webp', 'assets/card/levels/level.webp', 'assets/card/levels/rank.webp']);
  await Promise.all(list.map(loadImage));
}

// ---------- card helpers ----------
const isMonster = c => FRAMES[c.frame]?.monster;

function autoTypeLine(c) {
  const parts = [c.race || 'Type'];
  const summon = FRAMES[c.frame].summon;
  if (summon) parts.push(summon);
  for (const a of ABILITIES) if (c.abilities?.includes(a)) parts.push(a);
  return '[' + parts.join('/') + ']';
}

function newCard(frame = 'effect') {
  const now = Date.now();
  return {
    id: 'c' + now.toString(36) + Math.random().toString(36).slice(2, 6),
    created: now, updated: now,
    frame, name: 'New Card', nameColor: 'auto',
    attribute: 'FIRE', level: 4, race: 'Pyro', abilities: ['Effect'], typeLine: '',
    atk: '1000', def: '1000', links: [],
    spellType: 'Normal', trapType: 'Normal',
    effect: '', art: null,
    setCode: '', passcode: '', edition: '', copyright: '',
  };
}

// ---------- drawing ----------
const FALLBACK = { YGOName: '"Palatino Linotype", "Book Antiqua", Georgia, serif', YGOType: '"Palatino Linotype", Georgia, serif', YGOEffect: '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif', YGOFlavor: 'Georgia, serif' };
function setFont(ctx, size, family) { ctx.font = `${size}px "${family}", ${FALLBACK[family] ?? 'serif'}`; }

function drawCentered(ctx, img, cx = OX, cy = OY) {
  ctx.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2));
}

async function drawArt(ctx, card) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(ART.x, ART.y, ART.size, ART.size);
  ctx.clip();
  if (card.art?.src) {
    const img = await loadImage(card.art.src);
    const { scale, dx, dy } = artPlacement(card, img);
    ctx.drawImage(img, dx, dy, img.width * scale, img.height * scale);
  } else {
    const g = ctx.createRadialGradient(OX, ART.y + ART.size / 2, 40, OX, ART.y + ART.size / 2, ART.size * 0.75);
    g.addColorStop(0, '#2a2a33');
    g.addColorStop(1, '#0d0d10');
    ctx.fillStyle = g;
    ctx.fillRect(ART.x, ART.y, ART.size, ART.size);
  }
  ctx.restore();
}

function artPlacement(card, img) {
  const zoom = card.art?.zoom ?? 1;
  const scale = Math.max(ART.size / img.width, ART.size / img.height) * zoom;
  const slackX = img.width * scale - ART.size;
  const slackY = img.height * scale - ART.size;
  const dx = ART.x - slackX / 2 - (card.art?.x ?? 0) * slackX / 2;
  const dy = ART.y - slackY / 2 - (card.art?.y ?? 0) * slackY / 2;
  return { scale, dx, dy, slackX, slackY };
}

function nameFill(ctx, card, x, y, h) {
  let mode = card.nameColor || 'auto';
  if (mode === 'auto') mode = ['spell', 'trap', 'xyz', 'link'].includes(card.frame) ? 'white' : 'black';
  if (mode === 'black') return NAME_DARK;
  if (mode === 'white') return '#ffffff';
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (mode === 'gold') { g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#d9a520'); g.addColorStop(1, '#7a5208'); }
  else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#b9bcc4'); g.addColorStop(1, '#5d616b'); }
  return g;
}

function drawName(ctx, card) {
  const text = card.name || '';
  const right = ATTR.cx - ATTR.size / 2 - NAME.gap;
  const maxW = right - NAME.x - 4;
  let size = NAME.maxSize, width;
  for (; size >= NAME.minSize; size -= 2) {
    setFont(ctx, size, 'YGOName');
    width = ctx.measureText(text).width;
    if (width <= maxW) break;
  }
  size = Math.max(size, NAME.minSize);
  setFont(ctx, size, 'YGOName');
  width = ctx.measureText(text).width;
  const sx = width > maxW ? maxW / width : 1;
  ctx.save();
  ctx.translate(NAME.x, NAME.y + NAME.h / 2);
  ctx.scale(sx, 1);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = nameFill(ctx, card, 0, -NAME.h / 2, NAME.h);
  ctx.fillText(text, 0, 2);
  ctx.restore();
  return { squeezed: sx < 1 };
}

async function drawAttribute(ctx, card) {
  const key = isMonster(card) ? card.attribute : card.frame.toUpperCase();
  const cell = ATTR_CELL[key];
  if (!cell) return;
  const img = await loadImage('assets/card/icons/attributes.webp');
  ctx.drawImage(img, cell[0] * 200, cell[1] * 200, 200, 200, ATTR.cx - ATTR.size / 2, ATTR.cy - ATTR.size / 2, ATTR.size, ATTR.size);
}

async function drawStars(ctx, card) {
  if (!isMonster(card) || card.frame === 'link') return;
  const xyz = card.frame === 'xyz';
  const n = Math.min(Math.max(parseInt(card.level, 10) || 0, 0), xyz ? 13 : 12);
  if (!n) return;
  const img = await loadImage(xyz ? 'assets/card/levels/rank.webp' : 'assets/card/levels/level.webp');
  // Both star sheets are a triangle of stars; the top-left one is a single star.
  const cell = img.width / 13.35;
  for (let i = 0; i < n; i++) {
    const cx = xyz ? STARS.leftX + i * STARS.spacing : STARS.rightX - (n - 1 - i) * STARS.spacing;
    ctx.drawImage(img, 0, 0, cell, cell, cx - STARS.size / 2, STARS.y - STARS.size / 2, STARS.size, STARS.size);
  }
}

async function drawSpellTrapLine(ctx, card) {
  if (isMonster(card)) return;
  const isSpell = card.frame === 'spell';
  const kind = isSpell ? card.spellType : card.trapType;
  const iconName = (isSpell ? SPELL_ICON : TRAP_ICON)[kind];
  setFont(ctx, STYPE.size, 'YGOType');
  ctx.fillStyle = DARK_TEXT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const cy = STYPE.y + STYPE.h / 2;
  const label = isSpell ? '[Spell Card' : '[Trap Card';
  if (!iconName) {
    ctx.fillText(label + ']', STYPE.right, cy);
  } else {
    const bracketW = ctx.measureText(']').width;
    ctx.fillText(']', STYPE.right, cy);
    const iconRight = STYPE.right - bracketW - 3;
    const img = await loadImage(`assets/card/icons/${iconName}.webp`);
    ctx.drawImage(img, iconRight - STYPE.icon, cy - STYPE.icon / 2 - 1, STYPE.icon, STYPE.icon);
    ctx.fillText(label, iconRight - STYPE.icon - 5, cy);
  }
  ctx.textAlign = 'left';
}

function drawTypeLine(ctx, card) {
  if (!isMonster(card)) return;
  setFont(ctx, TYPELINE.size, 'YGOType');
  ctx.fillStyle = DARK_TEXT;
  ctx.textBaseline = 'middle';
  const text = card.typeLine?.trim() || autoTypeLine(card);
  const maxW = TEXT_MONSTER.w;
  const w = ctx.measureText(text).width;
  ctx.save();
  ctx.translate(TYPELINE.x, TYPELINE.y + TYPELINE.h / 2);
  if (w > maxW) ctx.scale(maxW / w, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  const space = ctx.measureText(' ').width;
  for (const para of text.split('\n')) {
    const words = para.split(/ +/).filter(Boolean);
    if (!words.length) { lines.push({ words: [], last: true }); continue; }
    let line = [], lineW = 0;
    for (const word of words) {
      const ww = ctx.measureText(word).width;
      if (line.length && lineW + space + ww > maxW) {
        lines.push({ words: line, last: false });
        line = [word]; lineW = ww;
      } else {
        lineW += (line.length ? space : 0) + ww;
        line.push(word);
      }
    }
    lines.push({ words: line, last: true });
  }
  return lines;
}

const LINE_HEIGHT = 1.08;
const SQUEEZES = [1, 0.95, 0.9];

function fitText(ctx, text, box, family) {
  for (let size = TEXT_SIZE.max; size >= TEXT_SIZE.min; size--) {
    setFont(ctx, size, family);
    for (const sx of SQUEEZES) {
      const lines = wrapText(ctx, text, box.w / sx);
      if (lines.length * size * LINE_HEIGHT <= box.h) return { size, sx, lines, overflow: false };
    }
  }
  const sx = SQUEEZES[SQUEEZES.length - 1];
  setFont(ctx, TEXT_SIZE.min, family);
  return { size: TEXT_SIZE.min, sx, lines: wrapText(ctx, text, box.w / sx), overflow: true };
}

function drawBodyText(ctx, card) {
  const text = (card.effect || '').replace(/\r/g, '');
  const box = isMonster(card) ? TEXT_MONSTER : TEXT_SPELL;
  const family = card.frame === 'normal' ? 'YGOFlavor' : 'YGOEffect';
  if (!text.trim()) return { size: 0, empty: true };
  const fit = fitText(ctx, text, box, family);
  setFont(ctx, fit.size, family);
  ctx.fillStyle = DARK_TEXT;
  ctx.textBaseline = 'top';
  const innerW = box.w / fit.sx;
  const lh = fit.size * LINE_HEIGHT;
  const space = ctx.measureText(' ').width;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x - 2, box.y - 2, box.w + 4, box.h + 6);
  ctx.clip();
  ctx.translate(box.x, box.y);
  ctx.scale(fit.sx, 1);
  fit.lines.forEach((line, i) => {
    const y = i * lh;
    if (!line.words.length) return;
    if (line.last || line.words.length === 1) {
      ctx.fillText(line.words.join(' '), 0, y);
      return;
    }
    const widths = line.words.map(w => ctx.measureText(w).width);
    const total = widths.reduce((a, b) => a + b, 0);
    const gap = Math.max(space, (innerW - total) / (line.words.length - 1));
    let x = 0;
    line.words.forEach((w, j) => { ctx.fillText(w, x, y); x += widths[j] + gap; });
  });
  ctx.restore();
  return fit;
}

function drawStats(ctx, card) {
  if (!isMonster(card)) return;
  ctx.fillStyle = '#000';
  ctx.fillRect(RULE.x, RULE.y, RULE.w, RULE.h);
  setFont(ctx, STATS.size, 'YGOName');
  ctx.fillStyle = DARK_TEXT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const cy = STATS.y + STATS.h / 2;
  const valW = ctx.measureText('0000').width;
  const atk = String(card.atk ?? '').trim() || '?';
  if (card.frame === 'link') {
    ctx.fillText(atk, LINK_ATK.right, cy);
    ctx.fillText('ATK/', LINK_ATK.right - valW - 4, cy);
    setFont(ctx, LINK_RATING.size, 'YGOType');
    ctx.fillText('LINK-' + (card.links?.length || 0), LINK_RATING.right, LINK_RATING.y + LINK_RATING.h / 2);
  } else {
    const def = String(card.def ?? '').trim() || '?';
    const defLabelRight = STATS.right - valW - 4;
    const atkValRight = defLabelRight - ctx.measureText('DEF/').width - 22;
    ctx.fillText(def, STATS.right, cy);
    ctx.fillText('DEF/', defLabelRight, cy);
    ctx.fillText(atk, atkValRight, cy);
    ctx.fillText('ATK/', atkValRight - valW - 4, cy);
  }
  ctx.textAlign = 'left';
}

// Draws text so the visible letters (not the font's em box) are centred on cy.
function fillCentredY(ctx, text, x, cy) {
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  ctx.fillText(text, x, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

// Measured from the frame images: the art border ends at y=857 and the text box's gold
// border starts at y=889, so the set code sits centred at y=873 (ygopro.org's maker puts it
// in the same place). Its right edge lines up with the art (x=727), or stops short of the
// bottom-right Link arrow (x=679, also from ygopro.org).
const SET_CODE = { cy: 874, right: 727, linkRight: 679 };
const BOTTOM_PRINT = { cy: 1157, left: 36, right: W - 36 };

function drawSmallPrint(ctx, card) {
  const light = card.frame === 'xyz';
  ctx.fillStyle = light ? '#f2f2f2' : DARK_TEXT;
  setFont(ctx, 24, 'YGOEffect');
  if (card.setCode) {
    ctx.textAlign = 'right';
    const right = card.frame === 'link' && card.links?.includes('bottom_right') ? SET_CODE.linkRight : SET_CODE.right;
    fillCentredY(ctx, card.setCode, right, SET_CODE.cy);
  }
  ctx.textAlign = 'left';
  const left = [card.passcode, card.edition].filter(Boolean).join('   ');
  if (left) fillCentredY(ctx, left, BOTTOM_PRINT.left, BOTTOM_PRINT.cy);
  if (card.copyright) {
    ctx.textAlign = 'right';
    fillCentredY(ctx, card.copyright, BOTTOM_PRINT.right, BOTTOM_PRINT.cy);
  }
  ctx.textAlign = 'left';
}

async function renderCard(ctx, card) {
  ctx.clearRect(0, 0, W, H);
  await drawArt(ctx, card);
  drawCentered(ctx, await loadImage(`assets/card/frames/${card.frame}.webp`));
  if (card.frame === 'link') {
    for (const a of card.links || []) drawCentered(ctx, await loadImage(`assets/card/link/${LINK_FILE[a]}.webp`));
  }
  await drawAttribute(ctx, card);
  await drawStars(ctx, card);
  const name = drawName(ctx, card);
  await drawSpellTrapLine(ctx, card);
  drawTypeLine(ctx, card);
  const fit = drawBodyText(ctx, card);
  drawStats(ctx, card);
  drawSmallPrint(ctx, card);
  return { name, fit };
}

export { renderCard, loadFonts, loadImage, W as CARD_W, H as CARD_H };
