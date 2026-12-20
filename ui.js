// Shared DOM helpers: safe element builder, sprite icons, Dot's face, photo frames with fallbacks,
// a swipeable card-deck controller, bottom sheets, and the toast.
// Everything user- or API-supplied goes through textContent / attributes only. Zero innerHTML.

export const $ = (id) => document.getElementById(id);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.text != null) node.textContent = String(opts.text);
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      if (v === false || v == null) continue;
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  if (opts.on) {
    for (const [evt, fn] of Object.entries(opts.on)) node.addEventListener(evt, fn);
  }
  for (const c of children) if (c) node.append(c);
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A sprite icon: <svg><use href="#i-..."/></svg> */
export function icon(id, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  if (cls) svg.setAttribute('class', cls);
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.append(use);
  return svg;
}

export function buzz(p) {
  try { navigator.vibrate?.(p); } catch { /* not allowed */ }
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------------- Dot, the kitchen bot ---------------- */
export function face(cls = '') {
  const w = el('span', { className: `face${cls ? ` ${cls}` : ''}`, attrs: { 'aria-hidden': 'true' } });
  w.append(document.importNode($('t-face').content, true));
  return w;
}
/** Play one of Dot's moods: hello, think (loops), happy, nope. */
export function mood(f, m) {
  if (!f) return;
  f.classList.remove('think', 'happy', 'nope', 'hello');
  if (!m) return;
  void f.offsetWidth;
  f.classList.add(m);
  if (m !== 'think') setTimeout(() => f.classList.remove(m), 1000);
}
export function fillFaces(root = document) {
  for (const s of $$('[data-face]', root)) if (!s.firstChild) s.append(face());
}
// Eyes follow the pointer on a computer when it comes near; on a phone they glance where you tap.
function lookAt(x, y) {
  for (const f of document.querySelectorAll('.face')) {
    const r = f.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
    const dx = x - (r.left + r.width / 2);
    const dy = y - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    const k = d > 480 ? 0 : (Math.min(1, d / 60) * 3.2) / Math.max(d, 1);
    f.style.setProperty('--ex', `${(dx * k).toFixed(2)}px`);
    f.style.setProperty('--ey', `${(dy * k).toFixed(2)}px`);
  }
}
let eyesAt = null;
let eyesQueued = false;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  eyesAt = [e.clientX, e.clientY];
  if (!eyesQueued) {
    eyesQueued = true;
    requestAnimationFrame(() => { eyesQueued = false; lookAt(...eyesAt); });
  }
}, { passive: true });
let glance = null;
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  lookAt(e.clientX, e.clientY);
  clearTimeout(glance);
  glance = setTimeout(() => lookAt(innerWidth / 2, -9999), 1400);
}, { passive: true });

/* ---------------- Photos ---------------- */
/** Only same-origin relative paths are allowed as image sources. */
export function safeSrc(src) {
  if (typeof src !== 'string') return '';
  if (src.startsWith('./assets/') || src.startsWith('./api/photo.php?') || src.startsWith('data:image/') || src.startsWith('blob:')) return src;
  return '';
}

function typeFallback(title) {
  const box = el('div', { className: 'card-photo card-photo--type', attrs: { 'aria-hidden': 'true' } });
  const letter = (String(title || 'A').trim()[0] || 'A').toUpperCase();
  box.append(el('span', { className: 'type-letter', text: letter }));
  return box;
}

function photoMeta(left, right) {
  const meta = el('div', { className: 'card-photo-meta' });
  if (left) meta.append(el('span', { className: 'cpm-tag', text: left }));
  if (right) meta.append(el('span', { className: 'cpm-index', text: right }));
  return meta;
}

/** A photo frame that never renders a broken image. */
export function photoFrame({ src, alt = '', title = '', eager = false, metaLeft = '', metaRight = '' }) {
  const clean = safeSrc(src);
  if (!clean) {
    const fb = typeFallback(title);
    if (metaLeft || metaRight) fb.append(photoMeta(metaLeft, metaRight));
    return fb;
  }
  const frame = el('div', { className: 'card-photo' });
  const img = el('img', { attrs: { src: clean, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' } });
  img.addEventListener('error', () => {
    const fb = typeFallback(title);
    frame.replaceWith(fb);
    if (metaLeft || metaRight) fb.append(photoMeta(metaLeft, metaRight));
  }, { once: true });
  frame.append(img);
  if (metaLeft || metaRight) frame.append(photoMeta(metaLeft, metaRight));
  return frame;
}

/** Card body used by the swipe deck and fridge meals. meta: [{ text, ok }] */
export function cardBody({ title, vibe, meta = [] }) {
  const body = el('div', { className: 'card-body' });
  body.append(el('h3', { className: 'card-title', text: title }));
  if (vibe) body.append(el('p', { className: 'card-vibe', text: vibe }));
  if (meta.length) {
    const row = el('div', { className: 'card-meta' });
    for (const m of meta) if (m && m.text) row.append(el('span', { className: m.ok ? 'ok' : '', text: m.text }));
    body.append(row);
  }
  return body;
}

/* ---------------- Photo deck controller (swipe + fridge meals) ---------------- */
export function createDeck({ stack, renderCard, onCommit, onEmpty, onRender, yesLabel = 'Yes!', nopeLabel = 'Nah' }) {
  const d = { items: [], cursor: 0, history: [], lock: false };

  function preload(from) {
    for (let i = from; i < Math.min(d.items.length, from + 3); i++) {
      const src = safeSrc(d.items[i]?.photo || d.items[i]?.photoUrl);
      if (src) {
        const im = new Image();
        im.decoding = 'async';
        im.src = src;
      }
    }
  }

  function render(enter = false) {
    stack.replaceChildren();
    if (d.cursor >= d.items.length) {
      onEmpty?.(stack, d);
      onRender?.(d);
      return;
    }
    const end = Math.min(d.items.length, d.cursor + 3);
    for (let i = end - 1; i >= d.cursor; i--) {
      const depth = i - d.cursor;
      const card = renderCard(d.items[i], i, d.items.length, depth === 0);
      card.classList.add('food-card');
      if (depth === 0) {
        card.classList.add('top');
        if (enter) card.classList.add('enter');
        const nope = el('div', { className: 'vstamp vstamp-nope', text: nopeLabel, attrs: { 'aria-hidden': 'true' } });
        const yes = el('div', { className: 'vstamp vstamp-yes', text: yesLabel, attrs: { 'aria-hidden': 'true' } });
        card.prepend(nope, yes);
        attachDrag(card, nope, yes);
      } else {
        card.classList.add(depth === 1 ? 'behind-1' : 'behind-2');
        card.setAttribute('aria-hidden', 'true');
      }
      stack.appendChild(card);
    }
    preload(d.cursor + 3);
    onRender?.(d);
  }

  function attachDrag(card, nope, yes) {
    let sx = 0; let sy = 0; let dx = 0; let dy = 0; let t0 = 0;
    let active = false; let moved = false; let locked = null;

    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || d.lock) return;
      if (e.target.closest('button, a')) return;
      active = true; moved = false; locked = null;
      sx = e.clientX; sy = e.clientY; dx = 0; dy = 0;
      t0 = performance.now();
    });
    card.addEventListener('pointermove', (e) => {
      if (!active) return;
      dx = e.clientX - sx;
      const rawDy = e.clientY - sy;
      if (locked === null && (Math.abs(dx) > 6 || Math.abs(rawDy) > 6)) {
        locked = Math.abs(dx) >= Math.abs(rawDy);
        if (locked) { card.setPointerCapture?.(e.pointerId); card.classList.add('dragging'); }
      }
      if (!locked) return;
      dy = rawDy * 0.2;
      if (Math.abs(dx) > 4) moved = true;
      const rot = Math.max(-16, Math.min(16, dx * 0.06));
      card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rot}deg)`;
      const p = Math.min(1, Math.abs(dx) / 110);
      nope.style.opacity = dx < 0 ? String(p) : '0';
      yes.style.opacity = dx > 0 ? String(p) : '0';
    });
    const end = () => {
      if (!active) return;
      active = false;
      card.classList.remove('dragging');
      if (!locked) return;
      const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const fling = v > 0.6 && Math.abs(dx) > 40;
      if (dx <= -100 || (fling && dx < 0)) commit('nope');
      else if (dx >= 100 || (fling && dx > 0)) commit('yes');
      else {
        card.style.transform = '';
        nope.style.opacity = '0';
        yes.style.opacity = '0';
      }
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
    card.addEventListener('click', (e) => {
      if (moved) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  function commit(dir) {
    if (d.lock || d.cursor >= d.items.length) return;
    d.lock = true;
    const item = d.items[d.cursor];
    const top = stack.querySelector('.food-card.top');
    const rect = top?.getBoundingClientRect() || null;
    if (top) {
      const stamp = top.querySelector(dir === 'nope' ? '.vstamp-nope' : '.vstamp-yes');
      if (stamp) stamp.style.opacity = '1';
      const x = (dir === 'nope' ? -1 : 1) * Math.max(560, window.innerWidth * 0.7);
      top.style.transition = 'transform .34s cubic-bezier(.3,.7,.2,1), opacity .34s ease';
      top.style.transform = `translate3d(${x}px, 30px, 0) rotate(${dir === 'nope' ? -18 : 18}deg)`;
      top.style.opacity = '0';
    }
    const next = stack.querySelector('.food-card.behind-1');
    if (next) next.style.transform = 'none';
    buzz(dir === 'yes' ? 12 : 6);
    setTimeout(() => {
      d.history.push({ index: d.cursor, dir, item });
      d.cursor += 1;
      d.lock = false;
      onCommit?.(dir, item, d, rect);
      render(true);
    }, 230);
  }

  function undo() {
    if (d.lock || !d.history.length) return null;
    const last = d.history.pop();
    d.cursor = last.index;
    const at = d.items.indexOf(last.item);
    if (at > -1 && at !== d.cursor) {
      d.items.splice(at, 1);
      d.items.splice(d.cursor, 0, last.item);
    }
    render(true);
    return last;
  }

  function set(items) {
    d.items = items;
    d.cursor = 0;
    d.history = [];
    d.lock = false;
    render(false);
  }

  return { state: d, set, render, commit, undo, current: () => d.items[d.cursor] || null };
}

/* ---------------- Bottom sheets (dialogs on a desk) ---------------- */
const open = [];
const closers = new Map();

function restack() {
  const scrim = $('scrim');
  open.forEach((o, i) => { o.sheet.style.zIndex = String(41 + i * 2); });
  if (open.length) {
    scrim.style.zIndex = String(40 + (open.length - 1) * 2);
    scrim.classList.add('on');
  } else {
    scrim.classList.remove('on');
  }
}

export function onSheetClose(sheet, fn) { closers.set(sheet, fn); }
export function topSheet() { return open.length ? open[open.length - 1].sheet : null; }
export function isOpen(sheet) { return open.some((o) => o.sheet === sheet); }

export function openSheet(sheet, focusTarget) {
  if (typeof sheet === 'string') sheet = $(sheet);
  if (!sheet) return;
  if (isOpen(sheet)) return;
  const prev = document.activeElement;
  open.push({ sheet, prev });
  sheet.scrollTop = 0;
  sheet.style.translate = '';
  sheet.setAttribute('role', sheet.getAttribute('role') || 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  restack();
  sheet.classList.add('on');
  setTimeout(() => (focusTarget || sheet.querySelector('[data-autofocus]') || sheet.querySelector('.x, button, input'))?.focus({ preventScroll: true }), 60);
}

export function closeSheet(sheet) {
  if (typeof sheet === 'string') sheet = $(sheet);
  const i = open.findIndex((o) => o.sheet === sheet);
  if (i < 0) return;
  const [{ prev }] = open.splice(i, 1);
  sheet.classList.remove('on');
  sheet.style.translate = '';
  restack();
  closers.get(sheet)?.();
  if (prev && typeof prev.focus === 'function' && prev.isConnected) prev.focus({ preventScroll: true });
}

export function closeAllSheets() {
  for (const o of [...open].reverse()) closeSheet(o.sheet);
}

// Tab stays inside the top sheet; the scrim and [data-close] close it; drag the grab handle down to dismiss.
document.addEventListener('keydown', (e) => {
  const s = topSheet();
  if (!s || e.key !== 'Tab') return;
  const f = $$('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])', s).filter((n) => n.offsetParent !== null);
  if (!f.length) return;
  const first = f[0];
  const last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
document.addEventListener('click', (e) => {
  const c = e.target.closest?.('[data-close]');
  if (c) closeSheet(c.closest('.sheet'));
});
export function bindSheetChrome() {
  $('scrim').addEventListener('click', () => { const s = topSheet(); if (s) closeSheet(s); });
  for (const g of $$('.sheet .grab')) {
    const sheet = g.closest('.sheet');
    let y0 = 0; let dy = 0; let on = false;
    g.addEventListener('pointerdown', (e) => { on = true; y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); sheet.classList.add('drag'); });
    g.addEventListener('pointermove', (e) => { if (!on) return; dy = Math.max(0, e.clientY - y0); sheet.style.translate = `0 ${dy}px`; });
    const end = () => {
      if (!on) return;
      on = false;
      sheet.classList.remove('drag');
      if (dy > 90) closeSheet(sheet);
      else sheet.style.translate = '';
    };
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
  }
}

/* ---------------- Toast ---------------- */
let toastTimer = null;
export function showToast(msg, ms = 3200) {
  const t = $('toast');
  $('toastt').textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
