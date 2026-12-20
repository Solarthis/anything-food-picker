// Anything. v3 — wiring for the Surplus-style shell: floating obsidian spotlight dock, Dot's swipeable
// hero deck on Home, the swipe deck with live taste learning, couple match (#m=…), the wheel, the
// fridge sheet, the kitchen bot sheet and the Dinner Pass celebration. Zero innerHTML anywhere.
import { DISHES, REJECTION_STATUSES, FLAVOR_DIMS } from './dishes.js?v=3.1';
import {
  $, $$, el, icon, fillFaces, face, mood, photoFrame, cardBody, createDeck,
  openSheet, closeSheet, topSheet, onSheetClose, bindSheetChrome, showToast, shuffle, reduced, buzz
} from './ui.js?v=3.1';
import { loadTaste, saveTaste, resetTaste, learn, rerank, explain, topLeanings, dislikedDims, DIM_LABELS } from './taste.js?v=3.1';
import { initFridge } from './fridge.js?v=3.1';
import { initBot } from './bot.js?v=3.1';
import { initParty } from './party.js?v=3.1';

const STORAGE_KEY = 'mat_anything_custom_dishes_v1';
const THEME_KEY = 'mat-anything-theme';
const WELCOME_KEY = 'mat-anything-welcomed-v3';
const PROFILE_KEY = 'mat_anything_profile_v1';
const DATES_KEY = 'mat_anything_saved_dates_v1';
const SAFE_ID_RE = /^[a-z0-9_-]{1,24}$/i;
const SAFE_NAME_RE = /^[\p{L}\p{N} .,'’&-]{1,24}$/u;
const VIEWS = ['home', 'swipe', 'match', 'wheel'];
const OPENERS = ['ch', 'fs'];
const GOAL = 37;
const RING = 157.1;
const MILESTONES = new Set([5, 10, 20, 30, GOAL]);

/* ---------------- State ---------------- */
const state = {
  view: 'home',
  category: 'all',
  customDishes: loadCustomDishes(),
  profile: loadProfile(),
  savedDates: loadSavedDates(),
  rejections: 0,
  milestone37Shown: false,
  taste: loadTaste(),
  recentNah: [],
  // couple
  coupleActive: false,
  coupleRole: null,
  coupleRoundSize: 10,
  coupleHostName: '',
  coupleHostYes: new Set(),
  coupleGuestYes: new Set(),
  coupleDeckIds: [],
  // wheel
  wheelDishes: [],
  wheelAngle: 0,
  wheelSpinning: false
};

/* ---------------- Custom dishes (validated, device-only) ---------------- */
function customDish(name, vibe, category, id) {
  return {
    id, name, category, vibe,
    tag: 'Your spot',
    prep: 'Custom pick',
    mood: 'House favourite',
    maps: `${name} near me`,
    photo: '',
    flavors: ['comfort', category === 'quick' ? 'quick' : category === 'guyanese' ? 'guyanese' : 'heavy'],
    custom: true
  };
}

function loadCustomDishes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.name === 'string' && d.name.trim() && d.name.length <= 44)
      .slice(0, 25)
      .map((d, i) => customDish(
        String(d.name).trim().slice(0, 44),
        typeof d.vibe === 'string' && d.vibe.trim() ? d.vibe.trim().slice(0, 80) : 'Added straight to your personal deck.',
        ['guyanese', 'quick', 'datenight'].includes(d.category) ? d.category : 'guyanese',
        SAFE_ID_RE.test(String(d.id || '')) ? String(d.id) : `u${i}`
      ));
  } catch {
    return [];
  }
}

function saveCustomDishes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.customDishes.map(({ id, name, vibe, category }) => ({ id, name, vibe, category }))));
  } catch { /* private mode */ }
}

/* ---------------- Optional Profile & Saved Dates (zero forced sign-in) ---------------- */
function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
    const name = typeof raw?.name === 'string' ? raw.name.replace(/\s+/g, ' ').trim().slice(0, 28) : '';
    return { name };
  } catch {
    return { name: '' };
  }
}

function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: state.profile.name })); } catch { /* private mode */ }
}

function loadSavedDates() {
  try {
    const raw = JSON.parse(localStorage.getItem(DATES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => r && typeof r.name === 'string' && r.name.trim())
      .slice(0, 30)
      .map((r) => ({
        id: SAFE_ID_RE.test(String(r.id || '')) ? String(r.id) : '',
        name: String(r.name).trim().slice(0, 60),
        mode: ['fridge', 'swipe', 'bot', 'match', 'wheel'].includes(r.mode) ? r.mode : 'swipe',
        rejections: Math.max(0, Math.min(999, Number(r.rejections) || 0)),
        dateLabel: typeof r.dateLabel === 'string' ? r.dateLabel.slice(0, 24) : ''
      }));
  } catch {
    return [];
  }
}

function saveSavedDates() {
  try { localStorage.setItem(DATES_KEY, JSON.stringify(state.savedDates.slice(0, 30))); } catch { /* private mode */ }
}

function recordSavedDate(dish, mode) {
  if (!dish?.name) return;
  const dateLabel = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const entry = {
    id: SAFE_ID_RE.test(String(dish.id || '')) ? String(dish.id) : '',
    name: String(dish.name).trim().slice(0, 60),
    mode: ['fridge', 'swipe', 'bot', 'match', 'wheel'].includes(mode) ? mode : 'swipe',
    rejections: state.rejections,
    dateLabel
  };
  state.savedDates.unshift(entry);
  state.savedDates = state.savedDates.slice(0, 30);
  saveSavedDates();
  updateAccountSub();
}

function updateAccountSub() {
  const sub = $('account-sub');
  if (!sub) return;
  const n = state.savedDates.length;
  const datesTxt = n === 0 ? 'no saved nights yet' : `${n} saved ${n === 1 ? 'night' : 'nights'}`;
  sub.textContent = state.profile.name
    ? `${state.profile.name} · ${datesTxt}`
    : `Optional · ${datesTxt}`;
}

function renderAccountSheet() {
  const input = $('profile-name');
  if (input) input.value = state.profile.name;
  updateAccountSub();
  const list = $('saved-dates-list');
  const empty = $('dates-empty');
  const clearBtn = $('clear-dates-btn');
  if (!list) return;
  list.replaceChildren();
  empty.hidden = state.savedDates.length > 0;
  clearBtn.hidden = state.savedDates.length === 0;
  const modeLabels = { fridge: 'Fridge scan', swipe: 'Swipe', bot: 'Kitchen Bot', match: 'Couple Match', wheel: 'Wheel' };
  for (const row of state.savedDates) {
    const meta = `${row.dateLabel || 'Saved'} · ${modeLabels[row.mode] || 'Dinner'} · ${row.rejections} rej.`;
    list.append(el('li', { className: 'date-row' }, [
      el('div', { className: 'date-info' }, [
        el('b', { text: row.name }),
        el('small', { text: meta })
      ]),
      el('button', {
        className: 'textbtn sm',
        text: 'Pick again',
        attrs: { type: 'button' },
        on: {
          click: () => {
            const match = [...DISHES, ...state.customDishes].find((d) => (row.id && d.id === row.id) || d.name === row.name)
              || customDish(row.name, 'Saved from your dinner history.', 'guyanese', row.id || 'saved');
            closeSheet('s-account');
            celebrate(match, null, row.mode);
          }
        }
      })
    ]));
  }
}

function buildSyncCode() {
  const payload = {
    v: 1,
    n: state.profile.name,
    t: state.taste?.w || {},
    c: state.customDishes.slice(0, 25).map(({ id, name, vibe, category }) => ({ id, name, vibe, category })),
    d: state.savedDates.slice(0, 30)
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return 'ANY1-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function applySyncCode(code) {
  const clean = String(code || '').trim();
  if (!clean.startsWith('ANY1-') || clean.length > 6000) return false;
  try {
    const b64 = clean.slice(5).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || data.v !== 1) return false;
    if (typeof data.n === 'string') {
      state.profile.name = data.n.replace(/\s+/g, ' ').trim().slice(0, 28);
      saveProfile();
    }
    if (data.t && typeof data.t === 'object') {
      for (const dim of FLAVOR_DIMS) {
        const v = Number(data.t[dim]);
        if (Number.isFinite(v)) state.taste.w[dim] = Math.max(-3, Math.min(3, v));
      }
      saveTaste(state.taste);
    }
    if (Array.isArray(data.c)) {
      state.customDishes = data.c
        .filter((d) => d && typeof d.name === 'string' && d.name.trim())
        .slice(0, 25)
        .map((d, i) => customDish(
          String(d.name).trim().slice(0, 44),
          typeof d.vibe === 'string' && d.vibe.trim() ? d.vibe.trim().slice(0, 80) : 'Added straight to your personal deck.',
          ['guyanese', 'quick', 'datenight'].includes(d.category) ? d.category : 'guyanese',
          SAFE_ID_RE.test(String(d.id || '')) ? String(d.id) : `u${i}`
        ));
      saveCustomDishes();
    }
    if (Array.isArray(data.d)) {
      state.savedDates = data.d
        .filter((r) => r && typeof r.name === 'string' && r.name.trim())
        .slice(0, 30)
        .map((r) => ({
          id: SAFE_ID_RE.test(String(r.id || '')) ? String(r.id) : '',
          name: String(r.name).trim().slice(0, 60),
          mode: ['fridge', 'swipe', 'bot', 'match', 'wheel'].includes(r.mode) ? r.mode : 'swipe',
          rejections: Math.max(0, Math.min(999, Number(r.rejections) || 0)),
          dateLabel: typeof r.dateLabel === 'string' ? r.dateLabel.slice(0, 24) : ''
        }));
      saveSavedDates();
    }
    renderTaste();
    renderCustomList();
    renderAccountSheet();
    resetSwipeDeck();
    return true;
  } catch {
    return false;
  }
}

function getFilteredDishes(cat = state.category) {
  const openers = DISHES.filter((d) => OPENERS.includes(d.id));
  const rest = DISHES.filter((d) => !OPENERS.includes(d.id));
  const all = [...openers, ...state.customDishes, ...rest];
  return cat === 'all' ? all : all.filter((d) => d.category === cat);
}

/* ---------------- Rejection ring (rolls, bursts, turns emerald at 37) ---------------- */
function rollNumber(slot, text) {
  if (slot.textContent === text) return;
  if (reduced.matches) { slot.textContent = text; return; }
  const wrap = slot.parentElement;
  const next = el('span', { className: 'goalnum in', text });
  slot.classList.add('out');
  wrap.append(next);
  requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('in')));
  setTimeout(() => slot.remove(), 360);
}

function updateRejectionUI(bump = false) {
  const r = state.rejections;
  const pct = Math.min(r, GOAL) / GOAL;
  for (const g of $$('.goal')) {
    g.querySelector('.fill').style.strokeDashoffset = String(RING * (1 - pct));
    g.classList.toggle('hot', r >= 10 && r < GOAL);
    g.classList.toggle('met', r >= GOAL);
    g.setAttribute('aria-label', `${r} of ${GOAL} rejections`);
    const slots = g.querySelectorAll('.goalnum:not(.out)');
    const slot = slots[slots.length - 1];
    if (slot) rollNumber(slot, `${r}/${GOAL}`);
    if (bump && MILESTONES.has(r) && !reduced.matches) {
      const burst = g.querySelector('.burst');
      burst.replaceChildren(...Array.from({ length: 10 }, (_, i) => {
        const p = el('i');
        p.style.setProperty('--a', `${i * 36}deg`);
        return p;
      }));
      g.classList.remove('pop');
      void g.offsetWidth;
      g.classList.add('pop');
    }
  }
  let status = REJECTION_STATUSES[0].text;
  for (const row of REJECTION_STATUSES) if (r >= row.min) status = row.text;
  const d = swipeDeck?.state;
  $('status-ticker').textContent = state.coupleActive && d
    ? `Secret round · card ${Math.min(d.cursor + 1, d.items.length)} of ${d.items.length}`
    : status;
  if (r >= GOAL && !state.milestone37Shown) {
    state.milestone37Shown = true;
    showToast('37 rejections achieved. “Me nah know. Surprise me nah.” 🏆', 5200);
  }
}

function addRejection() {
  state.rejections += 1;
  updateRejectionUI(true);
}

/* ---------------- Taste panels ---------------- */
function renderTaste(flash = false) {
  for (const list of $$('[data-taste-bars]')) {
    list.replaceChildren(...FLAVOR_DIMS.map((dim) => {
      const v = state.taste.w[dim];
      const pct = Math.min(50, (Math.abs(v) / 3) * 50);
      const fill = el('span', { className: `tbar-fill ${v >= 0 ? 'pos' : 'neg'}` });
      fill.style.width = `${pct}%`;
      fill.style.left = v >= 0 ? '50%' : `${50 - pct}%`;
      return el('li', { className: 'tbar', attrs: { 'aria-label': `${DIM_LABELS[dim].short}: ${v >= 0 ? '+' : ''}${v.toFixed(1)}` } }, [
        el('span', { text: DIM_LABELS[dim].short }),
        el('span', { className: 'tbar-track', attrs: { 'aria-hidden': 'true' } }, [fill])
      ]);
    }));
  }
  const line = explain(state.taste, state.recentNah, swipeDeck?.current() || null);
  for (const t of $$('.taste-explain')) {
    t.textContent = line;
    if (flash) { t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
  }
}

/* ---------------- Celebration ---------------- */
let party;
function celebrate(dish, from, mode) {
  recordSavedDate(dish, mode);
  party.celebrate(dish, { from, mode });
  if (state.profile.name) {
    const sub = $('party-sub');
    if (sub) sub.textContent = `Locked in for ${state.profile.name}.`;
  }
}

/* ---------------- Swipe deck ---------------- */
let renderTasteSoon = false;

function dishCard(dish, i, total, isTop) {
  const card = el('article', { attrs: { 'aria-label': dish.name } });
  card.append(
    photoFrame({ src: dish.photo, alt: dish.name, title: dish.name, eager: isTop, metaLeft: dish.tag, metaRight: `${i + 1} / ${total}` }),
    cardBody({ title: dish.name, vibe: dish.vibe, meta: [{ text: dish.prep }, { text: dish.mood }] })
  );
  return card;
}

const swipeDeck = createDeck({
  stack: $('card-stack'),
  renderCard: dishCard,
  yesLabel: 'Yes!',
  nopeLabel: 'Nah',
  onCommit: (dir, dish, d, rect) => {
    if (state.coupleActive) {
      if (dir === 'yes') (state.coupleRole === 'host' ? state.coupleHostYes : state.coupleGuestYes).add(dish.id);
      else state.rejections += 1;
      updateRejectionUI(dir === 'nope');
      return;
    }
    learn(state.taste, dish, dir);
    saveTaste(state.taste);
    if (dir === 'nope') {
      state.rejections += 1;
      state.recentNah.push(dish);
      if (state.recentNah.length > 3) state.recentNah.shift();
      rerank(state.taste, d.items, Math.max(d.cursor, 2));
      updateRejectionUI(true);
    } else {
      rerank(state.taste, d.items, Math.max(d.cursor, 2));
      updateRejectionUI(false);
      celebrate(dish, rect || $('btn-yes'), 'swipe');
    }
    renderTasteSoon = true;
  },
  onEmpty: (stack) => {
    if (state.coupleActive) {
      finishCoupleRound();
      return;
    }
    stack.append(el('div', { className: 'empty-deck' }, [
      el('h2', { text: state.rejections >= GOAL ? '37+ rejections. Legendary.' : 'You rejected the whole menu.' }),
      el('p', { text: 'Let the wheel decide, or reshuffle the deck and go again.' }),
      el('button', { className: 'btn pill', attrs: { type: 'button' }, on: { click: () => { setView('wheel'); setTimeout(spinWheel, 350); } } }, [icon('i-wheel'), el('span', { className: 't', text: 'Spin the wheel' })]),
      el('button', { className: 'btn ghost pill', attrs: { type: 'button' }, on: { click: () => swipeDeck.set(shuffle(getFilteredDishes())) } }, [icon('i-shuffle'), el('span', { className: 't', text: 'Reshuffle the deck' })])
    ]));
  },
  onRender: (d) => {
    $('btn-undo').disabled = d.history.length === 0;
    $('swipe-dock').classList.toggle('gone', d.cursor >= d.items.length);
    if (renderTasteSoon) {
      renderTasteSoon = false;
      renderTaste(true);
    }
    if (state.coupleActive) updateRejectionUI(false);
  }
});

function resetSwipeDeck() {
  const items = getFilteredDishes();
  if (state.taste.n > 0) rerank(state.taste, items, Math.min(2, items.length));
  swipeDeck.set(items);
  updateRejectionUI(false);
  renderTaste();
}

function undoSwipe() {
  const last = swipeDeck.undo();
  if (!last) return;
  if (last.dir === 'nope') {
    state.rejections = Math.max(0, state.rejections - 1);
    state.recentNah = state.recentNah.filter((x) => x !== last.item);
  } else if (state.coupleActive) {
    state.coupleHostYes.delete(last.item.id);
    state.coupleGuestYes.delete(last.item.id);
  }
  updateRejectionUI(false);
}

function setCategory(cat) {
  state.category = cat;
  for (const c of $$('#filter-row .chip')) {
    const on = c.dataset.cat === cat;
    c.classList.toggle('on', on);
    c.setAttribute('aria-pressed', String(on));
  }
  resetSwipeDeck();
  buildWheelDishes();
  if (state.view === 'wheel') drawWheel();
}

/* ---------------- Views + the spotlight dock ---------------- */
const bar = $('bar');
const spot = $('spot');
let spotKey = 'home';

function placeSpot(key = spotKey) {
  spotKey = key;
  const tab = bar.querySelector(`[data-tab="${key}"]`);
  if (!tab) return;
  const b = bar.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  if (!b.width) return;
  spot.style.setProperty('--sx', `${(t.left + t.width / 2 - b.left).toFixed(1)}px`);
  for (const x of $$('.tab', bar)) x.classList.toggle('lit', x === tab);
}

function setView(view, { push = true } = {}) {
  if (!VIEWS.includes(view)) view = 'home';
  if (state.coupleActive && view !== 'swipe') {
    showToast('Finish or exit your secret round first.');
    view = 'swipe';
  }
  const changed = state.view !== view;
  state.view = view;
  for (const v of $$('.view')) {
    const on = v.dataset.view === view;
    v.classList.toggle('on', on);
    v.inert = !on;
    if (on && changed) v.scrollTop = 0;
  }
  for (const t of $$('.tab[data-go]', bar)) {
    const on = t.dataset.go === view;
    t.classList.toggle('on', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  }
  placeSpot(view);
  if (push && !location.hash.startsWith('#m=')) history.replaceState(null, '', view === 'home' ? location.pathname : `#${view}`);
  if (view === 'wheel') {
    if (!state.wheelDishes.length) buildWheelDishes();
    requestAnimationFrame(() => drawWheel());
  }
}

/* ---------------- Home: Dot's hero deck ---------------- */
const NOTES = [
  {
    title: 'Dinner tonight?',
    lines: ['She said “anything.”', 'Want three dinners that', 'take 15 minutes flat?'],
    avatars: ['ch', 'cu', 'pp'],
    meta: '15 min',
    act: { label: 'Ask bot', icon: 'i-sparkle', run: (b) => bot.open('15-min Guyanese dinner', b) }
  },
  {
    title: 'Fridge to feast',
    lines: ['Snap your fridge.', 'I’ll plan six meals from', 'what you already have.'],
    avatarSrc: ['./assets/fridge/sample-1.jpg', './assets/dishes/r_friedrice.jpg?v=3.1', './assets/dishes/r_omelette.jpg?v=3.1'],
    meta: '3 steps',
    act: { label: 'Scan fridge', icon: 'i-camera', run: () => fridge.open() }
  },
  {
    title: 'Can’t agree?',
    lines: ['Swipe in secret, send', 'one link, see only the', 'dishes you both want.'],
    avatars: ['pz', 'su', 'bb'],
    meta: 'No sign-up',
    act: { label: 'Match', icon: 'i-match', run: () => setView('match') }
  }
];
const FINAL_NOTE = {
  title: 'Kitchen Bot',
  lines: ['Ask me anything about', 'dinner. Food talk only,', 'I promise.'],
  avatars: ['cr', 'db', 'fs'],
  meta: 'Haiku 5.5',
  act: { label: 'Ask bot', icon: 'i-sparkle', run: (b) => bot.open('', b) },
  final: true
};

function avatarStack(note) {
  const srcs = note.avatarSrc || (note.avatars || []).map((id) => `./assets/dishes/${id}.jpg?v=3.1`);
  return el('span', { className: 'avs', attrs: { 'aria-hidden': 'true' } }, srcs.map((src) => {
    const img = el('img', { attrs: { src, alt: '', decoding: 'async', loading: 'lazy' } });
    img.addEventListener('error', () => img.remove(), { once: true });
    return img;
  }));
}

function noteCard(note, i, total) {
  const card = el('article', { className: 'ncard', attrs: { 'aria-label': note.title } });
  const orb = el('span', { className: 'orb-face' }, [face()]);
  const star = el('button', { className: 'hc-star', attrs: { type: 'button', 'aria-label': 'Ask the kitchen bot' }, on: { click: (e) => bot.open('', e.currentTarget) } }, [icon('n-star')]);
  // One inline span: the browser wraps it into stacked apricot speech pills (box-decoration-break: clone).
  const speech = el('p', { className: 'speech' }, [el('span', { className: 'sl', text: note.lines.join(' ') })]);
  const act = el('button', { className: 'hc-act', attrs: { type: 'button' }, on: { click: (e) => note.act.run(e.currentTarget) } }, [
    el('span', { className: 'hc-ic' }, [icon(note.act.icon)]),
    el('span', { text: note.act.label })
  ]);
  card.append(
    el('div', { className: 'hc-top' }, [orb, el('h2', { text: note.title }), star]),
    el('div', { className: 'hc-mid' }, [el('span', { className: 'mini-dot' }, [face()]), speech]),
    el('div', { className: 'hc-foot' }, [
      el('span', { className: 'hc-meta' }, [avatarStack(note), el('span', { text: note.meta })]),
      act
    ])
  );
  if (!note.final) {
    const dots = el('span', { className: 'dots', attrs: { 'aria-hidden': 'true' } }, Array.from({ length: total }, (_, k) => el('i', { className: k === i ? 'on' : '' })));
    card.append(el('div', { className: 'nfoot' }, [dots, el('span', { className: 'swipe', text: 'Swipe for more' })]));
  }
  return card;
}

const homeDeck = { cursor: 0 };
function renderHomeDeck(first = false) {
  const deck = $('home-deck');
  deck.replaceChildren();
  deck.classList.toggle('first', first);
  if (homeDeck.cursor >= NOTES.length) {
    const card = noteCard(FINAL_NOTE, 0, 1);
    card.classList.add('top', 'settle');
    card.style.setProperty('--k', '0');
    deck.append(card);
    deck.classList.add('done');
    fillFaces(deck);
    return;
  }
  deck.classList.remove('done');
  const left = NOTES.length - homeDeck.cursor;
  for (let k = Math.min(2, left - 1); k >= 0; k--) {
    const note = NOTES[homeDeck.cursor + k];
    const card = noteCard(note, homeDeck.cursor + k, NOTES.length);
    card.style.setProperty('--k', String(k));
    if (k === 0) {
      card.classList.add('top');
      dragNote(card);
    } else {
      card.setAttribute('aria-hidden', 'true');
      card.inert = true;
    }
    deck.append(card);
  }
}

function flickNote(card, dir) {
  card.classList.remove('drag');
  card.classList.add('out');
  card.style.setProperty('--dx', `${dir * Math.max(420, innerWidth)}px`);
  card.style.setProperty('--dr', `${dir * 14}deg`);
  buzz(6);
  const deck = $('home-deck');
  for (const c of $$('.ncard:not(.out)', deck)) {
    const k = Number(c.style.getPropertyValue('--k')) || 0;
    if (k > 0) c.style.setProperty('--k', String(k - 1));
  }
  setTimeout(() => {
    homeDeck.cursor += 1;
    renderHomeDeck();
  }, reduced.matches ? 0 : 300);
}

function dragNote(card) {
  let x0 = 0; let y0 = 0; let dx = 0; let t0 = 0; let on = false; let locked = null; let moved = false;
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    on = true; locked = null; moved = false; dx = 0;
    x0 = e.clientX; y0 = e.clientY; t0 = performance.now();
  });
  card.addEventListener('pointermove', (e) => {
    if (!on) return;
    dx = e.clientX - x0;
    const dy = e.clientY - y0;
    if (locked === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      locked = Math.abs(dx) > Math.abs(dy);
      if (locked) { card.setPointerCapture?.(e.pointerId); card.classList.add('drag'); }
    }
    if (!locked) return;
    moved = true;
    card.style.setProperty('--dx', `${dx}px`);
    card.style.setProperty('--dr', `${Math.max(-10, Math.min(10, dx * 0.04))}deg`);
  });
  const end = () => {
    if (!on) return;
    on = false;
    if (!locked) return;
    const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
    if (Math.abs(dx) > 90 || (v > 0.55 && Math.abs(dx) > 36)) flickNote(card, Math.sign(dx) || 1);
    else {
      card.classList.remove('drag');
      card.style.setProperty('--dx', '0px');
      card.style.setProperty('--dr', '0deg');
    }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
  card.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  card.tabIndex = 0;
  card.addEventListener('keydown', (e) => {
    if (e.target !== card) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); flickNote(card, e.key === 'ArrowLeft' ? -1 : 1); }
  });
}

/* ---------------- Home: white pill dish rows ---------------- */
const POPULAR = ['cu', 'pp', 'ch', 'cr', 'pz', 'fs'];
function renderHomeRows() {
  const byId = new Map(DISHES.map((d) => [d.id, d]));
  $('home-strip').replaceChildren(...POPULAR.map((id) => byId.get(id)).filter(Boolean).map((dish, i) => {
    const img = el('span', { className: `ring${i % 2 ? ' alt' : ''}` }, [photoFrame({ src: dish.photo, alt: '', title: dish.name })]);
    const lock = el('button', { className: 'pchip ic', attrs: { type: 'button', 'aria-label': `Lock ${dish.name} for dinner` }, on: { click: (e) => celebrate(dish, e.currentTarget, 'home') } }, [icon('n-lock')]);
    const swipe = el('button', { className: 'pchip', text: 'Swipe', attrs: { type: 'button', 'aria-label': `Swipe from ${dish.name}` }, on: { click: () => swipeFrom(dish) } });
    return el('article', { className: 'pcard prow', attrs: { 'aria-label': dish.name } }, [
      img,
      el('div', { className: 'pc-mid' }, [
        el('h3', { text: dish.name }),
        el('p', { className: 'pc-meta' }, [icon('n-clock'), el('span', { text: `${dish.prep} · ${dish.tag.replace(' classic', '')}` })])
      ]),
      el('div', { className: 'pc-acts' }, [lock, swipe])
    ]);
  }));
}

function swipeFrom(dish) {
  if (state.coupleActive) { setView('swipe'); return; }
  if (state.category !== 'all') setCategory('all');
  const items = getFilteredDishes();
  const at = items.findIndex((d) => d.id === dish.id);
  if (at > 0) items.unshift(...items.splice(at, 1));
  swipeDeck.set(items);
  updateRejectionUI(false);
  setView('swipe');
}

/* ---------------- Couple match (#m=<base64url JSON>) ---------------- */
function sanitizePartnerName(raw) {
  const cleaned = String(raw || '').trim().slice(0, 24);
  return SAFE_NAME_RE.test(cleaned) ? cleaned : '';
}

function encodeCouplePayload(name, deckIds, yesIds) {
  const bytes = new TextEncoder().encode(JSON.stringify({ n: sanitizePartnerName(name), d: deckIds, y: yesIds }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCouplePayload(token) {
  if (!token || token.length > 900 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const pad = token.length % 4 ? '='.repeat(4 - (token.length % 4)) : '';
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!parsed || !Array.isArray(parsed.d) || !Array.isArray(parsed.y)) return null;
    const valid = new Set(DISHES.map((d) => d.id));
    const deck = [...new Set(parsed.d.filter((id) => typeof id === 'string' && valid.has(id)))].slice(0, 30);
    const yes = parsed.y.filter((id) => typeof id === 'string' && deck.includes(id)).slice(0, 30);
    if (deck.length < 3) return null;
    return { name: sanitizePartnerName(typeof parsed.n === 'string' ? parsed.n : ''), deckIds: deck, yesIds: yes };
  } catch {
    return null;
  }
}

function showCouplePanel(which) {
  $('couple-setup').hidden = which !== 'setup';
  $('couple-share').hidden = which !== 'share';
  $('couple-results').hidden = which !== 'results';
}

function enterCoupleRound(role, deck, title, sub) {
  state.coupleActive = true;
  state.coupleRole = role;
  $('partner-banner-title').textContent = title;
  $('partner-banner-sub').textContent = sub;
  $('partner-banner').hidden = false;
  $('filter-row').hidden = true;
  setView('swipe', { push: false });
  swipeDeck.set(deck);
  updateRejectionUI(false);
}

function startCoupleHostRound() {
  state.coupleHostName = sanitizePartnerName($('partner-name-input').value);
  state.coupleHostYes = new Set();
  state.coupleGuestYes = new Set();
  const pool = state.category === 'all' ? [...DISHES] : DISHES.filter((d) => d.category === state.category);
  const chosen = shuffle(pool).slice(0, Math.min(state.coupleRoundSize, pool.length));
  state.coupleDeckIds = chosen.map((d) => d.id);
  enterCoupleRound('host', chosen, 'Secret round', `Tap Yes on everything you’d actually eat (${chosen.length} dishes).`);
}

function startCoupleGuest(decoded) {
  const byId = new Map(DISHES.map((d) => [d.id, d]));
  state.coupleHostName = decoded.name || 'Your partner';
  state.coupleHostYes = new Set(decoded.yesIds);
  state.coupleGuestYes = new Set();
  state.coupleDeckIds = decoded.deckIds;
  const deck = decoded.deckIds.map((id) => byId.get(id)).filter(Boolean);
  enterCoupleRound('guest', deck, `${state.coupleHostName} already swiped`, `Swipe these ${deck.length} blind. We’ll reveal every shared pick.`);
}

function leaveCoupleUI() {
  state.coupleActive = false;
  $('partner-banner').hidden = true;
  $('filter-row').hidden = false;
}

function finishCoupleRound() {
  const role = state.coupleRole;
  leaveCoupleUI();
  setView('match', { push: false });

  if (role === 'host') {
    const yes = [...state.coupleHostYes];
    const token = encodeCouplePayload(state.coupleHostName, state.coupleDeckIds, yes);
    const shareUrl = `${location.origin}${location.pathname}#m=${token}`;
    $('couple-share-title').textContent = yes.length === 0
      ? 'Bold. You rejected every single one.'
      : `You approved ${yes.length} of ${state.coupleDeckIds.length} dishes.`;
    $('couple-link-output').value = shareUrl;
    const wa = `You said “anything” 👀 Swipe on my link in secret so we see what we BOTH want: ${shareUrl}`;
    $('wa-couple-link').href = `https://wa.me/?text=${encodeURIComponent(wa)}`;
    showCouplePanel('share');
    resetSwipeDeck();
    return;
  }

  const byId = new Map(DISHES.map((d) => [d.id, d]));
  const mutual = state.coupleDeckIds.filter((id) => state.coupleHostYes.has(id) && state.coupleGuestYes.has(id)).map((id) => byId.get(id)).filter(Boolean);
  const list = $('couple-match-list');
  list.replaceChildren();
  if (mutual.length) {
    $('couple-res-eyebrow').textContent = `${mutual.length} shared pick${mutual.length === 1 ? '' : 's'}`;
    $('couple-res-title').textContent = 'You two actually agreed.';
    $('couple-res-sub').textContent = `${state.coupleHostName} and you both said yes to:`;
    $('tiebreak-spin-btn').hidden = mutual.length < 2;
    for (const dish of mutual) {
      list.append(el('div', { className: 'match-row' }, [
        photoFrame({ src: dish.photo, alt: '', title: dish.name }),
        el('div', {}, [el('strong', { text: dish.name }), el('span', { text: dish.tag })]),
        el('button', { className: 'lockbtn', attrs: { type: 'button', 'aria-label': `Lock ${dish.name} for dinner` }, on: { click: (e) => celebrate(dish, e.currentTarget, 'match') } }, [icon('i-check'), el('span', { text: 'Lock' })])
      ]));
    }
    state.wheelDishes = mutual.slice(0, 8);
    renderWheelStrip();
  } else {
    $('couple-res-eyebrow').textContent = 'Zero shared picks';
    $('couple-res-title').textContent = 'Zero matches. Back to “anything.”';
    $('couple-res-sub').textContent = `${state.coupleHostName} and you agreed on nothing. Let the wheel end it.`;
    $('tiebreak-spin-btn').hidden = false;
    buildWheelDishes();
  }
  showCouplePanel('results');
  if (location.hash.startsWith('#m=')) history.replaceState(null, '', `${location.pathname}#match`);
  resetSwipeDeck();
}

function exitCoupleMode() {
  state.coupleRole = null;
  leaveCoupleUI();
  if (location.hash.startsWith('#m=')) history.replaceState(null, '', location.pathname);
  showCouplePanel('setup');
  resetSwipeDeck();
  setView('swipe');
}

/* ---------------- Wheel ---------------- */
const WHEEL_COLORS = ['#7B162E', '#F5AC72', '#177E58', '#181416', '#E0345B', '#EFE7DC', '#5E0F22', '#2F6B55'];
const LIGHT_SLICES = new Set(['#F5AC72', '#EFE7DC']);

function buildWheelDishes() {
  state.wheelDishes = shuffle(getFilteredDishes()).slice(0, 8);
  $('wheel-hint').textContent = '';
  renderWheelStrip();
}

function renderWheelStrip(win = -1) {
  const strip = $('wheel-strip');
  strip.replaceChildren();
  state.wheelDishes.forEach((d, i) => {
    if (!d.photo) return;
    const img = el('img', { className: i === win ? 'win' : '', attrs: { src: d.photo, alt: '', loading: 'lazy', decoding: 'async' } });
    img.addEventListener('error', () => img.remove(), { once: true });
    strip.append(img);
  });
}

function drawWheel(highlight = -1) {
  const canvas = $('wheel-canvas');
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const size = Math.max(240, Math.round(rect.width));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const dishes = state.wheelDishes;
  if (!dishes.length) return;
  const c = size / 2;
  const radius = c - 10;
  const arc = (Math.PI * 2) / dishes.length;
  const fontPx = Math.max(12, Math.round(size / 34));

  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(state.wheelAngle);
  dishes.forEach((dish, i) => {
    const fill = WHEEL_COLORS[i % WHEEL_COLORS.length];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, i * arc, (i + 1) * arc);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (highlight === i) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F6F4F1';
    ctx.stroke();

    ctx.save();
    const mid = i * arc + arc / 2;
    ctx.rotate(mid);
    const worldAngle = (((mid + state.wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const flip = worldAngle > Math.PI / 2 && worldAngle < Math.PI * 1.5;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = LIGHT_SLICES.has(fill) ? '#140A0D' : '#F6F4F1';
    ctx.font = `600 ${fontPx}px "Inter Tight", system-ui, sans-serif`;
    const maxW = radius - size * 0.17;
    let label = dish.name;
    while (ctx.measureText(label).width > maxW && label.length > 4) label = `${label.slice(0, -2)}…`;
    if (flip) {
      ctx.rotate(Math.PI);
      ctx.textAlign = 'left';
      ctx.fillText(label, -(radius - 16), 0);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(label, radius - 16, 0);
    }
    ctx.restore();
  });
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#141214';
  ctx.stroke();
  ctx.restore();

  const hub = size * 0.09;
  ctx.beginPath();
  ctx.arc(c, c, hub, 0, Math.PI * 2);
  ctx.fillStyle = '#F6F4F1';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#141214';
  ctx.stroke();
  ctx.fillStyle = '#7B162E';
  ctx.font = `400 ${Math.round(hub * 1.1)}px "Instrument Serif", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A.', c, c + 2);
}

function spinWheel() {
  if (state.wheelSpinning) return;
  if (!state.wheelDishes.length) buildWheelDishes();
  if (!state.wheelDishes.length) return;
  state.wheelSpinning = true;
  const btn = $('spin-wheel-btn');
  btn.disabled = true;
  $('wheel-hint').textContent = 'Spinning…';
  $('wheel-strip').classList.add('spinning');
  const start = state.wheelAngle;
  const target = start + (5 + Math.random() * 3) * Math.PI * 2;
  const duration = reduced.matches ? 400 : 3400;
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3.6);
    state.wheelAngle = start + (target - start) * eased;
    drawWheel();
    if (p < 1) {
      requestAnimationFrame(tick);
      return;
    }
    const n = state.wheelDishes.length;
    const arc = (Math.PI * 2) / n;
    const norm = ((((-Math.PI / 2) - state.wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idx = Math.floor(norm / arc) % n;
    drawWheel(idx);
    $('wheel-strip').classList.remove('spinning');
    renderWheelStrip(idx);
    state.wheelSpinning = false;
    btn.disabled = false;
    const dish = state.wheelDishes[idx];
    $('wheel-hint').textContent = `Landed on ${dish.name}.`;
    setTimeout(() => celebrate(dish, $('wheel-canvas'), 'wheel'), 420);
  };
  requestAnimationFrame(tick);
}

/* ---------------- Your spots ---------------- */
function renderCustomList() {
  const list = $('custom-list');
  list.replaceChildren();
  $('custom-list-wrap').hidden = state.customDishes.length === 0;
  for (const dish of state.customDishes) {
    list.append(el('li', {}, [
      el('span', { text: dish.name }),
      el('button', {
        className: 'textbtn sm',
        text: 'Remove',
        attrs: { type: 'button', 'aria-label': `Remove ${dish.name}` },
        on: {
          click: () => {
            state.customDishes = state.customDishes.filter((d) => d.id !== dish.id);
            saveCustomDishes();
            renderCustomList();
            resetSwipeDeck();
          }
        }
      })
    ]));
  }
}

/* ---------------- Theme: light / dark / auto ---------------- */
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function themePref() {
  try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch { return 'auto'; }
}
function applyTheme(pref, animate = false) {
  const dark = pref === 'dark' || (pref === 'auto' && darkQuery.matches);
  const root = document.documentElement;
  if (animate && !reduced.matches) {
    root.classList.add('theming');
    setTimeout(() => root.classList.remove('theming'), 420);
  }
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141012' : '#F6F4F1');
  for (const b of $$('[data-theme-pick]')) b.setAttribute('aria-pressed', String(b.dataset.themePick === pref));
}
function setTheme(pref) {
  try { localStorage.setItem(THEME_KEY, pref); } catch { /* private mode */ }
  applyTheme(pref, true);
}

/* ---------------- Welcome (first run) ---------------- */
function buildWelcomeArt() {
  const photos = shuffle(DISHES.map((d) => d.photo));
  const cols = 4;
  const per = 5;
  const grid = el('div', { className: 'wl-grid' });
  for (let c = 0; c < cols; c++) {
    const set = photos.slice(c * per, c * per + per);
    const col = el('div', { className: 'wl-col' });
    for (const src of [...set, ...set]) {
      const img = el('img', { attrs: { src, alt: '', decoding: 'async' } });
      img.addEventListener('error', () => img.remove(), { once: true });
      col.append(img);
    }
    grid.append(col);
  }
  $('wl-art').replaceChildren(grid);
}

function showWelcome() {
  const w = $('welcome');
  if (!$('wl-art').firstChild) buildWelcomeArt();
  w.hidden = false;
  w.classList.remove('bye');
  void w.offsetWidth;
  w.classList.add('on');
  $('views').inert = true;
  bar.inert = true;
}

function hideWelcome() {
  const w = $('welcome');
  try { localStorage.setItem(WELCOME_KEY, '1'); } catch { /* private mode */ }
  w.classList.add('bye');
  $('views').inert = false;
  bar.inert = false;
  setTimeout(() => {
    w.hidden = true;
    w.classList.remove('on', 'bye');
    placeSpot();
  }, reduced.matches ? 0 : 480);
}

function seenWelcome() {
  try { return localStorage.getItem(WELCOME_KEY) === '1'; } catch { return true; }
}

/* ---------------- Modules ---------------- */
const fridge = initFridge({
  getDislikedTags: () => dislikedDims(state.taste),
  onLock: (dish, btn) => celebrate(dish, btn, 'fridge'),
  onReject: () => addRejection()
});

const bot = (() => {
  const b = initBot({
    getContext: () => ({ ingredients: fridge.getIngredients(), rejections: state.rejections, dislikedTags: dislikedDims(state.taste) }),
    onLock: (dish, btn) => celebrate(dish, btn, 'bot')
  });
  return { open: (prefill = '') => b.open(prefill), ask: b.ask };
})();

party = initParty({
  getRejections: () => state.rejections,
  getLeanings: () => topLeanings(state.taste, 2),
  onVeto: (c) => {
    if (!c) return;
    state.rejections += 1;
    if (c.mode === 'swipe') {
      learn(state.taste, c.dish, 'nope');
      learn(state.taste, c.dish, 'nope');
      saveTaste(state.taste);
      state.recentNah.push(c.dish);
      if (state.recentNah.length > 3) state.recentNah.shift();
      renderTaste(true);
    }
    updateRejectionUI(true);
    showToast('Vetoed. Counter updated.');
    if (c.mode === 'wheel') setTimeout(spinWheel, 350);
  },
  onClose: () => placeSpot(state.view)
});

/* ---------------- Events ---------------- */
function bindEvents() {
  bindSheetChrome();

  // One delegated click handler for every data-* action in the page.
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-go], [data-fridge], [data-bot], [data-open], [data-reset-taste], [data-theme-pick]');
    if (!t) return;
    if (t.dataset.go) {
      const s = topSheet();
      if (s) closeSheet(s);
      setView(t.dataset.go);
      if (t.hasAttribute('data-spin')) setTimeout(spinWheel, 420);
    } else if (t.dataset.fridge) {
      fridge.open({ sample: t.dataset.fridge === 'sample' });
      placeSpot('scan');
    } else if (t.dataset.bot) {
      bot.open(t.dataset.ask || '');
    } else if (t.dataset.open) {
      const id = t.dataset.open;
      if (id === 's-add') renderCustomList();
      if (id === 's-taste') renderTaste();
      if (id === 's-settings') updateAccountSub();
      if (id === 's-account') renderAccountSheet();
      openSheet(id, id === 's-add' ? $('custom-name') : id === 's-account' ? $('profile-name') : null);
    } else if (t.hasAttribute('data-reset-taste')) {
      state.taste = resetTaste();
      state.recentNah = [];
      resetSwipeDeck();
      showToast('Taste reset. Fried chicken gets a fresh chance.');
    } else if (t.dataset.themePick) {
      setTheme(t.dataset.themePick);
    }
  });
  onSheetClose($('s-fridge'), () => placeSpot(state.view));

  for (const c of $$('#filter-row .chip')) c.addEventListener('click', () => setCategory(c.dataset.cat));
  $('btn-nope').addEventListener('click', () => swipeDeck.commit('nope'));
  $('btn-yes').addEventListener('click', () => swipeDeck.commit('yes'));
  $('btn-undo').addEventListener('click', undoSwipe);
  $('exit-partner-btn').addEventListener('click', exitCoupleMode);

  // Couple setup
  $('round-size-group').addEventListener('click', (e) => {
    const b = e.target.closest('[data-size]');
    if (!b) return;
    for (const x of $$('#round-size-group .chip')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
    state.coupleRoundSize = Number(b.dataset.size) || 10;
  });
  $('start-couple-btn').addEventListener('click', startCoupleHostRound);
  $('copy-couple-link').addEventListener('click', async () => {
    const input = $('couple-link-output');
    try {
      await navigator.clipboard.writeText(input.value);
      showToast('Link copied.');
    } catch {
      input.select();
      showToast('Select the link and copy it.');
    }
  });
  $('reset-couple-btn').addEventListener('click', () => showCouplePanel('setup'));
  $('new-couple-from-res').addEventListener('click', () => showCouplePanel('setup'));
  $('tiebreak-spin-btn').addEventListener('click', () => {
    setView('wheel');
    setTimeout(spinWheel, 300);
  });

  // Wheel
  $('spin-wheel-btn').addEventListener('click', spinWheel);
  $('reload-wheel-btn').addEventListener('click', () => {
    if (state.wheelSpinning) return;
    buildWheelDishes();
    drawWheel();
  });

  // Add a spot
  $('custom-cat').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat-pick]');
    if (!b) return;
    for (const x of $$('#custom-cat .chip')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
  });
  $('s-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('custom-name').value.replace(/\s+/g, ' ').trim().slice(0, 44);
    if (!name) { $('custom-name').focus(); return; }
    const vibe = $('custom-vibe').value.trim().slice(0, 80) || 'Added straight to your personal deck.';
    const pick = $('custom-cat').querySelector('[aria-pressed="true"]')?.dataset.catPick;
    const cat = ['guyanese', 'quick', 'datenight'].includes(pick) ? pick : 'guyanese';
    state.customDishes.unshift(customDish(name, vibe, cat, `u${Date.now().toString(36).slice(-6)}`));
    state.customDishes = state.customDishes.slice(0, 25);
    saveCustomDishes();
    $('custom-name').value = '';
    $('custom-vibe').value = '';
    renderCustomList();
    resetSwipeDeck();
    showToast(`Added “${name}” to your deck.`);
  });

  // Optional Profile & Saved Dates
  $('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.profile.name = $('profile-name').value.replace(/\s+/g, ' ').trim().slice(0, 28);
    saveProfile();
    updateAccountSub();
    showToast(state.profile.name ? `Saved profile for ${state.profile.name}.` : 'Profile name cleared — still works without sign-in.');
  });
  $('clear-dates-btn').addEventListener('click', () => {
    state.savedDates = [];
    saveSavedDates();
    renderAccountSheet();
    showToast('Saved dinner nights cleared.');
  });
  $('copy-sync-btn').addEventListener('click', async () => {
    const code = buildSyncCode();
    try {
      await navigator.clipboard.writeText(code);
      showToast('Backup code copied. Paste it on another phone anytime.');
    } catch {
      $('sync-code-input').value = code;
      $('sync-code-input').select();
      showToast('Backup code ready — select & copy it.');
    }
  });
  $('restore-sync-btn').addEventListener('click', () => {
    const ok = applySyncCode($('sync-code-input').value);
    if (ok) {
      $('sync-code-input').value = '';
      showToast('Profile, taste & saved nights restored.');
    } else {
      showToast('That doesn’t look like a valid ANY1 backup code.');
    }
  });

  // Settings
  $('replay-welcome').addEventListener('click', () => {
    closeSheet('s-settings');
    showWelcome();
  });
  darkQuery.addEventListener('change', () => { if (themePref() === 'auto') applyTheme('auto', true); });

  // Welcome
  $('wl-go').addEventListener('click', hideWelcome);

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (party.isOn()) { party.close(); return; }
      if (!$('welcome').hidden) { hideWelcome(); return; }
      const s = topSheet();
      if (s) { closeSheet(s); return; }
    }
    if (topSheet()) {
      if (e.key === 'ArrowLeft') fridge.deckKey('nope');
      else if (e.key === 'ArrowRight') fridge.deckKey('yes');
      return;
    }
    if (party.isOn() || !$('welcome').hidden) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.target.closest?.('button, a, .ncard') && (e.key === 'Enter' || e.key === ' ' || e.target.classList?.contains('ncard'))) return;
    if (state.view === 'swipe') {
      if (e.key === 'ArrowLeft') swipeDeck.commit('nope');
      else if (e.key === 'ArrowRight') swipeDeck.commit('yes');
      else if (e.key.toLowerCase() === 'z') undoSwipe();
    }
  });

  let raf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      placeSpot();
      if (state.view === 'wheel' && !state.wheelSpinning) drawWheel();
    });
  });
}

/* ---------------- Boot ---------------- */
function greet() {
  const h = new Date().getHours();
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(new Date());
  const part = h < 11 ? 'morning' : h < 16 ? 'afternoon' : h < 21 ? 'evening' : 'night';
  $('home-date').textContent = `${day} ${part}`;
}

function init() {
  applyTheme(themePref());
  fillFaces();
  greet();
  bindEvents();
  renderHomeDeck(true);
  fillFaces($('home-deck'));
  renderHomeRows();
  resetSwipeDeck();
  buildWheelDishes();

  const hash = location.hash;
  let guest = false;
  if (hash.startsWith('#m=')) {
    const decoded = decodeCouplePayload(hash.slice(3));
    if (decoded) {
      startCoupleGuest(decoded);
      guest = true;
    } else {
      showToast('That match link looks broken or expired. Starting fresh.');
      history.replaceState(null, '', location.pathname);
    }
  }
  if (!guest) {
    const m = hash.replace('#', '');
    setView(VIEWS.includes(m) ? m : 'home', { push: false });
  }
  for (const v of $$('.view')) v.inert = !v.classList.contains('on');

  // Place the beam without animating, then let it glide from here on.
  requestAnimationFrame(() => {
    placeSpot();
    requestAnimationFrame(() => bar.classList.add('ready'));
  });
  document.fonts?.ready.then(() => placeSpot());

  if (!seenWelcome() && !guest) showWelcome();
}

init();
