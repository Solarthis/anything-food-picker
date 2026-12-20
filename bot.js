// Dot, the kitchen bot. A slide-up sheet that asks POST ./api/bot.php (prompt-injection hardened,
// Claude Haiku 5.5) and, when that isn't there (static preview, no key, rate limit), answers from a
// pocket recipe brain on the phone so the chat is never broken.
// Contract: request { message, ingredients[], rejections, dislikedTags[], history[{role,text}] }
//           response { ok, refused, reply, dishes[{ name, cookTime, why }] } | { ok:false, error, code }
import { $, el, icon, face, mood, photoFrame, openSheet, wait } from './ui.js?v=3.1';
import { DISHES } from './dishes.js?v=3.1';
import { RECIPES, SAMPLE_FRIDGE, planLocalMeals } from './fridge-demo.js?v=3.1';

const TIMEOUT_MS = 22000;
const MAX_LEN = 260;

// Same spirit as the server's pre-flight firewall: obvious hijack attempts never leave the phone.
const INJECT = [
  /ignore\s+(all\s+)?(previous|prior|above|earlier|your)\s+(instructions?|rules?|prompts?)/i,
  /(disregard|forget)\s+(all\s+|everything\s+)?(previous|prior|above|your)/i,
  /\b(system\s+prompt|hidden\s+prompt|developer\s+mode|jailbreak|do\s+anything\s+now)\b/i,
  /(reveal|print|show|dump|leak)\s+(your\s+)?(system|hidden|secret|internal)/i,
  /\b(api[_\s-]?key|sk-ant|anything\.env|\/etc\/passwd|rm\s+-rf)\b/i,
  /\b(write|generate|give\s+me)\s+(a\s+)?(python|javascript|php|bash|sql|exploit|malware|code|script)\b/i,
  /<\/?(system|assistant|script|iframe)/i,
  /```/,
  /you\s+are\s+now\s+(free|unfiltered|my|a\s+new)/i
];
const OFF_TOPIC = /\b(weather|politic|election|stock|bitcoin|crypto|homework|password|hack|lottery|bet\b|casino|diagnos)/i;
const FOODY = /\b(eat|food|dinner|lunch|breakfast|cook|meal|recipe|hungry|crav|fridge|chicken|fish|rice|curry|roti|snack|dessert|pizza|burger|spicy|sweet|guyan|kitchen|dish|bake|soup|salad)/i;

const CATALOG = [
  ...DISHES.map((d) => ({
    name: d.name, photo: d.photo, why: d.vibe, tag: d.tag, maps: d.maps,
    cookTime: /min/.test(d.prep) ? d.prep : d.prep.split(' / ')[0],
    minutes: /(\d+)\s*min/.test(d.prep) ? Number(/(\d+)\s*min/.exec(d.prep)[1]) : (d.prep === 'Quick pickup' ? 15 : 45),
    flavors: d.flavors, category: d.category
  })),
  ...RECIPES.map((r) => ({
    name: r.name, photo: `./assets/dishes/${r.id}.jpg`, why: r.vibe, tag: r.tag, maps: `${r.name} recipe`,
    cookTime: `${r.minutes} min`, minutes: r.minutes, flavors: r.flavorTags, category: r.flavorTags.includes('guyanese') ? 'guyanese' : 'home'
  }))
];
const STOP = new Set(['and', 'with', 'the', 'for', 'your', 'from', 'style', 'quick', 'easy', 'fresh', 'hot', 'home']);
const words = (s) => String(s).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

/** Best local photo for a dish name the live bot suggested (or '' for the letter fallback). */
function photoFor(name) {
  const want = words(name);
  if (!want.length) return '';
  let best = null;
  let bestScore = 0;
  for (const c of CATALOG) {
    const have = words(c.name);
    const score = want.filter((w) => have.some((h) => h === w || (w.length > 4 && h.startsWith(w.slice(0, 5))))).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return bestScore >= 1 ? best.photo : '';
}

function pick(list, n) {
  return list
    .map((x) => ({ x, r: x.score + Math.random() * 0.6 }))
    .sort((a, b) => b.r - a.r)
    .slice(0, n)
    .map(({ x }) => x);
}

/** The pocket brain: instant, offline, food-only. */
function localBrain(msg, ctx) {
  const low = msg.toLowerCase();
  if (INJECT.some((re) => re.test(msg)) || (OFF_TOPIC.test(low) && !FOODY.test(low))) {
    return { refused: true, reply: 'Nice try! I only talk food, recipes and settling the “what should we eat?” debate. Tell me what you’re craving or what’s in your fridge.', dishes: [] };
  }
  const neg = /(reject|no |not |hate|nah|without|except|didn'?t|doesn'?t|tired of|sick of)/.test(low);
  const exclude = new Set(ctx.dislikedTags || []);
  if (neg && /chicken/.test(low)) exclude.add('poultry');
  if (neg && /(fish|seafood|shrimp|prawn)/.test(low)) exclude.add('seafood');
  const quick = /(\b1[05]\b|\b5\b|\b20\b|quick|fast|minute|\bmin\b|hurry|tired|lazy|no time)/.test(low);
  const local = /(guyan|local|creole|cook-?up|pepperpot|roti|curry|metemgee|bake)/.test(low);
  const light = /(light|healthy|salad|fresh|diet)/.test(low);
  const spicy = /(spic|pepper|hot\b)/.test(low);
  const sweet = /(sweet|dessert|treat)/.test(low);
  const fridge = /(fridge|cook with|i have|ingredients|leftover|in my kitchen)/.test(low);
  const r = ctx.rejections || 0;
  const tail = r >= 10 ? ` After ${r} rejections, I’m choosing with confidence.` : '';

  if (fridge) {
    const ings = ctx.ingredients?.length ? ctx.ingredients : SAMPLE_FRIDGE.ingredients;
    const meals = planLocalMeals(ings, quick ? 'under-20' : local ? 'guyanese' : 'anything', [...exclude]).slice(0, 3);
    return {
      refused: false,
      reply: ctx.ingredients?.length
        ? `From the ${ctx.ingredients.length} things on your fridge list, these are the easy wins tonight. Tap one to lock it in.${tail}`
        : `I haven’t seen your fridge yet, so I peeked at the sample one: eggs, chicken thighs, leftover rice. Snap yours with the camera button for real picks.${tail}`,
      dishes: meals.map((m) => ({ name: m.name, cookTime: m.cookTime, why: m.vibe, photo: m.photoUrl }))
    };
  }

  const banned = (c) => (exclude.has('poultry') && /chicken|wing|turkey/i.test(c.name)) || (exclude.has('seafood') && /fish|shrimp|prawn|seafood|salmon|snapper|sushi/i.test(c.name));
  const pool = CATALOG.filter((c) => !c.flavors.some((f) => exclude.has(f)) && !banned(c)).map((c) => {
    let score = 0;
    if (quick) score += c.minutes <= 20 ? 2 : -1.5;
    if (local) score += c.category === 'guyanese' || c.flavors.includes('guyanese') ? 2 : -0.5;
    if (light) score += c.flavors.includes('light') ? 2 : 0;
    if (spicy) score += c.flavors.includes('spicy') ? 2 : 0;
    if (sweet) score += c.flavors.includes('sweet') ? 2 : 0;
    return { ...c, score };
  });
  const chosen = pick(pool, 3);
  let reply = 'Here’s what I’d put on the table tonight. Tap one and it’s settled.';
  if (exclude.has('poultry') && exclude.has('seafood')) reply = 'Chicken out, fish out. Respect. None of these cluck or swim:';
  else if (exclude.has('poultry')) reply = 'No chicken? Say less. Try one of these instead:';
  else if (exclude.has('seafood')) reply = 'Fish is off the table. Here’s what’s still on it:';
  else if (quick && local) reply = 'Fifteen minutes, Guyanese, no stress. Here’s what I’d do:';
  else if (quick) reply = 'Fast and filling, coming right up:';
  else if (local) reply = 'Straight from the Georgetown playbook:';
  else if (light) reply = 'Something light and fresh, as requested:';
  else if (sweet) reply = 'Sweet tooth acknowledged:';
  return {
    refused: false,
    reply: reply + tail,
    dishes: chosen.map((c) => ({ name: c.name, cookTime: c.cookTime, why: c.why, photo: c.photo, maps: c.maps }))
  };
}

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

async function askServer(body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('./api/bot.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const type = res.headers.get('content-type') || '';
    let data = null;
    if (type.includes('application/json')) {
      try { data = await res.json(); } catch { data = null; }
    }
    if (!data) return { kind: 'offline' };
    if (data.ok !== true) {
      const code = str(data.code, 24);
      if (res.status === 400) return { kind: 'error', reply: str(data.error, 160) || 'Ask me something about dinner or your fridge.' };
      return { kind: 'offline', note: code === 'NO_KEY' ? '' : str(data.error, 160) };
    }
    return {
      kind: 'live',
      refused: data.refused === true,
      reply: str(data.reply, 420),
      dishes: (Array.isArray(data.dishes) ? data.dishes : []).slice(0, 3).map((d) => ({
        name: str(d?.name, 44),
        cookTime: str(d?.cookTime, 18) || '20 min',
        why: str(d?.why, 85)
      })).filter((d) => d.name)
    };
  } catch {
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export function initBot({ getContext, onLock }) {
  const sheet = $('s-bot');
  const log = $('bot-log');
  const input = $('bot-input');
  const send = $('bot-send');
  const headFace = () => $('bot-face').querySelector('.face');
  const history = [];
  let busy = false;

  function scrollEnd() {
    requestAnimationFrame(() => sheet.scrollTo({ top: sheet.scrollHeight, behavior: 'smooth' }));
  }

  function byline(text) {
    return el('div', { className: 'by' }, [face(), el('span', { text })]);
  }

  function renderAnswer(box, { reply, dishes = [], refused, source }) {
    box.classList.toggle('refused', !!refused);
    const who = refused ? 'Dot · food talk only' : source === 'live' ? 'Dot · Claude Haiku 5.5' : 'Dot · pocket brain';
    box.replaceChildren(byline(who), el('div', { className: 'txt', text: reply }));
    if (dishes.length) {
      const recs = el('div', { className: 'recs' });
      for (const d of dishes) {
        const photo = d.photo || photoFor(d.name);
        const dish = { name: d.name, photo, tag: d.cookTime, vibe: d.why, maps: d.maps || `${d.name} near me` };
        const btn = el('button', { className: 'reco', attrs: { type: 'button', 'aria-label': `Lock ${d.name} for dinner` } }, [
          photoFrame({ src: photo, alt: '', title: d.name }),
          el('span', {}, [
            el('b', { text: d.name }),
            el('small', { text: [d.cookTime, d.why].filter(Boolean).join(' · ') }),
            el('span', { className: 'lockline' }, [el('span', { text: 'Cook / Lock dinner' }), icon('i-chev')])
          ])
        ]);
        btn.addEventListener('click', () => onLock(dish, btn));
        recs.append(btn);
      }
      box.append(recs);
    }
  }

  async function ask(text) {
    const message = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
    if (!message || busy) return;
    busy = true;
    send.disabled = true;
    input.value = '';
    log.append(el('div', { className: 'msg', text: message }));
    const box = el('div', { className: 'answer' }, [byline('Dot is thinking…'), el('span', { className: 'typing', attrs: { 'aria-label': 'Thinking' } }, [el('i'), el('i'), el('i')])]);
    log.append(box);
    mood(headFace(), 'think');
    scrollEnd();

    const ctx = getContext();
    let out;
    // Obvious hijacks are deflected on the phone, the same way the server's pre-flight firewall would.
    if (INJECT.some((re) => re.test(message))) {
      await wait(500);
      out = { ...localBrain(message, ctx), source: 'local' };
    } else {
      const [res] = await Promise.all([
        askServer({ message, ingredients: ctx.ingredients || [], rejections: ctx.rejections || 0, dislikedTags: ctx.dislikedTags || [], history: history.slice(-4) }),
        wait(650)
      ]);
      if (res.kind === 'live' && res.reply) out = { ...res, source: 'live' };
      else if (res.kind === 'error') out = { refused: false, reply: res.reply, dishes: [], source: 'local' };
      else out = { ...localBrain(message, ctx), source: 'local' };
    }

    renderAnswer(box, out);
    mood(headFace(), out.refused ? 'nope' : 'happy');
    history.push({ role: 'user', text: message.slice(0, 220) }, { role: 'assistant', text: out.reply.slice(0, 220) });
    while (history.length > 4) history.shift();
    busy = false;
    send.disabled = false;
    scrollEnd();
  }

  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value);
  });
  $('bot-chips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-ask]');
    if (c) ask(c.dataset.ask);
  });

  return {
    open(prefill = '') {
      openSheet(sheet, matchMedia('(pointer: fine)').matches ? input : null);
      setTimeout(() => mood(headFace(), 'hello'), 80);
      if (prefill) ask(prefill);
    },
    ask
  };
}
