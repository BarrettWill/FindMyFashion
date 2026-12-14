// Background dot grid that warms up around the cursor, like price stickers
// catching the light. Drawn on one canvas behind the popup's content.
// Each dot gets its own reach and distance shape, so the lit area is an
// uneven blob rather than a perfect circle.

const STEP = 20;            // grid spacing, px
const DOT = 2.6;            // idle dot radius, px
const GROW = 0.75;          // extra size at full glow
// Colours come from the theme: --dot-idle at rest, --fresh at full glow.
const cssColor = (name, fallback) => {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : fallback;
};
let IDLE = cssColor('--dot-idle', [221, 224, 230]);
let HOT = cssColor('--fresh', [226, 51, 107]);
const FADE_MS = 280;

export function startDots(canvas) {
  // Read the theme's colours now, after the popup has applied a saved theme.
  IDLE = cssColor('--dot-idle', IDLE);
  HOT = cssColor('--fresh', HOT);
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let dots = [];
  let w = 0;
  let h = 0;
  let pointer = null;   // last cursor position, kept while fading out
  let strength = 0;     // 0..1, eases in on enter and out on leave
  let target = 0;
  let last = 0;
  let raf = 0;

  // Small deterministic hash so every dot keeps the same personality.
  const hash = (n) => {
    const x = Math.sin(n * 127.1) * 43758.5453;
    return x - Math.floor(x);
  };

  function build() {
    const ratio = window.devicePixelRatio || 1;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    dots = [];
    const cols = Math.ceil(w / STEP) + 1;
    const rows = Math.ceil(h / STEP) + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = hash(r * 977 + c * 131);
        dots.push({
          x: c * STEP + STEP / 2,
          y: r * STEP + STEP / 2,
          reach: 58 + seed * 44,          // 58..102 px
          shape: Math.floor(seed * 4),    // which distance measure
          stretch: 0.75 + hash(seed) * 0.5,
        });
      }
    }
    draw();
  }

  function distance(d, px, py) {
    const dx = px - d.x;
    const dy = py - d.y;
    switch (d.shape) {
      case 0: return (Math.abs(dx) + Math.abs(dy)) * 0.8;                // diamond
      case 1: return Math.hypot(dx * d.stretch, dy / d.stretch);       // ellipse
      case 2: return Math.max(Math.abs(dx), Math.abs(dy)) * 1.15;      // square
      default: return Math.hypot(dx, dy) * d.stretch;                  // circle
    }
  }

  const mix = (a, b, t) => Math.round(a + (b - a) * t);

  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const d of dots) {
      let t = 0;
      if (pointer && strength > 0) {
        const dist = distance(d, pointer.x, pointer.y);
        if (dist < d.reach) t = (1 - dist / d.reach) ** 1.1 * strength;
      }
      ctx.fillStyle = t
        ? `rgb(${mix(IDLE[0], HOT[0], t)},${mix(IDLE[1], HOT[1], t)},${mix(IDLE[2], HOT[2], t)})`
        : `rgb(${IDLE[0]},${IDLE[1]},${IDLE[2]})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, DOT * (1 + GROW * t), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(now) {
    const dt = last ? now - last : 16;
    last = now;
    const stepAmt = dt / FADE_MS;
    strength = target > strength
      ? Math.min(target, strength + stepAmt)
      : Math.max(target, strength - stepAmt);
    draw();
    if (strength !== target) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; }
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
    else draw();
  }

  function onMove(e) {
    if (reduced.matches) return;
    const rect = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    target = 1;
    kick();
  }

  function onLeave() {
    target = 0;
    kick();
  }

  build();
  new ResizeObserver(build).observe(canvas);
  // Listen on the popup's own box, so in the framed preview the glow stops
  // at the popup's edge just as it would in the real popup.
  const area = canvas.parentElement;
  area.addEventListener('pointermove', onMove, { passive: true });
  area.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);
  reduced.addEventListener('change', () => { target = 0; strength = 0; draw(); });

  // Call after the theme changes so the dots pick up its colours.
  return {
    refresh() {
      IDLE = cssColor('--dot-idle', IDLE);
      HOT = cssColor('--fresh', HOT);
      draw();
    },
  };
}
