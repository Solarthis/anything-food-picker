// The big win. Every time dinner is settled (swipe Yes, fridge lock, kitchen-bot pick, couple match, wheel),
// a circle wipes out from the button, a Bordeaux Dinner Pass rises, the "Dinner locked" stamp slams down,
// light sweeps the card and Bordeaux / apricot / emerald confetti flutters down.
import { $, $$, el, photoFrame, buzz, reduced, showToast, closeAllSheets } from './ui.js?v=3.1';
import { renderScorecard } from './scorecard.js?v=3.1';

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const MODE_LABEL = {
  swipe: 'Settled by swipe',
  fridge: 'Cooked from your fridge',
  bot: 'Picked with Dot',
  match: 'Couple match winner',
  wheel: 'The wheel has spoken',
  home: 'Quick pick'
};
const HEAD = {
  wheel: 'The wheel has spoken.',
  match: 'You two agreed.',
  fridge: 'Dinner is locked in.',
  bot: 'Dot called it.'
};

export function initParty({ getRejections, getLeanings, onVeto, onClose }) {
  const party = $('party');
  let current = null;

  function originFrom(from) {
    if (!from) return null;
    if (typeof from.getBoundingClientRect === 'function') return from.getBoundingClientRect();
    if (typeof from.left === 'number') return from;
    return null;
  }

  function celebrate(dish, { from = null, mode = 'swipe' } = {}) {
    if (!dish || !dish.name) return;
    const r = getRejections();
    current = { dish, mode, rejections: r, at: new Date() };
    const rect = originFrom(from);
    closeAllSheets();

    $('pass-dish').textContent = dish.name;
    $('pass-meta').textContent = [MODE_LABEL[mode] || 'Settled', dish.tag].filter(Boolean).join(' · ');
    $('pass-date').textContent = DATE.format(current.at);
    $('pass-rej').textContent = String(r);
    $('pass-thumb').replaceChildren(photoFrame({ src: dish.photo || dish.photoUrl, alt: '', title: dish.name, eager: true }));
    $('party-title').textContent = HEAD[mode] || 'Dinner is settled.';
    const sub = $('party-sub');
    if (r === 0) sub.textContent = 'First try. Zero rejections — a small miracle.';
    else sub.replaceChildren('After ', el('b', { text: String(r) }), ` rejection${r === 1 ? '' : 's'}. Nobody can say “anything” now.`);

    $('party-maps').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dish.maps || `${dish.name} near me`)}`;
    const msg = `It’s settled: we’re having ${dish.name}. ${r} rejection${r === 1 ? '' : 's'} later… (matsolutions.gy/anything)`;
    $('party-wa').href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    $('party-veto').hidden = mode === 'fridge';

    const box = party.getBoundingClientRect();
    if (rect && rect.width) {
      party.style.setProperty('--ox', `${rect.left + rect.width / 2 - box.left}px`);
      party.style.setProperty('--oy', `${rect.top + rect.height / 2 - box.top}px`);
    } else {
      party.style.removeProperty('--ox');
      party.style.removeProperty('--oy');
    }

    const pieces = reduced.matches ? 0 : 46;
    $('confetti').replaceChildren(...Array.from({ length: pieces }, (_, i) => {
      const p = el('i', { className: [['', 'n', 'g'][i % 3], ['', 's', 'd'][(i * 7) % 3]].filter(Boolean).join(' ') });
      p.style.left = `${2 + Math.random() * 96}%`;
      p.style.setProperty('--dx', `${Math.random() * 120 - 60}px`);
      p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
      p.style.setProperty('--dl', `${(0.72 + Math.random() * 0.5).toFixed(2)}s`);
      p.style.setProperty('--du', `${(2 + Math.random() * 1.3).toFixed(2)}s`);
      return p;
    }));

    // restart the stamp + shine animations even if the pass was just shown
    party.classList.remove('on');
    void party.offsetWidth;
    party.setAttribute('aria-hidden', 'false');
    $('views').inert = true;
    $('bar').inert = true;
    party.classList.add('on');
    party.scrollTop = 0;
    setTimeout(() => buzz([18, 30, 10]), reduced.matches ? 0 : 820); // the stamp lands
    setTimeout(() => $('party-done').focus({ preventScroll: true }), 1000);
  }

  function close() {
    if (!party.classList.contains('on')) return;
    party.classList.remove('on');
    party.setAttribute('aria-hidden', 'true');
    $('views').inert = false;
    $('bar').inert = false;
    onClose?.(current);
  }

  async function savePass() {
    if (!current) return;
    const btn = $('party-save');
    const label = btn.querySelector('span');
    const was = label.textContent;
    btn.disabled = true;
    label.textContent = 'Drawing…';
    try {
      const blob = await renderScorecard({
        dish: current.dish,
        rejections: current.rejections,
        leanings: getLeanings(),
        mode: current.mode,
        modeLabel: MODE_LABEL[current.mode] || 'Settled',
        date: DATE.format(current.at)
      });
      if (!blob) throw new Error('no blob');
      const slug = current.dish.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dinner';
      const file = new File([blob], `anything-dinner-pass-${slug}.png`, { type: 'image/png' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Dinner pass' }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = el('a', { attrs: { href: url, download: file.name } });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast('Dinner pass saved. Frame it, settle future arguments.');
    } catch {
      showToast('Couldn’t draw the pass on this browser.');
    } finally {
      btn.disabled = false;
      label.textContent = was;
    }
  }

  $('party-done').addEventListener('click', close);
  $('party-save').addEventListener('click', savePass);
  $('party-veto').addEventListener('click', () => {
    const c = current;
    close();
    onVeto?.(c);
  });
  // keep keyboard focus inside the celebration
  party.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = $$('a[href], button:not([disabled]):not([hidden])', party).filter((n) => n.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  return { celebrate, close, isOn: () => party.classList.contains('on') };
}
