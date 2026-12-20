// Shareable Dinner Pass PNG, drawn locally with Canvas2D (no network, no libraries).
// Same look as the on-screen pass: grainy deep Bordeaux, a Sunlit Apricot disc, the dish photo,
// a tilted white "Dinner locked" stamp, rejection count and date.
import { DIM_LABELS } from './taste.js?v=3.1';

const W = 1080;
const H = 1350;
const C = {
  wine: '#2A0812',
  deep: '#3A0A16',
  bordeaux: '#7B162E',
  apricot: '#F5AC72',
  emerald: '#177E58',
  paper: '#F6F4F1',
  ink: '#140A0D'
};

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function coverDraw(ctx, img, x, y, w, h) {
  const r = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / r;
  const sh = h / r;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function grain(ctx) {
  const n = document.createElement('canvas');
  n.width = 256;
  n.height = 256;
  const g = n.getContext('2d');
  const data = g.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = Math.random() * 255;
    data.data[i] = v; data.data[i + 1] = v; data.data[i + 2] = v; data.data[i + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = ctx.createPattern(n, 'repeat');
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/**
 * @returns {Promise<Blob|null>}
 */
export async function renderScorecard({ dish, rejections, leanings = [], modeLabel = 'Settled', date = '' }) {
  try {
    await Promise.all([
      document.fonts.load('400 120px "Instrument Serif"'),
      document.fonts.load('italic 400 60px "Instrument Serif"'),
      document.fonts.load('600 40px "Inter Tight"'),
      document.fonts.load('800 40px "Inter Tight"')
    ]);
  } catch {
    // fonts are a nicety; system fallbacks still render
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const pad = 72;

  // Deep Bordeaux ground with the apricot disc and a quiet emerald one, then grain.
  ctx.fillStyle = C.wine;
  ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.deep);
  bg.addColorStop(1, C.wine);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.apricot;
  ctx.beginPath();
  ctx.arc(W - 40, 40, 250, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.emerald;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(-30, H + 10, 230, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  grain(ctx);

  // Brand row
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.paper;
  ctx.font = '400 84px "Instrument Serif", Georgia, serif';
  ctx.fillText('Anything', pad, 152);
  const ww = ctx.measureText('Anything').width;
  ctx.fillStyle = C.apricot;
  ctx.fillText('.', pad + ww, 152);
  ctx.fillStyle = C.ink;
  ctx.font = '800 26px "Inter Tight", system-ui, sans-serif';
  ctx.textAlign = 'right';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText('DINNER PASS', W - pad, 140);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';

  // Photo
  const py = 214;
  const ph = 600;
  const img = await loadImage(dish.photo || dish.photoUrl);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, py, W - pad * 2, ph, 36);
  ctx.clip();
  if (img) {
    coverDraw(ctx, img, pad, py, W - pad * 2, ph);
    const g = ctx.createLinearGradient(0, py + ph * 0.5, 0, py + ph);
    g.addColorStop(0, 'rgba(20,10,13,0)');
    g.addColorStop(1, 'rgba(20,10,13,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(pad, py, W - pad * 2, ph);
  } else {
    ctx.fillStyle = C.bordeaux;
    ctx.fillRect(pad, py, W - pad * 2, ph);
    ctx.fillStyle = C.paper;
    ctx.font = '400 280px "Instrument Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText((dish.name.trim()[0] || 'A').toUpperCase(), W / 2, py + ph / 2 + 100);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(246,244,241,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pad, py, W - pad * 2, ph, 36);
  ctx.stroke();

  // The stamp, tilted, slammed onto the photo's corner
  ctx.save();
  ctx.translate(W - pad - 190, py + ph - 10);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(-180, -46, 360, 92, 46);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = C.emerald;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-138, 0);
  ctx.lineTo(-120, 18);
  ctx.lineTo(-88, -16);
  ctx.stroke();
  ctx.fillStyle = C.emerald;
  ctx.font = '800 38px "Inter Tight", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Dinner locked', -68, 2);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';

  // Dish name + how it was settled
  ctx.fillStyle = C.paper;
  ctx.font = '400 100px "Instrument Serif", Georgia, serif';
  const lines = wrap(ctx, dish.name, W - pad * 2).slice(0, 2);
  let y = py + ph + 132;
  for (const line of lines) {
    ctx.fillText(line, pad, y);
    y += 94;
  }
  ctx.fillStyle = 'rgba(246,244,241,0.72)';
  ctx.font = '600 30px "Inter Tight", system-ui, sans-serif';
  const lean = leanings.length ? ` · Leaning ${leanings.map((d) => DIM_LABELS[d]?.short.toLowerCase() || d).join(', ')}` : '';
  ctx.fillText(`${modeLabel}${lean}`, pad, y - 40);

  // Stats
  const sy = H - 150;
  ctx.strokeStyle = 'rgba(246,244,241,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, sy - 70);
  ctx.lineTo(W - pad, sy - 70);
  ctx.stroke();
  const stat = (x, label, value, color) => {
    ctx.fillStyle = 'rgba(246,244,241,0.6)';
    ctx.font = '700 22px "Inter Tight", system-ui, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText(label, x, sy - 22);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = color;
    ctx.font = '800 46px "Inter Tight", system-ui, sans-serif';
    ctx.fillText(value, x, sy + 30);
  };
  stat(pad, 'LOCKED ON', date || new Date().toLocaleDateString('en-GB'), C.paper);
  stat(pad + 360, 'REJECTIONS', String(rejections), rejections >= 37 ? C.apricot : C.paper);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.apricot;
  ctx.font = 'italic 400 46px "Instrument Serif", Georgia, serif';
  ctx.fillText(rejections >= 37 ? '“Me nah know.”' : 'She said “anything.”', W - pad, sy + 26);
  ctx.fillStyle = 'rgba(246,244,241,0.55)';
  ctx.font = '600 22px "Inter Tight", system-ui, sans-serif';
  ctx.fillText('matsolutions.gy/anything', W - pad, H - 52);
  ctx.textAlign = 'left';

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}
