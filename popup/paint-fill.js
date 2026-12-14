// The contact email fills with lime paint: it rises up through the letters
// with a wobbly surface, then drains, over and over. The paint is drawn on
// a small canvas and shown only inside the letters (background-clip: text).
// People who ask for less motion get the letters half full, still.

const PAINT = '#8DC63F';   // the splat lime
const FPS = 24;
const CYCLE_SECONDS = 12; // one rise and drain

export function startPaintFill(el) {
  const dpr = Math.min(3, Math.max(2, devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  ctx.scale(dpr, dpr);
  el.classList.add('paint-fill');

  function draw(t) {
    // The letters are see-through, so the colour comes from around them
    // (and follows the theme when it changes).
    const ink = getComputedStyle(el.parentElement).color;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;

    // 0 empty, 1 full: up and back down once per cycle.
    const full = 0.5 - 0.5 * Math.cos((t / CYCLE_SECONDS) * 2 * Math.PI);
    const level = h * (1 - full);
    ctx.fillStyle = PAINT;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) ctx.lineTo(x, level + Math.sin(x * 0.08 + t * 4) * 2.5);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    el.style.backgroundImage = `url(${canvas.toDataURL()})`;
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(CYCLE_SECONDS / 4); // half full
    return;
  }
  let last = 0;
  const frame = (now) => {
    if (now - last >= 1000 / FPS) {
      last = now;
      draw(now / 1000);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
