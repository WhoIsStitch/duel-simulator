// Loaded into the page while testing: clicks random legal things, to prove every question can be answered by hand.
// It clicks at real screen positions, so something invisible lying on top of a button or zone counts as a failure.
window.monkey = (ms = 30) => {
  const $$ = (s) => [...document.querySelectorAll(s)].filter((e) => !e.disabled && e.offsetParent !== null);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const st = window.monkeyStats = { clicks: 0, duels: 0, stuck: [], blocked: {}, kinds: {}, errors: [] };
  addEventListener('error', (e) => st.errors.push(e.message));
  addEventListener('unhandledrejection', (e) => st.errors.push(String(e.reason?.stack ?? e.reason)));
  let sig = '', same = 0, over = false, busy = false;
  // two cards resting on the same spot means one of them is a leftover
  const ghosts = () => { const at = {}; for (const c of document.querySelectorAll('.layer>.card')) { const m = c.style.transform.match(/translate\([^)]*\)/)?.[0]; (at[m] ??= []).push(c); } return Object.entries(at).filter(([, a]) => a.length > 1).map(([m, a]) => m + ' ' + a.map((c) => c.querySelector('.face')?.getAttribute('aria-label') ?? 'back').join(' + ')); };
  st.ghosts = [];
  const label = (e) => {
    const card = e?.closest?.('.card,.pile,.zone');
    return card ? `${card.className} "${card.querySelector('.face')?.getAttribute('aria-label') ?? ''}" at ${card.style.left || card.style.transform}` : e ? `${e.tagName}.${e.className}#${e.id}` : 'nothing';
  };
  const hit = (e, kind) => {
    for (const g of ghosts()) if (!st.ghosts.includes(g)) st.ghosts.push(g);
    e.scrollIntoView?.({ block: 'nearest' });
    const r = e.getBoundingClientRect();
    // try a few points, because hand cards overlap each other
    const spots = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85]].map(([a, b]) => document.elementFromPoint(r.left + r.width * a, r.top + r.height * b));
    const top = spots.find((t) => t && (e.contains(t) || t.closest('.card') && e.contains(t.closest('.card'))));
    st.clicks++; st.kinds[kind] = (st.kinds[kind] ?? 0) + 1;
    if (top) { busy = false; top.click(); return; }
    // a tab in the background repaints rarely, so look again after two real repaints before calling it blocked
    if (!busy) { busy = true; let seen = false; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { if (seen) return; seen = true; st.late = (st.late ?? 0) + 1; if (e.isConnected) hit(e, kind); busy = false; }))); return; }
    const k = `${kind} ${label(e)} covered by ${label(spots[0])}`; st.blocked[k] = (st.blocked[k] ?? 0) + 1; busy = false;
  };
  return setInterval(() => {
    if (document.querySelector('#result.open')) { if (!over) { over = true; st.duels++; } const a = document.querySelector('#again'); if (!a.disabled) a.click(); return; }
    over = false;
    if (busy || document.querySelector('#coin.open') || !document.querySelector('#load').hidden) return;
    const now = document.querySelector('#log').textContent.length + '|' + document.querySelector('#bar').textContent + document.querySelector('#dialog').textContent + st.clicks;
    same = now === sig ? same + 1 : 0; sig = now;
    if (same > 600) { st.stuck.push(document.querySelector('#bar').textContent + ' / ' + document.querySelector('#dialog').textContent.slice(0, 160) + ' / ' + document.querySelector('#wait').hidden); same = 0; }
    const input = $$('#dialog.open input')[0];
    if (input && !$$('#dialog .tile').length) { input.value = pick(['dragon', 'blue', 'magician', 'a']); input.oninput(); return; }
    const menu = $$('#menu.open button'); if (menu.length) { hit(pick(menu), 'menu'); return; }
    const view = $$('.viewer .tile.can'); if (view.length) { hit(pick(view), 'pile card'); return; }
    if ($$('.viewer .ghost').length) { hit($$('.viewer .ghost')[0], 'close'); return; }
    if (document.querySelector('#dialog.open')) {
      const main = $$('#dialog .main'), other = $$('#dialog .tile:not(.picked):not(.lone), #dialog .list button, #dialog .pose, #dialog .chips button, #dialog .step button, #dialog .row button');
      hit(main.length && Math.random() < 0.6 ? main[0] : pick(other.length ? other : main), 'dialog'); return;
    }
    const end = $$('#bar .main'), can = $$('.card.can:not(.picked), .pile.can'), zones = $$('.zone.can'), phase = $$('.phases button');
    if (zones.length) { hit(pick(zones), 'zone'); return; }
    if (end.length && Math.random() < 0.45) { hit(end[0], 'bar'); return; }
    if (can.length && Math.random() < 0.85) { hit(pick(can), 'table'); return; }
    if (phase.length && Math.random() < 0.3) { hit(pick(phase), 'phase'); return; }
    if (end.length) { hit(end[0], 'bar'); return; }
    if ($$('#bar .ghost').length) hit($$('#bar .ghost')[0], 'cancel');
  }, ms);
};
