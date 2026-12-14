// Design preview only (never part of the extension; packaging leaves out
// popup/mock*): a list under the popup showing patterns that could move
// inside the contact email's letters, each at a large size and at the
// popup's real size.

const EMAIL = 'wfbarrett.nyc@gmail.com';

const rand = (n) => Math.floor(Math.random() * n);
const ASCII_RAMP = ' .:-=+*#%@';

// Each pattern draws one frame: (ctx, w, h, t seconds, colour, state).
// cell is the character size for ASCII patterns, scaled to the letters.
const PATTERNS = [
  {
    group: 'ASCII',
    name: 'Waves',
    note: 'Drifting light drawn as characters from dim to bright. What the popup has now.',
    draw(ctx, w, h, t, color, s) {
      grid(ctx, w, h, s.cell, color, 0.3, (u, v) => {
        const b = 0.5 + 0.25 * Math.sin(u * 9 - t * 1.7 + Math.sin(v * 4 + t * 0.6) * 1.5)
          + 0.2 * Math.sin(v * 7 + t * 1.1 + u * 3)
          + 0.25 * Math.cos(Math.hypot(u - 0.5 - 0.4 * Math.sin(t * 0.5), (v - 0.5) * 0.3) * 14 - t * 2.4);
        return ASCII_RAMP[Math.round(Math.min(1, Math.max(0, b)) * (ASCII_RAMP.length - 1))];
      });
    },
  },
  {
    group: 'ASCII',
    name: 'Matrix rain',
    note: 'Columns of characters falling, brightest at the head of each stream.',
    draw(ctx, w, h, t, color, s) {
      const cols = Math.ceil(w / s.cell), rows = Math.ceil(h / s.cell);
      s.heads ??= Array.from({ length: cols }, () => Math.random() * rows * 2);
      s.speed ??= Array.from({ length: cols }, () => 0.6 + Math.random() * 1.2);
      s.chars ??= Array.from({ length: cols * rows }, () => '01ABCDEF$#&*<>'[rand(14)]);
      base(ctx, w, h, color, 0.12);
      setFont(ctx, s.cell);
      for (let x = 0; x < cols; x++) {
        const head = (s.heads[x] + t * s.speed[x] * rows * 0.8) % (rows * 2);
        for (let y = 0; y < rows; y++) {
          const behind = head - y;
          if (behind < 0 || behind > rows) continue;
          if (Math.random() < 0.03) s.chars[y * cols + x] = '01ABCDEF$#&*<>'[rand(14)];
          ctx.globalAlpha = behind < 1 ? 1 : Math.max(0.15, 1 - behind / rows);
          ctx.fillStyle = behind < 1 ? '#fff' : color;
          ctx.fillText(s.chars[y * cols + x], (x + 0.5) * s.cell, (y + 0.5) * s.cell);
        }
      }
      ctx.globalAlpha = 1;
    },
  },
  {
    group: 'ASCII',
    name: 'Scrolling words',
    note: 'Tiny rows of words sliding sideways, each row the other way.',
    draw(ctx, w, h, t, color, s) {
      base(ctx, w, h, color, 0.25);
      const line = 'NEW · SOLD · FIND MY FASHION · PINNED · ';
      setFont(ctx, s.cell * 1.1);
      ctx.textAlign = 'left';
      const step = s.cell * 1.15;
      const lineW = ctx.measureText(line).width;
      ctx.fillStyle = color;
      for (let y = 0, row = 0; y < h + step; y += step, row++) {
        const dir = row % 2 ? 1 : -1;
        const off = ((t * 18 * dir) % lineW + lineW) % lineW;
        for (let x = -off; x < w; x += lineW) ctx.fillText(line, x, y + step / 2);
      }
      ctx.textAlign = 'center';
    },
  },
  {
    group: 'ASCII',
    name: 'Glitch',
    note: 'Solid most of the time; every few seconds it breaks into characters and shifted slices.',
    draw(ctx, w, h, t, color, s) {
      const phase = t % 2.6;
      if (phase > 0.35) { base(ctx, w, h, color, 1); return; }
      base(ctx, w, h, color, 0.4);
      grid(ctx, w, h, s.cell, color, 0, () => (Math.random() < 0.7 ? '#%@&$X'[rand(6)] : ' '));
      for (let i = 0; i < 4; i++) {
        const y = rand(h), bh = 2 + rand(h / 4), dx = rand(16) - 8;
        ctx.drawImage(ctx.canvas, 0, y * s.dpr, w * s.dpr, bh * s.dpr, dx, y, w, bh);
        ctx.fillStyle = i % 2 ? 'rgba(255,0,80,0.55)' : 'rgba(0,220,255,0.55)';
        ctx.fillRect(0, y, w, 1.5);
      }
    },
  },
  {
    group: 'ASCII',
    name: 'Typing',
    note: 'Characters appear one by one like a terminal, with a blinking cursor, then it starts over.',
    draw(ctx, w, h, t, color, s) {
      const cols = Math.ceil(w / s.cell), rows = Math.ceil(h / s.cell), total = cols * rows;
      s.text ??= Array.from({ length: total }, (_, i) => EMAIL[i % EMAIL.length]);
      const shown = Math.floor((t * 90) % (total + 40));
      base(ctx, w, h, color, 0.15);
      setFont(ctx, s.cell);
      ctx.fillStyle = color;
      for (let i = 0; i < Math.min(shown, total); i++) {
        ctx.fillText(s.text[i], ((i % cols) + 0.5) * s.cell, (Math.floor(i / cols) + 0.5) * s.cell);
      }
      if (shown < total && Math.floor(t * 4) % 2) {
        ctx.fillRect((shown % cols) * s.cell, Math.floor(shown / cols) * s.cell, s.cell, s.cell);
      }
    },
  },
  {
    group: 'ASCII',
    name: 'Binary',
    note: 'Only 0s and 1s, flipping at random.',
    draw(ctx, w, h, t, color, s) {
      const cols = Math.ceil(w / s.cell), rows = Math.ceil(h / s.cell);
      s.bits ??= Array.from({ length: cols * rows }, () => rand(2));
      for (let i = 0; i < s.bits.length; i++) if (Math.random() < 0.08) s.bits[i] ^= 1;
      let i = 0;
      grid(ctx, w, h, s.cell, color, 0.3, () => String(s.bits[i++]));
    },
  },
  {
    group: 'Not ASCII',
    name: 'Halftone dots',
    note: 'Dots that swell and shrink in waves, like newspaper print.',
    draw(ctx, w, h, t, color, s) {
      base(ctx, w, h, color, 0.15);
      ctx.fillStyle = color;
      const step = s.cell * 1.1;
      for (let y = step / 2; y < h + step; y += step) {
        for (let x = step / 2; x < w + step; x += step) {
          const r = (0.5 + 0.5 * Math.sin(x * 0.12 + y * 0.18 - t * 3)) * step * 0.6;
          ctx.beginPath(); ctx.arc(x, y, Math.max(0.3, r), 0, Math.PI * 2); ctx.fill();
        }
      }
    },
  },
  {
    group: 'Not ASCII',
    name: 'Scanlines',
    note: 'Thin lines rolling down with a slight flicker, like an old TV.',
    draw(ctx, w, h, t, color) {
      base(ctx, w, h, color, 0.85 + 0.15 * Math.sin(t * 40));
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const gap = 3;
      const off = (t * 12) % gap;
      for (let y = -gap + off; y < h; y += gap) ctx.fillRect(0, y, w, 1);
      const bar = ((t * 0.4) % 1) * (h + 20) - 10;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(0, bar, w, 4);
    },
  },
  {
    group: 'Not ASCII',
    name: 'Paint fill',
    note: 'Lime paint rising up through the letters with a wobbly surface, then draining.',
    draw(ctx, w, h, t, color) {
      base(ctx, w, h, color, 0.35);
      const level = h * (1 - (0.5 - 0.5 * Math.cos(t * 0.9)));
      ctx.fillStyle = '#8DC63F';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) ctx.lineTo(x, level + Math.sin(x * 0.08 + t * 4) * 2.5);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    group: 'Not ASCII',
    name: 'Stripes',
    note: 'Diagonal stripes sliding along, like a barber pole.',
    draw(ctx, w, h, t, color) {
      base(ctx, w, h, color, 0.35);
      ctx.fillStyle = color;
      const p = 10, off = (t * 20) % (p * 2);
      for (let x = -h - p * 2 + off; x < w + h; x += p * 2) {
        ctx.beginPath();
        ctx.moveTo(x, h); ctx.lineTo(x + p, h); ctx.lineTo(x + p + h, 0); ctx.lineTo(x + h, 0);
        ctx.fill();
      }
    },
  },
  {
    group: 'Not ASCII',
    name: 'Static',
    note: 'TV noise: specks changing every frame.',
    draw(ctx, w, h, t, color, s) {
      const cw = ctx.canvas.width, ch = ctx.canvas.height;
      s.img ??= ctx.createImageData(cw, ch);
      const [r, g, b] = rgb(color);
      const d = s.img.data;
      for (let i = 0; i < d.length; i += 4) {
        const k = Math.random();
        d[i] = r + (255 - r) * k * 0.8; d[i + 1] = g + (255 - g) * k * 0.8; d[i + 2] = b + (255 - b) * k * 0.8;
        d[i + 3] = 120 + k * 135;
      }
      ctx.putImageData(s.img, 0, 0);
    },
  },
  {
    group: 'Not ASCII',
    name: 'Shimmer',
    note: 'A band of light sweeping across, like foil or a holographic sticker.',
    draw(ctx, w, h, t, color) {
      base(ctx, w, h, color, 1);
      const x = ((t * 0.5) % 1.4 - 0.2) * w;
      const g = ctx.createLinearGradient(x - 40, 0, x + 40, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  },
  {
    group: 'Not ASCII',
    name: 'Video',
    note: 'Footage playing through the letters. This is made-up moving colour as a stand-in; a real clip would play here instead.',
    draw(ctx, w, h, t) {
      ctx.fillStyle = '#1b1030';
      ctx.fillRect(0, 0, w, h);
      const blobs = [['#ff3d7f', 0.3, 0.9], ['#ffd23f', 0.7, 1.3], ['#3fd2ff', 0.5, 0.7], ['#8DC63F', 0.9, 1.1]];
      for (const [c, phase, speed] of blobs) {
        const x = w * (0.5 + 0.45 * Math.sin(t * speed + phase * 6));
        const y = h * (0.5 + 0.5 * Math.cos(t * speed * 1.3 + phase * 4));
        const g = ctx.createRadialGradient(x, y, 0, x, y, w * 0.25);
        g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    },
  },
];

function base(ctx, w, h, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
}
function setFont(ctx, cell) {
  ctx.font = `700 ${cell * 1.25}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}
function grid(ctx, w, h, cell, color, baseAlpha, charAt) {
  if (baseAlpha) base(ctx, w, h, color, baseAlpha);
  setFont(ctx, cell);
  ctx.fillStyle = color;
  const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const ch = charAt(x / cols, y / rows);
      if (ch && ch !== ' ') ctx.fillText(ch, (x + 0.5) * cell, (y + 0.5) * cell);
    }
  }
}
function rgb(color) {
  const m = color.match(/\d+(\.\d+)?/g) || [0, 0, 0];
  return m.slice(0, 3).map(Number);
}

// One sample: the email in heavy type, the pattern painted behind it and
// clipped to the letters.
function sample(pattern, size) {
  const el = document.createElement('span');
  el.className = 'pattern-sample';
  el.textContent = EMAIL;
  el.style.fontSize = `${size}px`;
  return { el, pattern, size, state: {} };
}

export function showPatternGallery() {
  const style = document.createElement('style');
  style.textContent = `
    .pattern-gallery { width: 720px; margin: 8px auto 48px; font-family: Nunito, sans-serif; color: #161A23; }
    .pattern-gallery h2 { font: 900 22px/1.2 Nunito, sans-serif; margin: 28px 0 4px; }
    .pattern-gallery > p { margin: 0 0 12px; color: #4A5060; font: 700 13px/1.4 Nunito, sans-serif; }
    .pattern-row { display: grid; grid-template-columns: 190px 1fr; gap: 6px 18px; align-items: center;
      padding: 14px 16px; margin: 0 0 8px; background: var(--bg); border-radius: 10px;
      box-shadow: 0 0 0 1px rgba(22,26,35,0.12); }
    .pattern-row h3 { margin: 0; font: 900 16px/1.2 Nunito, sans-serif; color: var(--ink); }
    .pattern-row .note { margin: 2px 0 0; font: 700 12px/1.35 Nunito, sans-serif; color: var(--muted); }
    .pattern-row .samples { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
    .pattern-row .real { font: 700 11px Nunito, sans-serif; color: var(--muted); display: flex; gap: 10px; align-items: center; }
    .pattern-sample { display: inline-block; font-weight: 900; line-height: 1.05; letter-spacing: 0.01em;
      color: transparent; -webkit-background-clip: text; background-clip: text; background-size: 100% 100%; }
  `;
  document.head.append(style);

  const color = () => getComputedStyle(document.querySelector('.contact')).color;
  const wrap = document.createElement('section');
  wrap.className = 'pattern-gallery';
  wrap.innerHTML = '<p>Design preview only, not in the extension: patterns that could move inside the email. Each shows large, then at the popup\'s real size.</p>';

  const samples = [];
  let group = '';
  for (const p of PATTERNS) {
    if (p.group !== group) {
      group = p.group;
      const h = document.createElement('h2');
      h.textContent = group;
      wrap.append(h);
    }
    const row = document.createElement('div');
    row.className = 'pattern-row';
    const info = document.createElement('div');
    info.innerHTML = `<h3></h3><p class="note"></p>`;
    info.querySelector('h3').textContent = p.name;
    info.querySelector('.note').textContent = p.note;
    const big = sample(p, 34);
    const small = sample(p, 18);
    const real = document.createElement('div');
    real.className = 'real';
    real.append('Real size', small.el);
    const box = document.createElement('div');
    box.className = 'samples';
    box.append(big.el, real);
    row.append(info, box);
    wrap.append(row);
    samples.push(big, small);
  }
  // After the popup itself (the body is the popup's frame in the preview).
  document.documentElement.append(wrap);

  const dpr = 2;
  for (const s of samples) {
    s.w = s.el.offsetWidth; s.h = s.el.offsetHeight;
    s.canvas = document.createElement('canvas');
    s.canvas.width = Math.ceil(s.w * dpr); s.canvas.height = Math.ceil(s.h * dpr);
    s.ctx = s.canvas.getContext('2d');
    s.ctx.scale(dpr, dpr);
    s.state.cell = Math.max(3, s.size / 5.5);
    s.state.dpr = dpr;
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  const frame = (now) => {
    if (now - last >= 1000 / 14) {
      last = now;
      const c = color();
      for (const s of samples) {
        s.ctx.save();
        s.ctx.clearRect(0, 0, s.w, s.h);
        s.pattern.draw(s.ctx, s.w, s.h, now / 1000, c, s.state);
        s.ctx.restore();
        s.el.style.backgroundImage = `url(${s.canvas.toDataURL()})`;
      }
    }
    if (!still) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
