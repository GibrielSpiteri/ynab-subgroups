(() => {
  'use strict';
  // Display only. Reads the plan table and draws headers; it never clicks,
  // edits or sends anything. State lives in this browser's extension storage.
  const KEY = 'ysgState';
  const norm = (s) => (s || '').replace(/\uFE0F/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const COLS = ['budgeted', 'activity', 'available'];
  let state = null;
  let panel = null;
  let drawn = []; // what the last render put on screen: [{ master, blocks: [{ h, sub, rows }], plain }]
  let drag = null;
  let dropped = false; // swallow the click that ends a drag
  let queued = false;
  let pressed = false; // a mouse button is down: don't redraw mid-click

  const posNum = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  // Goals are kept per main group, by name. Anything missing or odd falls back
  // to the defaults in starter-layout.js.
  function cleanGoals(raw) {
    const d = globalThis.YSG_GOALS;
    const goals = {};
    const src = raw.goals && typeof raw.goals === 'object' ? raw.goals : d.groups;
    Object.entries(src).forEach(([name, g]) => {
      if (!g || !['limit', 'atleast', 'wealth'].includes(g.kind)) return;
      goals[norm(name)] = { kind: g.kind, min: posNum(g.min, 100) ?? 0, max: posNum(g.max, 100) ?? 100,
        ...(typeof g.into === 'string' && g.into ? { into: norm(g.into) } : {}) };
    });
    return { showGoals: raw.showGoals !== false, goals,
      takeHome: posNum(raw.takeHome, 1e9) ?? d.takeHome, wealth: posNum(raw.wealth, 1e12) ?? d.wealth };
  }

  function starter() {
    const s = { version: 3, enabled: true, subs: [], byId: {}, byName: {}, ...cleanGoals({}) };
    globalThis.YSG_STARTER.forEach(([name, cats], i) => {
      const id = 's' + i;
      s.subs.push({ id, name, collapsed: false });
      cats.forEach((c) => { s.byName[norm(c)] = id; });
    });
    return s;
  }

  function clean(raw) {
    if (!raw || !Array.isArray(raw.subs)) throw new Error('not a layout file');
    const subs = raw.subs
      .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
      .map((s) => ({ id: s.id, name: s.name.slice(0, 60), collapsed: !!s.collapsed,
        ...(typeof s.home === 'string' && s.home ? { home: s.home } : {}) }));
    const map = (m) => Object.fromEntries(
      Object.entries(m && typeof m === 'object' ? m : {}).filter(([, v]) => typeof v === 'string'));
    return { version: 3, enabled: raw.enabled !== false, subs, byId: map(raw.byId), byName: map(raw.byName), ...cleanGoals(raw) };
  }

  const SVG = 'http://www.w3.org/2000/svg';
  function svg(size, box, paths) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', box);
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('aria-hidden', 'true');
    paths.forEach(([d, fill, transform]) => {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', fill);
      if (transform) p.setAttribute('transform', transform);
      s.append(p);
    });
    return s;
  }
  // The 600 Wings app icon. The mark is drawn larger at small sizes so it stays readable.
  const MARK = 'M-100 0C-100 -150 -20 -262 120 -262C171.7 -262 205.6 -250.14 237.44 -236.24C186.9 -214.75 154.06 -204 112 -204C30 -204 -34 -160 -66 -92C-35.46 -141.84 8.01 -172.29 59.21 -182.32C71.7 -184.77 84.66 -186 98 -186C130 -186 152 -180 182 -166C157.82 -152.56 136.34 -143.64 113.93 -138.63C103.79 -136.39 93.95 -134.97 83.7 -134.24C82.47 -134.15 81.24 -134.07 80 -134C58.31 -134 37.74 -130.24 18.47 -123.03C-6.67 -113.63 -29.62 -98.38 -50 -78C-10 -98 26 -118 70 -118C98 -118 122 -116 150 -106C122.07 -96.03 100.11 -92.02 72.21 -69.18C89.42 -51.21 100 -26.84 100 0C100 55.23 55.23 100 0 100C-55.23 100 -100 55.23 -100 0ZM60 0C60 -33.14 33.14 -60 0 -60C-33.14 -60 -60 -33.14 -60 0C-60 33.14 -33.14 60 0 60C33.14 60 60 33.14 60 0Z';
  const logo = (size) => svg(size, '0 0 1024 1024', [
    ['M236 0H788A236 236 0 0 1 1024 236V788A236 236 0 0 1 788 1024H236A236 236 0 0 1 0 788V236A236 236 0 0 1 236 0Z', '#8E1B30'],
    [MARK, '#F5A81C', `${size <= 32 ? 'translate(512 512) scale(1.32) translate(-512 -512) ' : ''}translate(391.48 654.06) scale(1.7538)`],
  ]);
  const pencil = () => svg(13, '0 0 16 16', [['M11.5 1.2 14.8 4.5 5.3 14 1.2 14.8 2 10.7Z', 'currentColor']]);

  const save = () => chrome.storage.local.set({ [KEY]: state });

  // --- reading the page -------------------------------------------------
  const isMaster = (el) => el.classList.contains('is-master-category');
  const isSub = (el) => el.classList.contains('is-sub-category');

  function rowName(row) {
    const cell = row.querySelector('.budget-table-cell-name');
    if (!cell) return '';
    const titled = cell.querySelector('button[title], [title]');
    return (titled?.getAttribute('title') || cell.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function subIdFor(row) {
    const id = row.dataset.entityId;
    const v = id && Object.hasOwn(state.byId, id) ? state.byId[id] : state.byName[norm(rowName(row))];
    return state.subs.some((s) => s.id === v) ? v : '';
  }

  const NUM = /\d[\d.,'\u00a0\u202f ]*/;
  function cellText(row, col) {
    const cell = row.querySelector('.budget-table-cell-' + col);
    if (!cell) return '';
    const cur = cell.querySelector('.currency');
    const input = cell.querySelector('input:not([type=checkbox])');
    return (cur?.textContent || input?.value || cell.textContent || '').trim();
  }
  function parse(text) {
    const m = text.match(NUM);
    if (!m) return { cents: 0, ok: false };
    const raw = m[0].trim().replace(/[.,]$/, '');
    const dec = raw.match(/[.,](\d{2})$/);
    const cents = dec
      ? Number(raw.slice(0, -3).replace(/\D/g, '') || 0) * 100 + Number(dec[1])
      : Number(raw.replace(/\D/g, '')) * 100;
    const neg = /[-\u2212(]/.test(text.slice(0, m.index));
    return { cents: neg ? -cents : cents, ok: true, comma: !!dec && dec[0][0] === ',', dec: !!dec,
      pre: text.slice(0, m.index).replace(/[-\u2212(\s]/g, ''),
      post: text.slice(m.index + m[0].length).replace(/[)\s]/g, '').slice(0, 4) };
  }
  function format(cents, like) {
    const abs = Math.abs(cents) / 100;
    const digits = like?.dec === false ? 0 : 2;
    const n = abs.toLocaleString(like?.comma ? 'de-DE' : 'en-US',
      { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return (cents < 0 ? '-' : '') + (like?.pre || '') + n + (like?.post || '');
  }

  // --- drawing ----------------------------------------------------------
  function parents() {
    const set = new Set();
    document.querySelectorAll('.budget-table-row.is-master-category').forEach((r) => set.add(r.parentElement));
    return [...set];
  }

  function reset() {
    document.querySelectorAll('.ysg-header').forEach((e) => e.remove());
    document.querySelectorAll('.ysg-hidden').forEach((e) => e.classList.remove('ysg-hidden'));
    document.querySelectorAll('.ysg-child').forEach((e) => e.classList.remove('ysg-child'));
    document.querySelectorAll('.ysg-parent').forEach((p) => {
      p.classList.remove('ysg-parent');
      p.querySelectorAll('[data-ysg-total]').forEach((c) => c.removeAttribute('data-ysg-total'));
      [...p.children].forEach((c) => { c.style.order = ''; });
    });
  }

  const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const subOf = (h) => state.subs.find((s) => s.id === h.dataset.ysgSub);

  function makeHeader(key, id) {
    const h = document.createElement('div');
    h.className = 'ysg-header';
    h.dataset.ysgKey = key;
    h.dataset.ysgSub = id;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ysg-toggle';
    const name = document.createElement('span');
    name.className = 'ysg-name';
    const arrow = document.createElement('span');
    arrow.className = 'ysg-arrow';
    const title = document.createElement('span');
    title.className = 'ysg-title';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'ysg-edit';
    edit.append(pencil());
    name.append(arrow, title, edit);
    h.append(toggle, name);
    COLS.forEach((col) => {
      const n = document.createElement('span');
      n.className = 'ysg-num';
      n.dataset.col = col;
      h.append(n);
    });
    // YNAB must not see these as clicks on its own table.
    ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach((t) => h.addEventListener(t, (e) => e.stopPropagation()));
    h.addEventListener('pointerdown', (e) => armDrag(h, e));
    h.addEventListener('click', (e) => {
      e.stopPropagation();
      if (dropped) { dropped = false; return; }
      if (e.target.closest('.ysg-input')) return;
      if (e.target.closest('.ysg-edit')) { startRename(h); return; }
      const sub = subOf(h);
      if (!sub) return;
      sub.collapsed = !sub.collapsed;
      save();
      render();
    });
    return h;
  }

  function startRename(h) {
    const sub = subOf(h);
    if (!sub || h.querySelector('.ysg-input')) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ysg-input';
    input.value = sub.name;
    input.maxLength = 60;
    input.setAttribute('aria-label', `Rename ${sub.name}`);
    let done = false;
    const finish = (keep, refocus) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      input.remove();
      h.classList.remove('ysg-editing');
      if (keep && name && name !== sub.name) { sub.name = name; save(); }
      render();
      if (panel) drawPanel();
      if (refocus) h.querySelector('.ysg-edit').focus();
    };
    ['keydown', 'keyup', 'keypress'].forEach((t) => input.addEventListener(t, (e) => {
      e.stopPropagation();
      if (t !== 'keydown' || e.isComposing) return;
      // preventDefault: otherwise the same Enter also presses the pencil we refocus.
      if (e.key === 'Enter') { e.preventDefault(); finish(true, true); }
      if (e.key === 'Escape') { e.preventDefault(); finish(false, true); }
    }));
    input.addEventListener('blur', () => finish(true, false));
    h.classList.add('ysg-editing');
    h.querySelector('.ysg-name').append(input);
    input.focus();
    input.select();
  }

  // Headers are updated in place, never replaced, so a click always lands.
  function updateHeader(h, sub, rows, master) {
    const base = master.getBoundingClientRect();
    const place = (col) => master.querySelector('.budget-table-cell-' + col)?.getBoundingClientRect();
    const nameBox = place('name');
    const name = h.querySelector('.ysg-name');
    name.style.left = (nameBox ? nameBox.left - base.left + 8 : 40) + 'px';
    name.style.width = Math.max(90, (nameBox?.width || 220) - 16) + 'px';
    setText(h.querySelector('.ysg-arrow'), sub.collapsed ? '▸' : '▾');
    setText(h.querySelector('.ysg-title'), sub.name);
    const edit = h.querySelector('.ysg-edit');
    edit.title = 'Rename';
    edit.setAttribute('aria-label', `Rename ${sub.name}`);
    const spoken = [sub.name];
    COLS.forEach((col) => {
      const s = h.querySelector(`.ysg-num[data-col=${col}]`);
      const box = place(col);
      s.hidden = !box?.width;
      if (s.hidden) return;
      const vals = rows.map((r) => parse(cellText(r, col)));
      const total = vals.reduce((a, v) => a + v.cents, 0);
      s.classList.toggle('ysg-neg', total < 0 && col === 'available');
      setText(s, format(total, vals.find((v) => v.ok)));
      // Line up with the group's own figure when there is one.
      const fig = master.querySelector(`.budget-table-cell-${col} .currency`)?.getBoundingClientRect();
      s.style.right = base.right - (fig?.width ? fig.right : box.right - 8) + 'px';
      spoken.push(`${col === 'budgeted' ? 'assigned' : col} ${s.textContent}`);
    });
    const toggle = h.querySelector('.ysg-toggle');
    toggle.setAttribute('aria-expanded', String(!sub.collapsed));
    toggle.setAttribute('aria-label', spoken.join(', '));
  }

  function layout(parent) {
    const kids = [...parent.children];
    const segs = [];
    let seg = { master: null, subs: [], rest: [] };
    const push = () => { if (seg.master || seg.subs.length || seg.rest.length) segs.push(seg); };
    kids.forEach((k) => {
      if (k.dataset.ysgKey) return;
      if (isMaster(k)) { push(); seg = { master: k, name: rowName(k), subs: [], rest: [] }; }
      else (isSub(k) ? seg.subs : seg.rest).push(k);
    });
    push();
    const old = new Map(kids.filter((k) => k.dataset.ysgKey).map((k) => [k.dataset.ysgKey, k]));
    kids.filter(isSub).forEach((r) => r.classList.remove('ysg-hidden', 'ysg-child'));
    const names = new Set(segs.filter((s) => s.master).map((s) => s.name));

    // Sort rows into the group they are shown under, which differs from their
    // YNAB group only when their sub-group was dragged elsewhere.
    segs.forEach((s) => { s.shown = new Map(); s.plain = []; s.moved = []; });
    segs.forEach((s) => s.subs.forEach((r) => {
      const sub = s.master && state.subs.find((x) => x.id === subIdFor(r));
      if (!sub) { s.plain.push(r); return; }
      const to = names.has(sub.home) ? segs.find((x) => x.name === sub.home) : s;
      if (!to.shown.has(sub)) to.shown.set(sub, []);
      to.shown.get(sub).push(r);
      if (to !== s && r.getClientRects().length) { s.moved.push([r, -1]); to.moved.push([r, 1]); }
    }));

    let n = 1;
    const put = (el) => { el.style.order = String(n++); };
    segs.forEach((s) => {
      if (s.master) put(s.master);
      const out = { master: s.master, name: s.name, blocks: [] };
      state.subs.filter((sub) => s.shown.has(sub)).forEach((sub) => {
        const rows = s.shown.get(sub);
        const visible = rows.filter((r) => r.getClientRects().length > 0);
        if (visible.length) {
          const key = s.name + '|' + sub.id;
          const h = old.get(key) || makeHeader(key, sub.id);
          old.delete(key);
          if (!h.parentElement) parent.append(h);
          updateHeader(h, sub, visible, s.master);
          put(h);
          out.blocks.push({ h, sub, rows });
        }
        rows.forEach((r) => {
          put(r);
          r.classList.add('ysg-child');
          r.classList.toggle('ysg-hidden', sub.collapsed);
        });
      });
      s.plain.forEach(put);
      s.rest.forEach(put);
      if (s.master) { adjustTotals(s.master, s.moved); drawn.push(out); }
    });
    old.forEach((h) => h.remove());
    parent.classList.add('ysg-parent');
  }

  // When a sub-group is shown under another group, show group totals that match
  // what is on screen. Drawn with CSS so YNAB's own text is never modified.
  function adjustTotals(master, moved) {
    COLS.forEach((col) => {
      const fig = master.querySelector(`.budget-table-cell-${col} .currency`);
      if (!fig) return;
      const own = parse(fig.textContent.trim());
      const diff = moved.reduce((a, [r, sign]) => a + sign * parse(cellText(r, col)).cents, 0);
      if (!moved.length || !own.ok) { fig.removeAttribute('data-ysg-total'); return; }
      if (!fig.hasAttribute('data-ysg-total')) fig.style.setProperty('--ysg-size', getComputedStyle(fig).fontSize);
      fig.setAttribute('data-ysg-total', format(own.cents + diff, own));
    });
  }

  // --- goals on the main groups -------------------------------------------
  const dollars = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const pctText = (n) => `${Math.round(n)}%`;
  const range = (g) => (g.kind === 'limit' ? (g.min ? `${g.min}–${g.max}%` : `up to ${g.max}%`)
    : g.max > g.min && g.max < 100 ? `${g.min}–${g.max}%` : `${g.min}%+`);

  function assignedTo(master) {
    const fig = master.querySelector('.budget-table-cell-budgeted .currency');
    const v = parse(fig?.dataset.ysgTotal || cellText(master, 'budgeted'));
    return v.ok ? v.cents / 100 : null;
  }

  // Returns what to show for one group: { state: 'ok' | 'off', short, long }.
  function judge(name, amounts) {
    const g = state.goals[name];
    let sum = amounts.get(name);
    if (!g || sum == null) return null;
    if (g.kind === 'wealth') {
      if (!state.wealth) return null;
      const need = state.wealth * g.min / 100 / 12;
      const ok = sum >= need - 0.5;
      return { state: ok ? 'ok' : 'off', short: `${dollars(sum)} of ${dollars(need)}/mo`,
        long: `${ok ? 'Goal met' : `Short by ${dollars(need - sum)}`}. Goal: ${g.min}% of ${dollars(state.wealth)} a year, which is ${dollars(need)} a month. Assigned this month: ${dollars(sum)}.` };
    }
    if (!state.takeHome) return null;
    const extra = Object.entries(state.goals).filter(([n, x]) => x.into === name && n !== name && amounts.get(n) != null).map(([n]) => n);
    extra.forEach((n) => { sum += amounts.get(n); });
    const pct = sum / state.takeHome * 100;
    const off = g.kind === 'limit' ? pct > g.max + 0.05 : pct < g.min - 0.05;
    const gap = g.kind === 'limit' ? sum - state.takeHome * g.max / 100 : state.takeHome * g.min / 100 - sum;
    const word = g.kind === 'limit' ? 'over' : 'short';
    return { state: off ? 'off' : 'ok',
      short: `${pctText(pct)} · goal ${range(g)}${off ? ` · ${dollars(gap)} ${word}` : ''}`,
      long: `${off ? `${dollars(gap)} ${word}` : 'On target'}. Assigned ${dollars(sum)}, ${pct.toFixed(1)}% of ${dollars(state.takeHome)} take-home pay. Goal: ${range(g)}.${extra.length ? ` Also counts: ${extra.join(', ')}.` : ''}` };
  }

  function drawGoals() {
    const masters = [...document.querySelectorAll('.budget-table-row.is-master-category')];
    const amounts = new Map(masters.map((m) => [norm(rowName(m)), assignedTo(m)]));
    masters.forEach((m) => {
      let chip = m.querySelector(':scope > .ysg-goal');
      const v = state.showGoals ? judge(norm(rowName(m)), amounts) : null;
      const cell = m.querySelector('.budget-table-cell-name')?.getBoundingClientRect();
      if (!v || !cell?.width) { chip?.remove(); return; }
      if (!chip) {
        chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ysg-goal';
        ['pointerdown', 'mousedown', 'mouseup', 'dblclick'].forEach((t) => chip.addEventListener(t, (e) => e.stopPropagation()));
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!panel) togglePanel();
          panel.shadowRoot.querySelector('#goals').scrollIntoView();
        });
        m.append(chip);
      }
      if (getComputedStyle(m).position === 'static') m.classList.add('ysg-goalrow');
      setText(chip, v.short);
      chip.title = v.long;
      chip.setAttribute('aria-label', `${rowName(m)} goal. ${v.long}`);
      chip.classList.toggle('ysg-off', v.state === 'off');
      const base = m.getBoundingClientRect();
      chip.style.right = base.right - cell.right + 8 + 'px';
      chip.style.maxWidth = Math.max(60, cell.width * 0.6) + 'px';
    });
  }

  // --- dragging a sub-group ----------------------------------------------
  function armDrag(h, e) {
    dropped = false;
    if (e.button !== 0 || e.pointerType === 'touch' || e.target.closest('.ysg-edit, .ysg-input')) return;
    drag = { h, sub: subOf(h), x: e.clientX, y: e.clientY, at: e.clientY, live: false, to: null };
    window.addEventListener('pointermove', dragMove, true);
    window.addEventListener('pointerup', dragEnd, true);
    window.addEventListener('pointercancel', dragStop, true);
    window.addEventListener('blur', dragStop);
    window.addEventListener('keydown', dragKey, true);
  }

  function dragStop() {
    if (!drag) return;
    clearInterval(drag.timer);
    drag.line?.remove();
    drag.ghost?.remove();
    drag.h.classList.remove('ysg-dragging');
    document.documentElement.classList.remove('ysg-grabbing');
    drag = null;
    window.removeEventListener('pointermove', dragMove, true);
    window.removeEventListener('pointerup', dragEnd, true);
    window.removeEventListener('pointercancel', dragStop, true);
    window.removeEventListener('blur', dragStop);
    window.removeEventListener('keydown', dragKey, true);
  }

  function dragKey(e) {
    if (e.key !== 'Escape' || !drag?.live) return;
    e.preventDefault();
    e.stopPropagation();
    dropped = true;
    dragStop();
  }

  function dragMove(e) {
    if (!drag) return;
    drag.at = e.clientY;
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.live = true;
      drag.h.classList.add('ysg-dragging');
      document.documentElement.classList.add('ysg-grabbing');
      drag.line = document.createElement('div');
      drag.line.className = 'ysg-line';
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'ysg-ghost';
      document.body.append(drag.line, drag.ghost);
      const box = scroller(drag.h);
      drag.timer = setInterval(() => {
        const r = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect();
        const by = drag.at < r.top + 50 ? -14 : drag.at > r.bottom - 50 ? 14 : 0;
        if (by) { box.scrollTop += by; aim(); }
      }, 16);
    }
    e.preventDefault();
    e.stopPropagation();
    drag.ghost.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 10}px)`;
    aim();
  }

  function scroller(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    }
    return document.scrollingElement;
  }

  const endOf = (b) => Math.max(b.h.getBoundingClientRect().bottom,
    ...b.rows.filter((r) => r.getClientRects().length).map((r) => r.getBoundingClientRect().bottom));

  // Work out the gap nearest the pointer and show it.
  function aim() {
    const segs = drawn.filter((s) => s.master.getClientRects().length);
    if (!segs.length) return;
    let seg = segs[0];
    segs.forEach((s) => { if (s.master.getBoundingClientRect().top <= drag.at) seg = s; });
    const others = seg.blocks.filter((b) => b.sub !== drag.sub);
    const i = others.filter((b) => (b.h.getBoundingClientRect().top + endOf(b)) / 2 < drag.at).length;
    const box = seg.master.getBoundingClientRect();
    const y = i ? endOf(others[i - 1]) : box.bottom;
    drag.to = { seg, before: others[i]?.sub, after: others[i - 1]?.sub };
    Object.assign(drag.line.style, { left: box.left + 'px', width: box.width + 'px', top: y - 2 + 'px' });
    drag.ghost.textContent = `${drag.sub.name} → ${seg.name}`;
  }

  function dragEnd(e) {
    const d = drag;
    dragStop();
    if (!d?.live) return;
    e.preventDefault();
    dropped = true;
    setTimeout(() => { dropped = false; }, 50); // released elsewhere: no click will come
    if (!d.to || !state.subs.includes(d.sub)) return;
    const from = drawn.find((s) => s.blocks.some((b) => b.h === d.h));
    const { seg, before, after } = d.to;
    if (seg !== from) placeIn(d.sub, seg.name);
    if (before || after) {
      state.subs.splice(state.subs.indexOf(d.sub), 1);
      state.subs.splice(before ? state.subs.indexOf(before) : state.subs.indexOf(after) + 1, 0, d.sub);
    }
    save();
    render();
    if (panel) drawPanel();
  }

  // The groups YNAB itself keeps this sub-group's categories in.
  function nativeGroups(sub) {
    const out = new Set();
    parents().forEach((p) => {
      let name = '';
      [...p.children].forEach((k) => {
        if (isMaster(k)) name = rowName(k);
        else if (isSub(k) && subIdFor(k) === sub.id) out.add(name);
      });
    });
    return out;
  }
  function placeIn(sub, group) {
    const own = nativeGroups(sub);
    if (!group || (own.size === 1 && own.has(group))) delete sub.home;
    else sub.home = group;
  }

  function ensureButton() {
    const has = document.querySelector('.ysg-open');
    const onPlan = !!document.querySelector('.budget-table-row.is-master-category');
    if (!onPlan) { has?.remove(); return; }
    const bar = document.querySelector('.budget-toolbar');
    if (has && (bar ? bar.contains(has) : true)) return;
    has?.remove();
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ysg-open' + (bar ? '' : ' ysg-floating');
    b.append(logo(16), 'Sub-groups');
    b.addEventListener('click', (e) => { e.stopPropagation(); togglePanel(); });
    (bar || document.body).append(b);
  }

  const observer = new MutationObserver((muts) => {
    const mine = (n) => n.nodeType === 1 && (n.classList.contains('ysg-header') || n.classList.contains('ysg-open') || n.id === 'ysg-panel' || n.classList.contains('ysg-line') || n.classList.contains('ysg-ghost') || n.classList.contains('ysg-goal'));
    if (muts.some((m) => {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t?.closest('.ysg-header, .ysg-open, #ysg-panel, .ysg-ghost, .ysg-goal')) return false;
      const nodes = [...m.addedNodes, ...m.removedNodes];
      return !nodes.length || !nodes.every(mine);
    })) schedule();
  });
  const watch = () => observer.observe(document.body, { childList: true, characterData: true, subtree: true });

  function schedule() {
    if (queued) return;
    queued = true;
    const run = () => {
      if (pressed) { setTimeout(run, 60); return; }
      queued = false;
      render();
    };
    setTimeout(run, 60);
  }

  function render() {
    observer.disconnect();
    try {
      drawn = [];
      if (state.enabled) parents().forEach(layout);
      else reset();
      drawGoals();
      ensureButton();
    } catch (err) {
      reset(); // Never leave YNAB half-arranged.
      console.error('[Sub-groups for YNAB]', err);
    } finally {
      watch();
    }
  }

  // --- settings panel ---------------------------------------------------
  const PANEL_CSS = `
    :host{all:initial}
    .box{position:fixed;top:0;right:0;bottom:0;width:min(500px,100vw);z-index:9999;overflow:auto;box-sizing:border-box;
      padding:20px;background:#fff;color:#1d1f27;font:14px/1.4 system-ui,sans-serif;box-shadow:-4px 0 24px rgba(0,0,0,.25)}
    h2{font-size:18px;margin:0}small{opacity:.7}h3{font-size:14px;margin:22px 0 8px}p{margin:6px 0;color:#565b6b}
    .row{display:flex;gap:6px;align-items:center;margin:4px 0}.row>.g{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
    input[type=text],input[type=number],select{font:inherit;color:inherit;background:#fff;border:1px solid #b8bdcc;border-radius:6px;padding:5px 7px;min-width:0}
    select{width:190px}select.home{width:104px}select.kind{width:150px}input[type=number]{width:62px}input.money{width:120px}button{font:inherit;color:inherit;background:#eceef4;border:0;border-radius:6px;padding:6px 9px;cursor:pointer}
    button:disabled{opacity:.35;cursor:default}.x{margin-left:auto}.msg{color:#8a4b00;min-height:20px}
    @media(prefers-color-scheme:dark){.box{background:#1f2027;color:#eceef4}p{color:#a9aec0}
      input[type=text],input[type=number],select{background:#2a2c36;border-color:#50546a}button{background:#343745}.msg{color:#ffc46b}}`;

  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k.startsWith('aria')) e.setAttribute('aria-' + k.slice(4).toLowerCase(), v);
      else e[k] = v;
    });
    e.append(...kids);
    return e;
  }

  function togglePanel() {
    if (panel) { panel.remove(); panel = null; return; }
    panel = document.createElement('div');
    panel.id = 'ysg-panel';
    panel.attachShadow({ mode: 'open' });
    // Keep YNAB's keyboard shortcuts away while typing here.
    ['keydown', 'keyup', 'keypress'].forEach((t) => panel.addEventListener(t, (e) => {
      e.stopPropagation();
      if (t === 'keydown' && e.key === 'Escape') togglePanel();
    }));
    document.body.append(panel);
    drawPanel();
  }

  function commit(msg) { save(); render(); drawPanel(msg); }

  function goalFields() {
    const set = (fn) => { fn(); save(); render(); };
    const num = (label, value, onset, cls = '', max = 100) => el('input', { type: 'number', className: cls, min: 0, max, step: 'any', value,
      ariaLabel: label, onchange: (e) => {
        const v = e.target.value === '' ? null : posNum(Number(e.target.value), max);
        if (v == null) { e.target.value = value; return; }
        value = v;
        set(() => onset(v));
      } });
    const names = parents().flatMap((p) => [...p.children].filter(isMaster).map(rowName))
      .filter((n) => !/^(credit card payments|hidden categories)$/i.test(n));
    const out = [
      el('h3', { id: 'goals' }, 'Goals for main groups'),
      el('label', { className: 'row' },
        el('input', { type: 'checkbox', checked: state.showGoals, onchange: (e) => set(() => { state.showGoals = e.target.checked; }) }),
        'Show goals'),
      el('p', {}, 'Compares what you assigned this month with your take-home pay. Enter your pay to see goals. It is saved only in this browser.'),
      el('label', { className: 'row' }, el('span', { className: 'g' }, 'Monthly take-home pay ($)'),
        num('Monthly take-home pay', state.takeHome, (v) => { state.takeHome = v; }, 'money', 1e9)),
      el('label', { className: 'row' }, el('span', { className: 'g' }, 'Standing wealth ($)'),
        num('Standing wealth', state.wealth, (v) => { state.wealth = v; }, 'money', 1e12)),
    ];
    names.forEach((n) => {
      const key = norm(n);
      const g = state.goals[key];
      const kind = el('select', { className: 'kind', ariaLabel: `Goal type for ${n}`, onchange: (e) => {
        if (!e.target.value) delete state.goals[key];
        else state.goals[key] = { min: 0, max: 100, ...g, kind: e.target.value };
        commit();
      } }, ...[['', 'No goal'], ['limit', 'Stay under'], ['atleast', 'Reach at least'], ['wealth', '% of wealth yearly']]
        .map(([v, t]) => el('option', { value: v }, t)));
      kind.value = g?.kind || '';
      const row = el('div', { className: 'row' }, el('span', { className: 'g', title: n }, n), kind);
      if (g) {
        row.append(num(`${n} lowest percent`, g.min, (v) => { state.goals[key].min = v; }));
        if (g.kind !== 'wealth') row.append('to', num(`${n} highest percent`, g.max, (v) => { state.goals[key].max = v; }));
        row.append('%');
      }
      out.push(row);
      if (g?.into && state.goals[g.into]) {
        out.push(el('label', { className: 'row' }, el('input', { type: 'checkbox', checked: true, onchange: () => { delete state.goals[key].into; commit(); } }),
          `Also count ${n} toward ${names.find((x) => norm(x) === g.into) || g.into}`));
      } else if (g?.kind === 'wealth' && state.goals['guilt-free spending']) {
        out.push(el('label', { className: 'row' }, el('input', { type: 'checkbox', onchange: () => { state.goals[key].into = 'guilt-free spending'; commit(); } }),
          `Also count ${n} toward Guilt-Free Spending`));
      }
    });
    return out;
  }

  function drawPanel(msg = '') {
    if (!panel) return;
    const root = panel.shadowRoot;
    const top = root.querySelector('.box')?.scrollTop || 0;
    const box = el('div', { className: 'box', role: 'dialog', ariaLabel: 'Sub-groups' });

    box.append(
      el('div', { className: 'row' }, logo(32), el('div', {}, el('h2', {}, 'Sub-groups'), el('small', {}, 'by 600 Wings')),
        el('button', { className: 'x', onclick: togglePanel }, 'Close')),
      el('p', {}, 'Only changes how the plan looks in this browser. Your real YNAB groups and categories stay the same.'),
      el('label', { className: 'row' },
        el('input', { type: 'checkbox', checked: state.enabled, onchange: (e) => { state.enabled = e.target.checked; commit(); } }),
        'Show sub-groups'),
      el('div', { className: 'msg', role: 'status' }, msg),
      ...goalFields(),
      el('h3', {}, 'Names and order'));

    const move = (i, d) => { const [s] = state.subs.splice(i, 1); state.subs.splice(i + d, 0, s); commit(); };
    const groups = parents().flatMap((p) => [...p.children].filter(isMaster).map(rowName));
    const homePicker = (s) => {
      const sel = el('select', { className: 'home', title: 'Show under', ariaLabel: `Show ${s.name} under`,
        onchange: (e) => { placeIn(s, e.target.value); commit(); } },
      el('option', { value: '' }, 'Own group'), ...groups.map((g) => el('option', { value: g }, g)));
      sel.value = groups.includes(s.home) ? s.home : '';
      return sel;
    };
    box.append(el('p', {}, 'Drag a sub-group on the plan page to move it, or use these controls.'));
    state.subs.forEach((s, i) => box.append(el('div', { className: 'row' },
      el('input', { type: 'text', className: 'g', value: s.name, maxLength: 60, ariaLabel: 'Sub-group name',
        onchange: (e) => {
          s.name = e.target.value.trim() || s.name;
          e.target.value = s.name;
          save();
          render();
          // Relabel without redrawing, so the next click in the panel isn't lost.
          root.querySelectorAll('option').forEach((o) => { if (o.value === s.id) o.textContent = s.name; });
        } }),
      homePicker(s),
      el('button', { disabled: i === 0, ariaLabel: `Move ${s.name} up`, onclick: () => move(i, -1) }, '↑'),
      el('button', { disabled: i === state.subs.length - 1, ariaLabel: `Move ${s.name} down`, onclick: () => move(i, 1) }, '↓'),
      el('button', { ariaLabel: `Remove ${s.name}`, onclick: () => {
        state.subs.splice(i, 1);
        commit(`Removed "${s.name}". Its categories are back directly under their group.`);
      } }, 'Remove'))));

    const add = el('input', { type: 'text', className: 'g', placeholder: 'New sub-group name', maxLength: 60, ariaLabel: 'New sub-group name' });
    const doAdd = () => {
      const name = add.value.trim();
      if (!name) return;
      state.subs.push({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, collapsed: false });
      commit(`Added "${name}". Pick it next to a category below.`);
    };
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
    box.append(el('div', { className: 'row' }, add, el('button', { onclick: doAdd }, 'Add')));

    let any = false;
    parents().forEach((p) => [...p.children].forEach((r) => {
      if (isMaster(r)) { box.append(el('h3', {}, rowName(r))); return; }
      if (!isSub(r) || !r.dataset.entityId) return;
      any = true;
      const sel = el('select', { ariaLabel: `Sub-group for ${rowName(r)}`, onchange: (e) => {
        state.byId[r.dataset.entityId] = e.target.value;
        commit();
      } }, el('option', { value: '' }, 'No sub-group'), ...state.subs.map((s) => el('option', { value: s.id }, s.name)));
      sel.value = subIdFor(r);
      box.append(el('div', { className: 'row' }, el('span', { className: 'g', title: rowName(r) }, rowName(r)), sel));
    }));
    if (any) box.append(el('p', {}, 'Groups collapsed in YNAB show no categories here. Expand them to edit.'));
    else box.append(el('p', {}, 'No categories found. Open your plan and expand a group first.'));

    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { state = clean(JSON.parse(await f.text())); commit('Layout restored.'); }
      catch { drawPanel('That file is not a sub-group layout. Nothing changed.'); }
    } });
    box.append(el('h3', {}, 'Backup'), el('div', { className: 'row' },
      el('button', { onclick: () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
        el('a', { href: url, download: 'ynab-subgroups-layout.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } }, 'Save layout to file'),
      el('button', { onclick: () => file.click() }, 'Restore from file'),
      el('button', { onclick: () => {
        if (confirm('Replace your sub-groups with the starter layout?')) { state = starter(); commit('Starter layout restored.'); }
      } }, 'Reset'), file));

    root.replaceChildren(el('style', {}, PANEL_CSS), box);
    box.scrollTop = top;
  }

  // --- start --------------------------------------------------------------
  chrome.storage.local.get(KEY).then((got) => {
    try { state = clean(got[KEY]); } catch { state = starter(); }
    save();
    render();
    document.addEventListener('pointerdown', () => { pressed = true; }, true);
    // Released after the click itself has been handled.
    ['pointerup', 'pointercancel', 'dragend'].forEach((t) => window.addEventListener(t, () => setTimeout(() => { pressed = false; }, 0), true));
    window.addEventListener('blur', () => { pressed = false; });
    window.addEventListener('resize', schedule);
    // Catches filters and edits that only change classes or input values.
    document.addEventListener('focusout', schedule, true);
  });
})();
