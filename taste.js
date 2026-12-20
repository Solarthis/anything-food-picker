// Client-side taste-vector learning for Swipe mode. Every Nah / Yes nudges
// flavour weights; the remaining deck is re-ranked by dot product.
import { FLAVOR_DIMS } from './dishes.js?v=3.1';

const KEY = 'mat_anything_taste_v2';
const NAH_RATE = 0.42;
const YES_RATE = 0.7;
const DECAY = 0.96;
const CLAMP = 3;

export const DIM_LABELS = {
  crispy: { pos: 'crispy & fried', neg: 'not fried', short: 'Crispy' },
  spicy: { pos: 'something with heat', neg: 'no heat', short: 'Spicy' },
  saucy: { pos: 'rich & saucy', neg: 'nothing saucy', short: 'Saucy' },
  seafood: { pos: 'seafood', neg: 'not fish', short: 'Seafood' },
  poultry: { pos: 'chicken', neg: 'not chicken', short: 'Chicken' },
  heavy: { pos: 'big & filling', neg: 'nothing heavy', short: 'Heavy' },
  light: { pos: 'light & fresh', neg: 'not light', short: 'Light' },
  sweet: { pos: 'a little sweet', neg: 'not sweet', short: 'Sweet' },
  guyanese: { pos: 'Guyanese classics', neg: 'not the usual local', short: 'Guyanese' },
  quick: { pos: 'quick bites', neg: 'not fast food', short: 'Quick' },
  comfort: { pos: 'comfort food', neg: 'not comfort food', short: 'Comfort' }
};

// Which flavour a rejection most plausibly means, in priority order.
const NEG_PRIORITY = ['poultry', 'seafood', 'crispy', 'heavy', 'spicy', 'saucy', 'sweet', 'guyanese', 'light', 'quick', 'comfort'];

function zero() {
  return Object.fromEntries(FLAVOR_DIMS.map((d) => [d, 0]));
}

export function loadTaste() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return { w: zero(), n: 0 };
    const w = zero();
    for (const d of FLAVOR_DIMS) {
      const v = Number(raw.w?.[d]);
      w[d] = Number.isFinite(v) ? Math.max(-CLAMP, Math.min(CLAMP, v)) : 0;
    }
    return { w, n: Math.max(0, Math.min(9999, Number(raw.n) || 0)) };
  } catch {
    return { w: zero(), n: 0 };
  }
}

export function saveTaste(t) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    // private mode: learning still works for this session
  }
}

export function resetTaste() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  return { w: zero(), n: 0 };
}

export function learn(t, dish, dir) {
  const rate = dir === 'yes' ? YES_RATE : -NAH_RATE;
  for (const d of FLAVOR_DIMS) t.w[d] *= DECAY;
  const f = dish.flavors || [];
  const share = 1 / Math.sqrt(Math.max(1, f.length));
  for (const d of f) {
    if (d in t.w) t.w[d] = Math.max(-CLAMP, Math.min(CLAMP, t.w[d] + rate * share * 1.6));
  }
  t.n += 1;
  return t;
}

export function scoreDish(t, dish) {
  const f = dish.flavors || [];
  if (!f.length) return 0;
  let s = 0;
  for (const d of f) s += t.w[d] || 0;
  return s / Math.sqrt(f.length);
}

// Stable per-session jitter so equal scores don't always land in the same order.
const jitterSeed = Math.random() * 1000;
function jitter(id) {
  let h = jitterSeed;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return (h / 9973) * 0.18;
}

/** Re-rank deck[from..] in place by learned taste. */
export function rerank(t, deck, from) {
  if (from >= deck.length - 1 || t.n === 0) return;
  const head = deck.slice(0, from);
  const tail = deck.slice(from).sort((a, b) => (scoreDish(t, b) + jitter(b.id)) - (scoreDish(t, a) + jitter(a.id)));
  deck.splice(0, deck.length, ...head, ...tail);
}

export function topLeanings(t, k = 3) {
  return FLAVOR_DIMS.map((d) => [d, t.w[d]])
    .filter(([, v]) => v > 0.12)
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([d]) => d);
}

export function dislikedDims(t, k = 4) {
  return FLAVOR_DIMS.map((d) => [d, t.w[d]])
    .filter(([, v]) => v < -0.35)
    .sort((a, b) => a[1] - b[1])
    .slice(0, k)
    .map(([d]) => d);
}

function negPhrase(dish) {
  const f = dish.flavors || [];
  const d = NEG_PRIORITY.find((x) => f.includes(x));
  return d ? DIM_LABELS[d].neg : 'not that';
}

/**
 * Witty one-liner explaining the current re-rank.
 * @param {object} t taste
 * @param {object[]} recentNah last rejected dishes, newest last
 * @param {object|null} next upcoming dish
 */
export function explain(t, recentNah, next) {
  if (t.n === 0) return 'Every Nah and Yes teaches the deck what you actually mean by “anything.”';
  const negs = [];
  for (let i = recentNah.length - 1; i >= 0 && negs.length < 2; i--) {
    const p = negPhrase(recentNah[i]);
    if (!negs.includes(p)) negs.push(p);
  }
  let toward = topLeanings(t, 2);
  if (!toward.length && next) {
    // nothing liked yet: name what the next card offers that has been rejected least
    toward = [...(next.flavors || [])].sort((a, b) => (t.w[b] || 0) - (t.w[a] || 0)).slice(0, 2);
  }
  const towardText = toward.length ? toward.map((d) => DIM_LABELS[d].pos).join(' and ') : 'something different';
  if (!negs.length) return `Noted. Leaning toward ${towardText}.`;
  const lead = negs.map((p, i) => (i === 0 ? p[0].toUpperCase() + p.slice(1) : p)).join(', ');
  return `${lead}… shifting toward ${towardText}.`;
}
