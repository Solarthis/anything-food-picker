import { DISHES, REJECTION_STATUSES } from './dishes.js';

const STORAGE_KEY = 'mat_anything_custom_dishes_v1';
const SAFE_ID_RE = /^[a-z0-9_-]{1,24}$/i;
const SAFE_NAME_RE = /^[\p{L}\p{N} .,'’&-]{1,24}$/u;

// --- Clean vector culinary icons (static trusted SVG paths only, zero user input) ---
const ICON_PATHS = {
  drumstick: '<path d="M16.5 4.5a4.5 4.5 0 0 1 3 7.85l-6.6 5.9a3.5 3.5 0 0 1-4.8-.15l-.2-.2a3.5 3.5 0 0 1-.15-4.8l5.9-6.6a4.48 4.48 0 0 1 2.85-2Z"/><path d="m7.9 16.1-2.4 2.4a1.5 1.5 0 1 1-2.12-2.12 1.5 1.5 0 1 1-2.12 2.12"/>',
  fish: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C5.4 9.5 3.6 8.5 2 8.5c.6 1.5.6 5.5 0 7 1.6 0 3.4-1 5-2.17"/>',
  pot: '<path d="M3 10h18"/><path d="M5 10v6a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4v-6"/><path d="M2 10h2"/><path d="M20 10h2"/><path d="M9 6c0-1 .8-2 0-3"/><path d="M15 6c0-1 .8-2 0-3"/>',
  noodles: '<path d="M4 12h16"/><path d="M5 12a7 7 0 0 0 14 0"/><path d="M8 19h8"/><path d="M9 12V5"/><path d="M13 12V4"/><path d="M17 12V6"/><path d="M7 5l12-2"/>',
  bowl: '<path d="M4 11h16a8 8 0 0 1-16 0Z"/><path d="M9 19h6"/><path d="M8 7c0-1 1-2 0-3"/><path d="M12 7c0-1 1-2 0-3"/><path d="M16 7c0-1 1-2 0-3"/>',
  snack: '<circle cx="9" cy="14" r="4"/><circle cx="16" cy="13" r="4"/><circle cx="12.5" cy="8.5" r="3.5"/>',
  pizza: '<path d="m12 3 9 17a17.5 17.5 0 0 1-18 0Z"/><path d="M5.4 15.5a13 13 0 0 0 13.2 0"/><circle cx="12" cy="11" r="1"/><circle cx="10" cy="15" r="1"/><circle cx="14.5" cy="14.5" r="1"/>',
  burger: '<path d="M4 11a8 8 0 0 1 16 0Z"/><path d="M3 14h18"/><path d="M4 17h16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>',
  grill: '<path d="M5 10h14a7 7 0 0 1-14 0Z"/><path d="M8 17l-2 4"/><path d="M16 17l2 4"/><path d="M8 6c0-1 .8-2 0-3"/><path d="M12 6c0-1 .8-2 0-3"/><path d="M16 6c0-1 .8-2 0-3"/>',
  taco: '<path d="M3 17a9 9 0 0 1 18 0Z"/><path d="M6 17a6 6 0 0 1 12 0"/><circle cx="9.5" cy="13.5" r=".8"/><circle cx="14.5" cy="13.5" r=".8"/>',
  sushi: '<rect x="3" y="9" width="18" height="8" rx="4"/><ellipse cx="12" cy="9" rx="9" ry="3"/><circle cx="12" cy="9" r="1.5"/>',
  wrap: '<path d="m5 15 9-9a4 4 0 0 1 5.66 5.66l-9 9A4 4 0 0 1 5 15Z"/><path d="m11 9 4 4"/>',
  waffle: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M4 10h16"/><path d="M4 14h16"/><path d="M10 4v16"/><path d="M14 4v16"/>',
  dessert: '<path d="M7 11a5 5 0 0 1 10 0Z"/><path d="m8 11 4 10 4-10"/><circle cx="12" cy="5" r="1.2"/>'
};

function createIconSvg(iconName, color, size = 56) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', color);
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  // ICON_PATHS contains exclusively hardcoded static SVG strings.
  svg.innerHTML = ICON_PATHS[iconName] || ICON_PATHS.bowl;
  return svg;
}

// --- State ---
const state = {
  mode: 'swipe',
  category: 'all',
  customDishes: loadCustomDishes(),
  deck: [],
  cursor: 0,
  history: [],
  rejections: 0,
  milestone37Shown: false,
  currentWinner: null,
  // Couple match state
  coupleActive: false,
  coupleRole: null, // 'host' | 'guest'
  coupleRoundSize: 10,
  coupleHostName: '',
  coupleHostYes: new Set(),
  coupleGuestYes: new Set(),
  coupleDeckIds: [],
  // Wheel state
  wheelDishes: [],
  wheelAngle: 0,
  wheelSpinning: false
};

// --- DOM Refs ---
const $ = (id) => document.getElementById(id);
const els = {
  rejBadge: $('rejection-badge'),
  rejCount: $('rejection-count'),
  statusTicker: $('status-ticker'),
  cardStack: $('card-stack'),
  swipeDock: $('swipe-dock'),
  btnUndo: $('btn-undo'),
  btnNope: $('btn-nope'),
  btnYes: $('btn-yes'),
  filterRow: $('filter-row'),
  partnerBanner: $('partner-banner'),
  partnerBannerTitle: $('partner-banner-title'),
  partnerBannerSub: $('partner-banner-sub'),
  exitPartnerBtn: $('exit-partner-btn'),
  views: {
    swipe: $('view-swipe'),
    couple: $('view-couple'),
    wheel: $('view-wheel')
  },
  // Couple
  coupleSetup: $('couple-setup'),
  coupleShare: $('couple-share'),
  coupleResults: $('couple-results'),
  partnerNameInput: $('partner-name-input'),
  startCoupleBtn: $('start-couple-btn'),
  coupleShareTitle: $('couple-share-title'),
  coupleLinkOutput: $('couple-link-output'),
  copyCoupleLink: $('copy-couple-link'),
  waCoupleLink: $('wa-couple-link'),
  resetCoupleBtn: $('reset-couple-btn'),
  coupleResEyebrow: $('couple-res-eyebrow'),
  coupleResTitle: $('couple-res-title'),
  coupleResSub: $('couple-res-sub'),
  coupleMatchList: $('couple-match-list'),
  tiebreakSpinBtn: $('tiebreak-spin-btn'),
  newCoupleFromRes: $('new-couple-from-res'),
  // Wheel
  wheelCanvas: $('wheel-canvas'),
  spinWheelBtn: $('spin-wheel-btn'),
  wheelHint: $('wheel-hint'),
  // Winner Modal
  winnerModal: $('winner-modal'),
  winnerEyebrow: $('winner-eyebrow'),
  winnerIconWrap: $('winner-icon-wrap'),
  winnerTitle: $('winner-title'),
  winnerVibe: $('winner-vibe'),
  winnerStat: $('winner-stat'),
  winnerMapsLink: $('winner-maps-link'),
  winnerWaLink: $('winner-wa-link'),
  winnerVetoBtn: $('winner-veto-btn'),
  winnerCloseBtn: $('winner-close-btn'),
  // Add Modal
  addModal: $('add-modal'),
  openAddBtn: $('open-add-btn'),
  closeAddBtn: $('close-add-btn'),
  addDishForm: $('add-dish-form'),
  customName: $('custom-name'),
  customVibe: $('custom-vibe'),
  customCat: $('custom-cat'),
  customListWrap: $('custom-list-wrap'),
  customList: $('custom-list'),
  toast: $('toast'),
  confettiCanvas: $('confetti-canvas')
};

// --- Storage Helpers (Strict validation, zero secrets) ---
function loadCustomDishes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 44)
      .slice(0, 25)
      .map((d, idx) => ({
        id: SAFE_ID_RE.test(String(d.id || '')) ? String(d.id) : `u${idx}`,
        name: String(d.name).trim().slice(0, 44),
        category: ['guyanese', 'quick', 'datenight'].includes(d.category) ? d.category : 'guyanese',
        tag: 'Your Spot',
        vibe: typeof d.vibe === 'string' && d.vibe.trim() ? d.vibe.trim().slice(0, 80) : 'Added straight to your personal deck.',
        prep: 'Custom pick',
        mood: 'House favorite',
        icon: 'bowl',
        accent: '#7B162E',
        maps: `${String(d.name).trim().slice(0, 44)} near me`,
        custom: true
      }));
  } catch {
    return [];
  }
}

function saveCustomDishes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.customDishes));
  } catch {
    // Ignore storage quota errors in private mode.
  }
}

function getAllDishes() {
  return [...state.customDishes, ...DISHES];
}

function getFilteredDishes(cat = state.category) {
  const all = getAllDishes();
  if (cat === 'all') return all;
  return all.filter((d) => d.category === cat);
}

// --- Toast ---
let toastTimer = null;
function showToast(msg, ms = 3200) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), ms);
}

// --- Rejection Counter & Status ---
function updateRejectionUI(bump = false) {
  els.rejCount.textContent = String(state.rejections);
  els.rejBadge.classList.toggle('danger', state.rejections >= 10);
  if (bump) {
    els.rejBadge.classList.remove('bump');
    void els.rejBadge.offsetWidth;
    els.rejBadge.classList.add('bump');
    setTimeout(() => els.rejBadge.classList.remove('bump'), 220);
  }

  let status = REJECTION_STATUSES[0].text;
  for (const row of REJECTION_STATUSES) {
    if (state.rejections >= row.min) status = row.text;
  }
  els.statusTicker.textContent = state.coupleActive
    ? `Secret round · Card ${Math.min(state.cursor + 1, state.deck.length)} of ${state.deck.length}`
    : status;

  if (state.rejections === 37 && !state.milestone37Shown) {
    state.milestone37Shown = true;
    showToast('37 REJECTIONS! “Me nah know. Surprise me nah.” 🏆', 4800);
    fireConfetti();
  }
}

// --- Mode & Category Switching ---
function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-tab').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  Object.entries(els.views).forEach(([k, el]) => {
    el.classList.toggle('hidden', k !== mode);
    el.classList.toggle('active', k === mode);
  });

  els.filterRow.classList.toggle('hidden', state.coupleActive);

  if (mode === 'wheel') {
    buildWheelDishes();
    drawWheel();
  }
}

function setCategory(cat) {
  state.category = cat;
  document.querySelectorAll('.filter-chips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.cat === cat);
  });
  resetSwipeDeck();
  if (state.mode === 'wheel') {
    buildWheelDishes();
    drawWheel();
  }
}

function resetSwipeDeck() {
  state.deck = [...getFilteredDishes()];
  state.cursor = 0;
  state.history = [];
  renderStack();
  updateRejectionUI(false);
}

// --- Card Stack Rendering & Drag Physics ---
function buildCardElement(dish, idx, depth) {
  const card = document.createElement('article');
  card.className = 'food-card';
  if (depth === 1) card.classList.add('behind-1');
  if (depth === 2) card.classList.add('behind-2');
  card.dataset.id = dish.id;

  // Stamps
  const nopeStamp = document.createElement('div');
  nopeStamp.className = 'swipe-stamp stamp-nope';
  nopeStamp.textContent = 'REJECTED';

  const yesStamp = document.createElement('div');
  yesStamp.className = 'swipe-stamp stamp-yes';
  yesStamp.textContent = state.coupleActive ? 'PICKED ✓' : 'YES!';

  // Top bar
  const top = document.createElement('div');
  top.className = 'card-top-bar';

  const tag = document.createElement('span');
  tag.className = 'card-tag';
  tag.style.background = dish.accent;
  tag.textContent = dish.tag;

  const counter = document.createElement('span');
  counter.className = 'card-index';
  counter.textContent = `${idx + 1} / ${state.deck.length}`;
  top.append(tag, counter);

  // Editorial Art Stage
  const art = document.createElement('div');
  art.className = 'card-art-stage';
  art.style.background = `linear-gradient(145deg, ${dish.accent}1E 0%, ${dish.accent}0A 100%)`;

  const ring = document.createElement('div');
  ring.className = 'card-art-ring';
  ring.appendChild(createIconSvg(dish.icon, dish.accent, 58));
  art.appendChild(ring);

  // Body
  const body = document.createElement('div');
  body.className = 'card-body';

  const title = document.createElement('h2');
  title.textContent = dish.name;

  const vibe = document.createElement('p');
  vibe.className = 'card-vibe';
  vibe.textContent = dish.vibe;

  const meta = document.createElement('div');
  meta.className = 'card-meta';
  for (const label of [dish.prep, dish.mood]) {
    const pill = document.createElement('span');
    pill.className = 'meta-pill';
    pill.textContent = label;
    meta.appendChild(pill);
  }

  body.append(title, vibe, meta);
  card.append(nopeStamp, yesStamp, top, art, body);

  if (depth === 0) {
    attachDragHandlers(card, nopeStamp, yesStamp);
  }
  return card;
}

function attachDragHandlers(card, nopeStamp, yesStamp) {
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dy = 0;
  let dragging = false;

  const onDown = (e) => {
    if (e.button && e.button !== 0) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    dx = 0;
    dy = 0;
    card.classList.add('dragging');
    card.setPointerCapture(e.pointerId);
  };

  const onMove = (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    dy = (e.clientY - startY) * 0.25;
    const rot = Math.max(-18, Math.min(18, dx * 0.065));
    card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${rot}deg)`;
    const progress = Math.min(1, Math.abs(dx) / 100);
    if (dx < 0) {
      nopeStamp.style.opacity = String(progress);
      yesStamp.style.opacity = '0';
    } else {
      yesStamp.style.opacity = String(progress);
      nopeStamp.style.opacity = '0';
    }
  };

  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    if (dx <= -95) {
      commitSwipe('nope', card);
    } else if (dx >= 95) {
      commitSwipe('yes', card);
    } else {
      card.style.transform = '';
      nopeStamp.style.opacity = '0';
      yesStamp.style.opacity = '0';
    }
  };

  card.addEventListener('pointerdown', onDown);
  card.addEventListener('pointermove', onMove);
  card.addEventListener('pointerup', onUp);
  card.addEventListener('pointercancel', onUp);
}

function renderStack() {
  els.cardStack.replaceChildren();
  els.btnUndo.disabled = state.history.length === 0;

  if (state.cursor >= state.deck.length) {
    if (state.coupleActive) {
      finishCoupleRound();
      return;
    }
    const empty = document.createElement('div');
    empty.className = 'empty-deck';

    const h2 = document.createElement('h2');
    h2.textContent = state.rejections >= 37
      ? '37+ Rejections. Legendary.'
      : 'You rejected the whole menu.';

    const p = document.createElement('p');
    p.textContent = 'At this point, spin the Surprise Me wheel or reshuffle and try again.';

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'primary-btn full-btn';
    spinBtn.textContent = 'Spin “Surprise Me” Wheel';
    spinBtn.addEventListener('click', () => setMode('wheel'));

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'secondary-btn full-btn';
    resetBtn.textContent = 'Reshuffle Deck';
    resetBtn.addEventListener('click', () => {
      state.deck = shuffle([...getFilteredDishes()]);
      state.cursor = 0;
      renderStack();
    });

    empty.append(h2, p, spinBtn, resetBtn);
    els.cardStack.appendChild(empty);
    els.swipeDock.classList.add('hidden');
    return;
  }

  els.swipeDock.classList.remove('hidden');
  const sliceEnd = Math.min(state.deck.length, state.cursor + 3);
  for (let i = sliceEnd - 1; i >= state.cursor; i--) {
    const depth = i - state.cursor;
    els.cardStack.appendChild(buildCardElement(state.deck[i], i, depth));
  }
}

let swipeLock = false;
function commitSwipe(dir, cardEl = null) {
  if (swipeLock || state.cursor >= state.deck.length) return;
  const dish = state.deck[state.cursor];
  const topCard = cardEl || els.cardStack.querySelector('.food-card:not(.behind-1):not(.behind-2)');
  swipeLock = true;

  if (topCard) {
    const stamp = topCard.querySelector(dir === 'nope' ? '.stamp-nope' : '.stamp-yes');
    if (stamp) stamp.style.opacity = '1';
    const xOut = dir === 'nope' ? -520 : 520;
    const rotOut = dir === 'nope' ? -20 : 20;
    topCard.style.transform = `translate3d(${xOut}px, 24px, 0) rotate(${rotOut}deg)`;
    topCard.style.opacity = '0';
  }

  setTimeout(() => {
    state.history.push({ cursor: state.cursor, dir, dishId: dish.id });
    state.cursor += 1;

    if (dir === 'nope') {
      state.rejections += 1;
      updateRejectionUI(true);
    } else if (state.coupleActive) {
      if (state.coupleRole === 'host') state.coupleHostYes.add(dish.id);
      if (state.coupleRole === 'guest') state.coupleGuestYes.add(dish.id);
      updateRejectionUI(false);
    } else {
      openWinnerModal(dish, 'DINNER IS SETTLED');
    }

    swipeLock = false;
    renderStack();
  }, 210);
}

function undoLastSwipe() {
  if (state.history.length === 0 || swipeLock) return;
  const last = state.history.pop();
  state.cursor = last.cursor;
  if (last.dir === 'nope') {
    state.rejections = Math.max(0, state.rejections - 1);
  } else if (state.coupleActive) {
    if (state.coupleRole === 'host') state.coupleHostYes.delete(last.dishId);
    if (state.coupleRole === 'guest') state.coupleGuestYes.delete(last.dishId);
  }
  updateRejectionUI(false);
  renderStack();
}

// --- Winner Modal ---
function openWinnerModal(dish, eyebrowText = 'DINNER IS SETTLED') {
  state.currentWinner = dish;
  els.winnerEyebrow.textContent = eyebrowText;
  els.winnerIconWrap.replaceChildren(createIconSvg(dish.icon, dish.accent, 44));
  els.winnerTitle.textContent = dish.name;
  els.winnerVibe.textContent = dish.vibe;

  const r = state.rejections;
  els.winnerStat.textContent = r === 0
    ? 'First try! Zero rejections — a miracle.'
    : r === 1
      ? 'Decided after 1 rejection'
      : r >= 37
        ? `Decided after ${r} rejections 🏆`
        : `Decided after ${r} rejections`;

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dish.maps || `${dish.name} near me`)}`;
  els.winnerMapsLink.href = mapsUrl;

  const waMsg = `It’s settled — we’re getting ${dish.name}! (${r} rejection${r === 1 ? '' : 's'} on matsolutions.gy/anything)`;
  els.winnerWaLink.href = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

  els.winnerModal.classList.remove('hidden');
  fireConfetti();
}

function closeWinnerModal() {
  els.winnerModal.classList.add('hidden');
}

// --- 2-Player Couple Match (Zero-Server Hash Protocol) ---
// Payload format inside #m=<base64url JSON>:
// { n: "Mike", d: ["ch","fs",...], y: ["cu","pz",...] }
// Strict validation on decode; ignores unknown IDs or oversized hashes.
function encodeCouplePayload(name, deckIds, yesIds) {
  const cleanName = sanitizePartnerName(name);
  const payload = { n: cleanName, d: deckIds, y: yesIds };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCouplePayload(token) {
  if (!token || token.length > 900 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const pad = token.length % 4 === 0 ? '' : '='.repeat(4 - (token.length % 4));
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || !Array.isArray(parsed.d) || !Array.isArray(parsed.y)) return null;

    const validMap = new Map(DISHES.map((d) => [d.id, d]));
    const deck = parsed.d.filter((id) => typeof id === 'string' && validMap.has(id)).slice(0, 30);
    const yes = parsed.y.filter((id) => typeof id === 'string' && validMap.has(id)).slice(0, 30);
    if (deck.length < 3) return null;

    return {
      name: sanitizePartnerName(typeof parsed.n === 'string' ? parsed.n : ''),
      deckIds: deck,
      yesIds: yes
    };
  } catch {
    return null;
  }
}

function sanitizePartnerName(raw) {
  const cleaned = String(raw || '').trim().slice(0, 24);
  return SAFE_NAME_RE.test(cleaned) ? cleaned : '';
}

function startCoupleHostRound() {
  state.coupleActive = true;
  state.coupleRole = 'host';
  state.coupleHostName = sanitizePartnerName(els.partnerNameInput.value);
  state.coupleHostYes = new Set();
  state.coupleGuestYes = new Set();

  // Only built-in dishes are shared via hash so Partner B always resolves the exact same cards.
  const pool = state.category === 'all'
    ? [...DISHES]
    : DISHES.filter((d) => d.category === state.category);
  const chosen = shuffle(pool).slice(0, Math.min(state.coupleRoundSize, pool.length));
  state.coupleDeckIds = chosen.map((d) => d.id);
  state.deck = chosen;
  state.cursor = 0;
  state.history = [];

  els.partnerBannerTitle.textContent = 'Secret Round — Swipe your picks';
  els.partnerBannerSub.textContent = `Tap Yes! on everything you’d actually eat (${chosen.length} dishes).`;
  els.partnerBanner.classList.remove('hidden');

  setMode('swipe');
  renderStack();
  updateRejectionUI(false);
}

function startCoupleGuestFromHash(decoded) {
  const byId = new Map(DISHES.map((d) => [d.id, d]));
  state.coupleActive = true;
  state.coupleRole = 'guest';
  state.coupleHostName = decoded.name || 'Your partner';
  state.coupleHostYes = new Set(decoded.yesIds);
  state.coupleGuestYes = new Set();
  state.coupleDeckIds = decoded.deckIds;
  state.deck = decoded.deckIds.map((id) => byId.get(id)).filter(Boolean);
  state.cursor = 0;
  state.history = [];

  els.partnerBannerTitle.textContent = `${state.coupleHostName} already swiped secretly.`;
  els.partnerBannerSub.textContent = `Swipe these ${state.deck.length} dishes blind — we’ll reveal every mutual match!`;
  els.partnerBanner.classList.remove('hidden');

  setMode('swipe');
  renderStack();
  updateRejectionUI(false);
}

function finishCoupleRound() {
  els.partnerBanner.classList.add('hidden');
  state.coupleActive = false;
  setMode('couple');

  els.coupleSetup.classList.add('hidden');
  els.coupleShare.classList.add('hidden');
  els.coupleResults.classList.add('hidden');

  if (state.coupleRole === 'host') {
    const yesArr = [...state.coupleHostYes];
    const token = encodeCouplePayload(state.coupleHostName, state.coupleDeckIds, yesArr);
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const shareUrl = `${baseUrl}#m=${token}`;

    els.coupleShareTitle.textContent = yesArr.length === 0
      ? 'Bold move — you rejected every single one!'
      : `You approved ${yesArr.length} of ${state.coupleDeckIds.length} dishes.`;
    els.coupleLinkOutput.value = shareUrl;
    const waText = `You said “anything” 👀 Swipe secretly on my link so we see what we BOTH want to eat: ${shareUrl}`;
    els.waCoupleLink.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    els.coupleShare.classList.remove('hidden');
  } else {
    const byId = new Map(DISHES.map((d) => [d.id, d]));
    const mutual = state.coupleDeckIds
      .filter((id) => state.coupleHostYes.has(id) && state.coupleGuestYes.has(id))
      .map((id) => byId.get(id))
      .filter(Boolean);

    els.coupleMatchList.replaceChildren();
    if (mutual.length > 0) {
      els.coupleResEyebrow.textContent = `${mutual.length} MUTUAL MATCH${mutual.length === 1 ? '' : 'ES'}`;
      els.coupleResTitle.textContent = 'You two actually agreed!';
      els.coupleResSub.textContent = `${state.coupleHostName} & you both swiped Yes on:`;
      els.tiebreakSpinBtn.classList.add('hidden');
      for (const dish of mutual) {
        const row = document.createElement('div');
        row.className = 'match-row';

        const info = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = dish.name;
        const span = document.createElement('span');
        span.textContent = dish.tag;
        info.append(strong, span);

        const link = document.createElement('a');
        link.className = 'match-map-btn';
        link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dish.maps)}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Maps →';

        row.append(info, link);
        els.coupleMatchList.appendChild(row);
      }
      fireConfetti();
    } else {
      els.coupleResEyebrow.textContent = '0 MATCHES · CERTIFIED COUPLE MOMENT';
      els.coupleResTitle.textContent = 'Zero matches. Back to “anything.”';
      els.coupleResSub.textContent = `${state.coupleHostName} and you agreed on literally nothing. Let the Surprise Me wheel end the debate.`;
      els.tiebreakSpinBtn.classList.remove('hidden');
    }
    els.coupleResults.classList.remove('hidden');
    if (window.location.hash.startsWith('#m=')) {
      history.replaceState(null, '', window.location.pathname);
    }
  }
}

function exitCoupleMode() {
  state.coupleActive = false;
  state.coupleRole = null;
  els.partnerBanner.classList.add('hidden');
  if (window.location.hash.startsWith('#m=')) {
    history.replaceState(null, '', window.location.pathname);
  }
  els.coupleSetup.classList.remove('hidden');
  els.coupleShare.classList.add('hidden');
  els.coupleResults.classList.add('hidden');
  resetSwipeDeck();
  setMode('swipe');
}

// --- Surprise Me Roulette Wheel ---
const WHEEL_COLORS = ['#7B162E', '#F5AC72', '#177E58', '#1F1418', '#B84A24', '#E8D8C6', '#9E2A2B', '#2A5A5C'];

function buildWheelDishes() {
  const pool = shuffle([...getFilteredDishes()]);
  state.wheelDishes = pool.slice(0, Math.min(8, pool.length));
}

function drawWheel() {
  const canvas = els.wheelCanvas;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 340;
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 12;
  const dishes = state.wheelDishes;
  if (!dishes.length) return;
  const arc = (Math.PI * 2) / dishes.length;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.wheelAngle);

  dishes.forEach((dish, i) => {
    const start = i * arc;
    const end = start + arc;
    const fill = WHEEL_COLORS[i % WHEEL_COLORS.length];
    const lightSlice = fill === '#F5AC72' || fill === '#E8D8C6';

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#F6F4F1';
    ctx.stroke();

    ctx.save();
    ctx.rotate(start + arc / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = lightSlice ? '#140A0D' : '#F6F4F1';
    ctx.font = '800 12.5px "Inter Tight", sans-serif';
    const shortLabel = dish.name.length > 17 ? `${dish.name.slice(0, 16)}…` : dish.name;
    ctx.fillText(shortLabel, radius - 14, 0);
    ctx.restore();
  });

  // Outer rim
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#140A0D';
  ctx.stroke();

  // Center hub
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#F6F4F1';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7B162E';
  ctx.stroke();

  ctx.fillStyle = '#7B162E';
  ctx.font = '900 14px "Inter Tight", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M.', 0, 1);
  ctx.restore();
}

function spinWheel() {
  if (state.wheelSpinning || !state.wheelDishes.length) return;
  state.wheelSpinning = true;
  els.spinWheelBtn.disabled = true;

  const startAngle = state.wheelAngle;
  const extraTurns = (5 + Math.random() * 3) * Math.PI * 2;
  const targetAngle = startAngle + extraTurns;
  const duration = 3100;
  const t0 = performance.now();

  const tick = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3.4);
    state.wheelAngle = startAngle + (targetAngle - startAngle) * eased;
    drawWheel();
    if (p < 1) {
      requestAnimationFrame(tick);
    } else {
      state.wheelSpinning = false;
      els.spinWheelBtn.disabled = false;
      const n = state.wheelDishes.length;
      const arc = (Math.PI * 2) / n;
      // Pointer is at top (-PI/2)
      const normalized = (((-Math.PI / 2 - state.wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const winnerIdx = Math.floor(normalized / arc) % n;
      openWinnerModal(state.wheelDishes[winnerIdx], 'THE WHEEL HAS SPOKEN');
    }
  };
  requestAnimationFrame(tick);
}

// --- Custom Dish Manager ---
function renderCustomList() {
  els.customList.replaceChildren();
  els.customListWrap.classList.toggle('hidden', state.customDishes.length === 0);
  state.customDishes.forEach((dish) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = dish.name;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del-custom-btn';
    del.textContent = 'Remove';
    del.addEventListener('click', () => {
      state.customDishes = state.customDishes.filter((d) => d.id !== dish.id);
      saveCustomDishes();
      renderCustomList();
      resetSwipeDeck();
    });
    li.append(span, del);
    els.customList.appendChild(li);
  });
}

// --- Confetti Burst ---
let confettiRunning = false;
function fireConfetti() {
  const canvas = els.confettiCanvas;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ['#7B162E', '#F5AC72', '#5FCF9F', '#D92B52', '#140A0D'];
  const pieces = Array.from({ length: 72 }, () => ({
    x: window.innerWidth * (0.2 + Math.random() * 0.6),
    y: window.innerHeight * 0.32,
    vx: (Math.random() - 0.5) * 11,
    vy: -6 - Math.random() * 9,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 1
  }));

  if (confettiRunning) return;
  confettiRunning = true;

  const loop = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alive = 0;
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.34;
      p.rot += p.vr;
      p.life -= 0.013;
      if (p.life > 0) {
        alive += 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }
    }
    if (alive > 0) {
      requestAnimationFrame(loop);
    } else {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      confettiRunning = false;
    }
  };
  requestAnimationFrame(loop);
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- Wire Up Events ---
function bindEvents() {
  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.coupleActive && btn.dataset.mode !== 'swipe') {
        showToast('Finish or exit your secret round first.');
        return;
      }
      setMode(btn.dataset.mode);
    });
  });

  document.querySelectorAll('.filter-chips .chip').forEach((chip) => {
    chip.addEventListener('click', () => setCategory(chip.dataset.cat));
  });

  els.btnNope.addEventListener('click', () => commitSwipe('nope'));
  els.btnYes.addEventListener('click', () => commitSwipe('yes'));
  els.btnUndo.addEventListener('click', undoLastSwipe);
  els.exitPartnerBtn.addEventListener('click', exitCoupleMode);

  // Keyboard shortcuts on desktop
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || !els.winnerModal.classList.contains('hidden') || !els.addModal.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        closeWinnerModal();
        els.addModal.classList.add('hidden');
      }
      return;
    }
    if (state.mode !== 'swipe') return;
    if (e.key === 'ArrowLeft') commitSwipe('nope');
    if (e.key === 'ArrowRight') commitSwipe('yes');
    if (e.key.toLowerCase() === 'z') undoLastSwipe();
  });

  // Couple round setup
  document.querySelectorAll('#round-size-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#round-size-group .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.coupleRoundSize = Number(btn.dataset.size) || 10;
    });
  });

  els.startCoupleBtn.addEventListener('click', startCoupleHostRound);
  els.copyCoupleLink.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.coupleLinkOutput.value);
      showToast('Challenge link copied!');
    } catch {
      els.coupleLinkOutput.select();
      showToast('Select and copy the link above.');
    }
  });
  els.resetCoupleBtn.addEventListener('click', () => {
    els.coupleShare.classList.add('hidden');
    els.coupleSetup.classList.remove('hidden');
  });
  els.newCoupleFromRes.addEventListener('click', () => {
    els.coupleResults.classList.add('hidden');
    els.coupleSetup.classList.remove('hidden');
  });
  els.tiebreakSpinBtn.addEventListener('click', () => {
    setMode('wheel');
    spinWheel();
  });

  // Wheel
  els.spinWheelBtn.addEventListener('click', spinWheel);

  // Winner modal actions
  els.winnerCloseBtn.addEventListener('click', closeWinnerModal);
  els.winnerVetoBtn.addEventListener('click', () => {
    state.rejections += 1;
    updateRejectionUI(true);
    closeWinnerModal();
    showToast('Vetoed! Rejection counter updated.');
    if (state.mode === 'wheel') spinWheel();
  });
  els.winnerModal.addEventListener('click', (e) => {
    if (e.target === els.winnerModal) closeWinnerModal();
  });

  // Add custom dish modal
  els.openAddBtn.addEventListener('click', () => {
    renderCustomList();
    els.addModal.classList.remove('hidden');
    els.customName.focus();
  });
  els.closeAddBtn.addEventListener('click', () => els.addModal.classList.add('hidden'));
  els.addModal.addEventListener('click', (e) => {
    if (e.target === els.addModal) els.addModal.classList.add('hidden');
  });
  els.addDishForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.customName.value.trim().slice(0, 44);
    if (!name) return;
    const vibe = els.customVibe.value.trim().slice(0, 80) || 'Added straight to your personal deck.';
    const category = ['guyanese', 'quick', 'datenight'].includes(els.customCat.value) ? els.customCat.value : 'guyanese';
    state.customDishes.unshift({
      id: `u${Date.now().toString(36).slice(-6)}`,
      name,
      category,
      tag: 'Your Spot',
      vibe,
      prep: 'Custom pick',
      mood: 'House favorite',
      icon: 'bowl',
      accent: '#7B162E',
      maps: `${name} near me`,
      custom: true
    });
    state.customDishes = state.customDishes.slice(0, 25);
    saveCustomDishes();
    els.addDishForm.reset();
    els.addModal.classList.add('hidden');
    resetSwipeDeck();
    showToast(`Added “${name}” to the top of your deck!`);
  });
}

// --- Boot ---
function init() {
  bindEvents();
  const hash = window.location.hash;
  if (hash.startsWith('#m=')) {
    const decoded = decodeCouplePayload(hash.slice(3));
    if (decoded) {
      startCoupleGuestFromHash(decoded);
      return;
    }
    showToast('That challenge link looked expired — starting fresh!');
    history.replaceState(null, '', window.location.pathname);
  }
  resetSwipeDeck();
}

init();
