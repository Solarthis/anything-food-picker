// Fridge to feast in three steps, inside one sheet:
//   1 · Snap  — add 1–4 photos (or one-tap sample fridge), optional mood + Fast/Chef planner
//   2 · Scan  — kinetic Vision → Ledger → Meals rail calling POST ./api/scan.php (sample fallback)
//   3 · Pick & cook — editable ingredient chips, swipeable meal cards, recipe sheet with live timers
import { SAMPLE_FRIDGE, planLocalMeals } from './fridge-demo.js?v=3.1';
import { $, $$, el, icon, mood, photoFrame, cardBody, createDeck, openSheet, closeSheet, onSheetClose, isOpen, topSheet, showToast, safeSrc, wait } from './ui.js?v=3.1';

const MAX_PHOTOS = 4;
const MAX_EDGE = 960;
const JPEG_QUALITY = 0.82;
const SLOT_LABELS = ['Fridge', 'Freezer', 'Pantry', 'Counter'];
const SCAN_TIMEOUT_MS = 40000;

export function initFridge({ getDislikedTags, onLock, onReject }) {
  const s = {
    photos: [], // { id, src, label, sample }
    mood: 'anything',
    quality: 'fast',
    ingredients: [],
    meals: [],
    source: null, // 'live' | 'demo'
    step: 1,
    busy: false,
    current: null
  };

  const ui = {
    sheet: $('s-fridge'),
    input: $('photo-input'),
    camera: $('camera-input'),
    dropzone: $('dropzone'),
    thumbs: $('thumbs'),
    count: $('photo-count'),
    scanBtn: $('scan-btn'),
    sampleBtn: $('sample-btn'),
    notice: $('scan-notice'),
    noticeText: $('scan-notice-text'),
    demoBtn: $('demo-scan-btn'),
    rail: $('scan-rail'),
    scanHead: $('scan-head'),
    scanSub: $('scan-sub'),
    summary: $('scan-summary'),
    source: $('scan-source'),
    ingList: $('ing-list'),
    addForm: $('ing-add-form'),
    addInput: $('ing-add-input'),
    replanBtn: $('replan-btn'),
    mealsTitle: $('meals-title'),
    stack: $('meal-stack'),
    list: $('meal-list'),
    skip: $('meal-skip'),
    cook: $('meal-cook'),
    recipe: $('s-recipe')
  };
  const scanFace = () => $('scan-face').querySelector('.face');

  /* ---------- Steps ---------- */
  function setStep(n) {
    s.step = n;
    for (const li of $$('#fridge-stepper li')) {
      const k = Number(li.dataset.step);
      li.classList.toggle('on', k === n);
      li.classList.toggle('done', k < n);
      if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    }
    for (const p of $$('.fpanel', ui.sheet)) p.classList.toggle('on', Number(p.dataset.panel) === n);
    ui.sheet.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- Photos ---------- */
  async function resizeToJpeg(file) {
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      bitmap = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
        img.src = url;
      });
    }
    const w0 = bitmap.width || bitmap.naturalWidth;
    const h0 = bitmap.height || bitmap.naturalHeight;
    const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  }

  async function addFiles(fileList) {
    const files = [...(fileList || [])].filter((f) => f && /^image\//.test(f.type || 'image/'));
    if (!files.length) return;
    if (s.photos.some((p) => p.sample)) s.photos = [];
    const room = MAX_PHOTOS - s.photos.length;
    if (room <= 0) {
      showToast('Four photos max. Remove one to add another.');
      return;
    }
    if (files.length > room) showToast(`Added the first ${room}. Four photos max per scan.`);
    for (const f of files.slice(0, room)) {
      try {
        const src = await resizeToJpeg(f);
        s.photos.push({ id: Math.random().toString(36).slice(2, 9), src, label: '', sample: false });
      } catch {
        showToast('Couldn’t read one of those photos. Try a JPEG or PNG.');
      }
    }
    renderPhotos();
  }

  function renderPhotos() {
    ui.thumbs.replaceChildren();
    s.photos.forEach((p, i) => {
      const label = p.label || SLOT_LABELS[i] || 'Photo';
      const img = el('img', { attrs: { src: safeSrc(p.src), alt: `${label} photo ${i + 1}`, decoding: 'async' } });
      const x = el('button', {
        className: 'thumb-x',
        attrs: { type: 'button', 'aria-label': `Remove ${label.toLowerCase()} photo` },
        on: { click: () => { s.photos.splice(i, 1); renderPhotos(); } }
      }, [icon('i-close')]);
      ui.thumbs.append(el('div', { className: 'thumb' }, [img, el('span', { className: 'thumb-label', text: label }), x]));
    });
    ui.dropzone.classList.toggle('full', s.photos.length > 0);
    ui.dropzone.querySelector('b').textContent = s.photos.length ? (s.photos.length < MAX_PHOTOS ? 'Add another photo' : 'Four photos added') : 'Add 1–4 photos';
    ui.count.textContent = `${s.photos.length} of ${MAX_PHOTOS}`;
    ui.scanBtn.disabled = s.photos.length === 0 || s.busy;
  }

  /* ---------- Agent rail ---------- */
  const stages = ['vision', 'ledger', 'craft'];
  function setStage(id, status, detail) {
    const li = ui.rail.querySelector(`[data-stage="${id}"]`);
    li.classList.remove('active', 'done');
    if (status) li.classList.add(status);
    const d = li.querySelector('.rail-detail');
    d.textContent = detail || d.dataset.default;
  }
  function resetRail() {
    stages.forEach((st) => setStage(st, null));
  }
  function showNotice(msg, offerDemo = true) {
    ui.noticeText.textContent = msg;
    ui.demoBtn.hidden = !offerDemo;
    ui.notice.hidden = false;
    ui.scanHead.textContent = 'The live scanner is out to lunch.';
    ui.scanSub.textContent = 'No stress, the sample fridge works offline.';
    mood(scanFace(), 'nope');
  }

  async function runAgent(task, { photoCount, fromList = false }) {
    s.busy = true;
    ui.scanBtn.disabled = true;
    ui.sampleBtn.disabled = true;
    ui.replanBtn.disabled = true;
    ui.notice.hidden = true;
    resetRail();
    ui.scanHead.textContent = fromList ? 'Dot is re-planning your list…' : 'Dot is reading your fridge…';
    ui.scanSub.textContent = 'Three agents, one after another.';
    setStep(2);
    mood(scanFace(), 'think');

    let result;
    let error;
    const job = task().then((r) => { result = r; }, (e) => { error = e; });

    try {
      setStage('vision', 'active', fromList ? 'Reading your edited list' : `Reading ${photoCount} photo${photoCount === 1 ? '' : 's'}`);
      await wait(850);
      setStage('vision', 'done', fromList ? 'List read' : `${photoCount} photo${photoCount === 1 ? '' : 's'} read`);
      setStage('ledger', 'active', 'Tagging visible items');
      await Promise.race([job, wait(1400)]);
      await wait(450);
      if (error) throw error;
      setStage('ledger', 'done', result ? `${result.ingredients.length} items tagged` : 'Items tagged');
      setStage('craft', 'active', 'Matching recipes and plated photos');
      await job;
      if (error) throw error;
      await wait(650);
      setStage('craft', 'done', `${result.meals.length} meals matched`);
      mood(scanFace(), 'happy');
      await wait(420);
      return result;
    } catch (e) {
      resetRail();
      throw e;
    } finally {
      s.busy = false;
      ui.sampleBtn.disabled = false;
      ui.replanBtn.disabled = false;
      renderPhotos();
    }
  }

  /* ---------- API ---------- */
  const cleanStr = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const cleanList = (v, maxItems, maxLen) => (Array.isArray(v) ? v.map((x) => cleanStr(x, maxLen)).filter(Boolean).slice(0, maxItems) : []);
  function normalizeResponse(data) {
    const meals = (Array.isArray(data.meals) ? data.meals : []).slice(0, 6).map((m, i) => ({
      id: cleanStr(m.id, 40) || `m${i}`,
      name: cleanStr(m.name, 56) || 'Fridge meal',
      tag: cleanStr(m.tag, 28) || 'From your fridge',
      cookTime: cleanStr(m.cookTime, 18) || '20 min',
      difficulty: m.difficulty === 'Medium' ? 'Medium' : 'Easy',
      vibe: cleanStr(m.vibe, 120),
      matchedIngredients: cleanList(m.matchedIngredients, 8, 32),
      pantryExtras: cleanList(m.pantryExtras, 5, 32),
      missing: [],
      flavorTags: cleanList(m.flavorTags, 5, 16),
      steps: cleanList(m.steps, 7, 220),
      photoUrl: typeof m.photoUrl === 'string' && m.photoUrl.startsWith('./api/photo.php?') ? m.photoUrl : '',
      maps: cleanStr(m.maps, 80)
    })).filter((m) => m.name);
    if (!meals.length) throw Object.assign(new Error('No meals came back from the scan.'), { status: 502 });
    return { ingredients: cleanList(data.ingredients, 22, 40), summaryNote: cleanStr(data.summaryNote, 110), meals, model: cleanStr(data.model, 40) };
  }

  async function callScanApi({ images, customIngredients }) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), SCAN_TIMEOUT_MS);
    try {
      const res = await fetch('./api/scan.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ images, customIngredients, mood: s.mood, quality: s.quality, dislikedTags: getDislikedTags() }),
        signal: ctrl.signal
      });
      let data = null;
      if ((res.headers.get('content-type') || '').includes('application/json')) {
        try { data = await res.json(); } catch { data = null; }
      }
      if (!res.ok || !data || data.ok !== true) {
        throw Object.assign(new Error(cleanStr(data?.error, 160) || `HTTP ${res.status}`), { status: res.status, code: cleanStr(data?.code, 24), serverMsg: cleanStr(data?.error, 160) });
      }
      return normalizeResponse(data);
    } catch (e) {
      if (e.name === 'AbortError') throw Object.assign(new Error('timeout'), { status: 0, code: 'TIMEOUT' });
      if (e instanceof TypeError) throw Object.assign(new Error('network'), { status: 0, code: 'NETWORK' });
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  function explainFailure(e) {
    const st = e.status || 0;
    if (e.code === 'NO_KEY') return 'The live scanner isn’t switched on for this server yet.';
    if (e.code === 'TIMEOUT') return 'The live scanner took too long to answer.';
    if (st === 0 || st === 404 || st === 405 || st === 501) return 'Live scanning needs the PHP server, and this preview doesn’t have it.';
    if (e.serverMsg && (st === 429 || st === 503 || st === 400)) return e.serverMsg;
    return 'The live scanner hit a snag.';
  }

  /* ---------- Scan flows ---------- */
  async function scanLive() {
    if (!s.photos.length || s.busy) return;
    if (s.photos.every((p) => p.sample)) return demoScan();
    const images = s.photos.filter((p) => !p.sample).map((p) => ({ data: p.src }));
    try {
      const r = await runAgent(() => callScanApi({ images, customIngredients: [] }), { photoCount: images.length });
      applyResult(r, 'live');
    } catch (e) {
      showNotice(`${explainFailure(e)} The sample fridge runs the whole flow right here on your phone.`);
    }
  }

  async function demoScan({ loadSample = false } = {}) {
    if (s.busy) return;
    if (loadSample || !s.photos.length) {
      s.photos = SAMPLE_FRIDGE.photos.map((p, i) => ({ id: `sample${i}`, src: p.src, label: p.label, sample: true }));
      renderPhotos();
    }
    const n = s.photos.length;
    try {
      const r = await runAgent(async () => {
        await wait(900);
        return { ingredients: [...SAMPLE_FRIDGE.ingredients], summaryNote: SAMPLE_FRIDGE.summaryNote, meals: planLocalMeals(SAMPLE_FRIDGE.ingredients, s.mood, getDislikedTags()) };
      }, { photoCount: n });
      applyResult(r, 'demo');
    } catch {
      showNotice('Something went wrong running the sample. Reload and try again.', false);
    }
  }

  async function replan() {
    if (s.busy) return;
    if (!s.ingredients.length) {
      showToast('Add at least one ingredient first.');
      return;
    }
    const list = [...s.ingredients];
    const local = async () => {
      await wait(700);
      return { ingredients: list, summaryNote: `Re-planned from ${list.length} items on your list.`, meals: planLocalMeals(list, s.mood, getDislikedTags()) };
    };
    try {
      let r;
      if (s.source === 'live') {
        r = await runAgent(async () => {
          try {
            return await callScanApi({ images: [], customIngredients: list });
          } catch {
            showToast('Live re-plan unavailable. Planned it on your phone instead.');
            return local();
          }
        }, { photoCount: 0, fromList: true });
        r.ingredients = r.ingredients.length ? r.ingredients : list;
      } else {
        r = await runAgent(local, { photoCount: 0, fromList: true });
      }
      if (!r.meals.length) {
        setStep(3);
        showToast('Nothing in the recipe box fits that list. Add a few more items.');
        return;
      }
      applyResult(r, s.source || 'demo', { keepLedger: true });
    } catch (e) {
      showNotice(explainFailure(e), false);
    }
  }

  function applyResult(r, source, { keepLedger = false } = {}) {
    s.source = source;
    if (!keepLedger) s.ingredients = r.ingredients.slice(0, 22);
    s.meals = r.meals;
    ui.summary.textContent = r.summaryNote || `Spotted ${s.ingredients.length} items.`;
    ui.source.textContent = source === 'live' ? (r.model || 'Live scan') : 'Sample fridge';
    ui.source.classList.toggle('demo', source !== 'live');
    ui.mealsTitle.textContent = `${s.meals.length} meal${s.meals.length === 1 ? '' : 's'} you can cook tonight`;
    renderLedger();
    renderMeals();
    setStep(3);
  }

  /* ---------- Ledger ---------- */
  function renderLedger() {
    ui.ingList.replaceChildren();
    s.ingredients.forEach((name, i) => {
      const x = el('button', {
        className: 'ing-x',
        attrs: { type: 'button', 'aria-label': `Remove ${name}` },
        on: { click: () => { s.ingredients.splice(i, 1); renderLedger(); } }
      }, [icon('i-close')]);
      ui.ingList.append(el('li', { className: 'ing' }, [el('span', { text: name }), x]));
    });
  }

  /* ---------- Meals ---------- */
  function mealMeta(m) {
    const meta = [{ text: `${m.matchedIngredients.length} from your fridge`, ok: true }, { text: m.difficulty }];
    if (m.missing?.length) meta.push({ text: `${m.missing.length} to buy` });
    return meta;
  }

  const deck = createDeck({
    stack: ui.stack,
    yesLabel: 'Cook it',
    nopeLabel: 'Skip',
    renderCard: (m, i, total, isTop) => {
      const card = el('article', { attrs: { 'aria-label': m.name } });
      card.append(
        photoFrame({ src: m.photoUrl, alt: m.name, title: m.name, eager: isTop, metaLeft: m.tag, metaRight: `${m.cookTime} · ${i + 1}/${total}` }),
        cardBody({ title: m.name, vibe: m.vibe, meta: mealMeta(m) })
      );
      return card;
    },
    onCommit: (dir, m) => {
      if (dir === 'yes') openRecipe(m);
      else onReject?.();
    },
    onEmpty: (stack) => {
      stack.append(el('div', { className: 'empty-deck' }, [
        el('h2', { text: 'That’s every meal.' }),
        el('p', { text: 'Pick one from the list below, or edit the ingredients and re-plan.' }),
        el('button', { className: 'btn pill', attrs: { type: 'button' }, on: { click: () => deck.set(s.meals.slice()) } }, [icon('i-replay'), el('span', { className: 't', text: 'Deal them again' })])
      ]));
    },
    onRender: (d) => {
      const empty = d.cursor >= d.items.length;
      ui.skip.disabled = empty;
      ui.cook.disabled = empty;
    }
  });

  function renderMeals() {
    deck.set(s.meals.slice());
    ui.list.replaceChildren(...s.meals.map((m) => {
      const row = el('button', { className: 'mealrow', attrs: { type: 'button' } }, [
        photoFrame({ src: m.photoUrl, alt: '', title: m.name }),
        el('span', {}, [el('b', { text: m.name }), el('small', { text: `${m.cookTime} · ${m.difficulty} · ${m.matchedIngredients.length} from your fridge` })]),
        icon('i-chev', 'chev')
      ]);
      row.addEventListener('click', () => openRecipe(m));
      return row;
    }));
  }

  /* ---------- Recipe sheet with live step timers ---------- */
  const timer = { end: 0, id: null, stepIdx: -1, btn: null };
  const pill = $('timer-pill');
  const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  function stopTimer(silent = true) {
    clearInterval(timer.id);
    timer.id = null;
    if (timer.btn) {
      timer.btn.classList.remove('running');
      timer.btn.lastChild.textContent = timer.btn.dataset.label;
    }
    timer.btn = null;
    timer.stepIdx = -1;
    pill.hidden = true;
    if (!silent) showToast('Timer stopped.');
  }
  function startTimer(minutes, stepIdx, btn) {
    if (timer.btn === btn) {
      stopTimer(false);
      return;
    }
    stopTimer();
    timer.end = Date.now() + minutes * 60000;
    timer.stepIdx = stepIdx;
    timer.btn = btn;
    btn.classList.add('running');
    $('timer-label').textContent = `Step ${stepIdx + 1}`;
    pill.hidden = false;
    const tick = () => {
      const left = Math.max(0, (timer.end - Date.now()) / 1000);
      $('timer-clock').textContent = fmt(left);
      if (timer.btn) timer.btn.lastChild.textContent = `${fmt(left)} · tap to stop`;
      if (left <= 0) {
        const n = timer.stepIdx + 1;
        stopTimer();
        showToast(`Step ${n} timer is done.`, 5000);
        navigator.vibrate?.([220, 120, 220]);
      }
    };
    tick();
    timer.id = setInterval(tick, 250);
  }
  function minutesIn(text) {
    const m = /(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?\s*(?:min|mins|minute|minutes)\b/i.exec(text);
    if (!m) return 0;
    const v = Number(m[2] || m[1]);
    return v > 0 && v <= 180 ? v : 0;
  }

  function openRecipe(m) {
    s.current = m;
    $('recipe-photo').replaceChildren(photoFrame({ src: m.photoUrl, alt: m.name, title: m.name, eager: true }));
    $('recipe-tag').textContent = m.tag;
    $('recipe-title').textContent = m.name;
    $('recipe-vibe').textContent = m.vibe;
    $('recipe-time').textContent = m.cookTime;
    $('recipe-diff').textContent = m.difficulty;
    const fill = (id, list) => $(id).replaceChildren(...list.map((t) => el('li', { text: t })));
    fill('recipe-matched', m.matchedIngredients.length ? m.matchedIngredients : ['Whatever you have']);
    fill('recipe-pantry', m.pantryExtras.length ? m.pantryExtras : ['Salt', 'Oil']);
    const missing = m.missing || [];
    $('recipe-missing-wrap').hidden = !missing.length;
    fill('recipe-missing', missing);

    const steps = $('recipe-steps');
    steps.replaceChildren();
    const progress = $('recipe-progress');
    const list = m.steps.length ? m.steps : ['Cook it your way and enjoy.'];
    const update = () => { progress.textContent = `${steps.querySelectorAll('.step.done').length} of ${list.length}`; };
    list.forEach((text, i) => {
      const check = el('button', { className: 'step-check', attrs: { type: 'button', 'aria-pressed': 'false', 'aria-label': `Mark step ${i + 1} done` } }, [el('span', { text: String(i + 1) }), icon('i-check')]);
      const body = el('div', {}, [el('p', { className: 'step-text', text })]);
      const li = el('li', { className: 'step' }, [check, body]);
      check.addEventListener('click', () => {
        const on = !li.classList.contains('done');
        li.classList.toggle('done', on);
        check.setAttribute('aria-pressed', String(on));
        update();
        if (on && steps.querySelectorAll('.step.done').length === list.length) showToast('Every step done. Plate up and lock it in.');
      });
      const mins = minutesIn(text);
      if (mins) {
        const label = `Start ${mins}:00 timer`;
        const tbtn = el('button', { className: 'step-timer', attrs: { type: 'button', 'data-label': label } }, [icon('i-clock'), el('span', { text: label })]);
        tbtn.addEventListener('click', () => startTimer(mins, i, tbtn));
        body.append(tbtn);
      }
      steps.append(li);
    });
    update();
    openSheet(ui.recipe);
  }

  /* ---------- Events ---------- */
  ui.input.addEventListener('change', () => { addFiles(ui.input.files); ui.input.value = ''; });
  ui.camera.addEventListener('change', () => { addFiles(ui.camera.files); ui.camera.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => ui.sheet.addEventListener(t, (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    ui.dropzone.classList.add('over');
  }));
  ['dragleave', 'dragend'].forEach((t) => ui.sheet.addEventListener(t, (e) => {
    if (!ui.sheet.contains(e.relatedTarget)) ui.dropzone.classList.remove('over');
  }));
  ui.sheet.addEventListener('drop', (e) => {
    e.preventDefault();
    ui.dropzone.classList.remove('over');
    if (s.step !== 1) setStep(1);
    addFiles(e.dataTransfer?.files);
  });
  $('mood-group').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mood]');
    if (!b) return;
    s.mood = b.dataset.mood;
    for (const c of $$('[data-mood]')) { c.setAttribute('aria-pressed', String(c === b)); c.classList.toggle('on', c === b); }
  });
  $('quality-group').addEventListener('click', (e) => {
    const b = e.target.closest('[data-quality]');
    if (!b) return;
    s.quality = b.dataset.quality;
    for (const c of $$('[data-quality]')) c.setAttribute('aria-pressed', String(c === b));
  });
  ui.scanBtn.addEventListener('click', scanLive);
  ui.sampleBtn.addEventListener('click', () => demoScan({ loadSample: true }));
  ui.demoBtn.addEventListener('click', () => demoScan({ loadSample: true }));
  ui.replanBtn.addEventListener('click', replan);
  ui.sheet.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fstep]');
    if (b && !s.busy) setStep(Number(b.dataset.fstep));
  });
  ui.addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = ui.addInput.value.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!v) return;
    if (s.ingredients.some((x) => x.toLowerCase() === v.toLowerCase())) { showToast(`${v} is already on the list.`); return; }
    if (s.ingredients.length >= 25) { showToast('That’s a full fridge. Remove something first.'); return; }
    s.ingredients.push(v);
    ui.addInput.value = '';
    renderLedger();
  });
  ui.skip.addEventListener('click', () => deck.commit('nope'));
  ui.cook.addEventListener('click', () => deck.commit('yes'));
  $('timer-stop').addEventListener('click', () => stopTimer(false));
  $('recipe-lock-btn').addEventListener('click', (e) => {
    const m = s.current;
    if (!m) return;
    stopTimer();
    onLock?.({ name: m.name, photo: m.photoUrl, tag: m.cookTime, vibe: m.vibe, maps: m.maps || `${m.name} recipe` }, e.currentTarget);
  });
  onSheetClose(ui.recipe, () => stopTimer());

  renderPhotos();

  return {
    /** Open the sheet. sample: run the sample fridge straight away (one tap from Home). */
    open({ sample = false } = {}) {
      openSheet(ui.sheet);
      if (sample) {
        setTimeout(() => demoScan({ loadSample: true }), 260);
        return;
      }
      if (!s.busy) setStep(s.meals.length ? 3 : 1);
    },
    getIngredients: () => [...s.ingredients],
    deckKey(dir) {
      if (topSheet() === ui.sheet && s.step === 3 && isOpen(ui.sheet)) deck.commit(dir);
    },
    close() { closeSheet(ui.recipe); closeSheet(ui.sheet); }
  };
}
