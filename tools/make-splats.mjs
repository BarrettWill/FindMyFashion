// Generates the paint-splat shapes used behind buttons and tabs and for the
// toolbar icon. Run: node tools/make-splats.mjs
// A splat is a smooth lumpy body, a few tapered arms that end in round
// blobs, and loose droplets, all one fill. Seeded: the same seed always
// draws the same splat.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => Number(n.toFixed(1));

// Closed Catmull-Rom spline through the points, as an SVG path.
function smoothPath(points) {
  const n = points.length;
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
}

export function splat({ seed, width, height, rx, ry, arms, droplets, reach: reachRange = [1.18, 1.5], angles = null, armWidth = 1, pointed = false }) {
  const rand = rng(seed);
  const cx = width / 2;
  const cy = height / 2;
  const unit = Math.min(rx, ry);

  // Body: an ellipse whose edge wobbles with a few low-frequency waves.
  const waves = [3, 4, 5, 7].map((k) => ({ k, amp: 0.03 + rand() * 0.06, phase: rand() * Math.PI * 2 }));
  const edge = (a) => 1 + waves.reduce((s, w) => s + w.amp * Math.sin(w.k * a + w.phase), 0);
  const count = 48;
  const body = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const r = edge(a);
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
  });

  const parts = [`<path d="${smoothPath(body)}"/>`];

  // Arms: spread around the body, each a tapered neck with a round end.
  const tips = [];
  for (let i = 0; i < arms; i++) {
    const spread = ((i + 0.2 + rand() * 0.6) / arms) * Math.PI * 2;
    const a = angles ? angles[i] + (rand() - 0.5) * 0.2 : spread;
    const reach = reachRange[0] + rand() * (reachRange[1] - reachRange[0]);
    const dir = [Math.cos(a), Math.sin(a)];
    const at = (r) => [cx + dir[0] * rx * r, cy + dir[1] * ry * r];
    const start = at(0.7);
    const end = at(reach);
    const len = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const n = [-(end[1] - start[1]) / len, (end[0] - start[0]) / len];
    const w0 = unit * (0.36 + rand() * 0.14) * armWidth;
    const w1 = unit * (0.1 + rand() * 0.06);
    const blob = unit * (0.15 + rand() * 0.08);
    if (pointed) {
      // A tapered spike that ends in a point, like flicked paint.
      const mid = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
      const bend = (rand() - 0.5) * w0 * 0.6; // a slight curve, so spikes aren't ruler-straight
      parts.push(
        `<path d="M${f(start[0] + n[0] * w0)} ${f(start[1] + n[1] * w0)}`
        + `Q${f(mid[0] + n[0] * (w0 * 0.3 + bend))} ${f(mid[1] + n[1] * (w0 * 0.3 + bend))} ${f(end[0])} ${f(end[1])}`
        + `Q${f(mid[0] - n[0] * (w0 * 0.3 - bend))} ${f(mid[1] - n[1] * (w0 * 0.3 - bend))} ${f(start[0] - n[0] * w0)} ${f(start[1] - n[1] * w0)}Z"/>`,
      );
      tips.push({ a, reach });
      continue;
    }
    parts.push(
      `<path d="M${f(start[0] + n[0] * w0)} ${f(start[1] + n[1] * w0)}`
      + `Q${f((start[0] + end[0]) / 2 + n[0] * w1 * 1.2)} ${f((start[1] + end[1]) / 2 + n[1] * w1 * 1.2)} ${f(end[0] + n[0] * w1)} ${f(end[1] + n[1] * w1)}`
      + `L${f(end[0] - n[0] * w1)} ${f(end[1] - n[1] * w1)}`
      + `Q${f((start[0] + end[0]) / 2 - n[0] * w1 * 1.2)} ${f((start[1] + end[1]) / 2 - n[1] * w1 * 1.2)} ${f(start[0] - n[0] * w0)} ${f(start[1] - n[1] * w0)}Z"/>`,
      `<circle cx="${f(end[0])}" cy="${f(end[1])}" r="${f(blob)}"/>`,
    );
    tips.push({ a, reach });
  }

  // Droplets: flung a little past the arms.
  for (let k = 0; k < droplets; k++) {
    const tip = tips[Math.floor(rand() * tips.length)];
    const a = tip.a + (rand() - 0.5) * 0.5;
    const r = tip.reach + 0.18 + rand() * 0.22;
    parts.push(`<circle cx="${f(cx + Math.cos(a) * rx * r)}" cy="${f(cy + Math.sin(a) * ry * r)}" r="${f(unit * (0.05 + rand() * 0.06))}"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();

function main() {
const out = (rel, text) => {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

// Splats after the 1cland site: a lumpy body with tapered, pointed spikes
// flicked out all round and a few loose drops. Kept compact so the buttons
// don't sprawl sideways. Two seeds, so neighbouring buttons don't look
// stamped from the same shape; the short one sits behind the active tab.
const D = Math.PI / 180;
const spiky = { width: 176, height: 112, rx: 64, ry: 32, arms: 7, droplets: 3, reach: [1.25, 1.5], armWidth: 0.75, pointed: true };
out('popup/splats/button-a.svg', splat({ seed: 29, ...spiky, angles: [-148, -112, -70, -30, 24, 72, 146].map((a) => a * D) }));
out('popup/splats/button-b.svg', splat({ seed: 72, ...spiky, angles: [-150, -100, -55, -15, 35, 95, 160].map((a) => a * D) }));
out('popup/splats/tab.svg', splat({ seed: 1, width: 150, height: 84, rx: 52, ry: 22, arms: 6, droplets: 2, reach: [1.3, 1.6], armWidth: 0.7, pointed: true, angles: [-155, -100, -40, 20, 80, 160].map((a) => a * D) }));
// Square splat for the toolbar icon.
out('popup/splats/icon.svg', splat({ seed: 7, width: 128, height: 128, rx: 36, ry: 36, arms: 7, droplets: 3 }));
console.log('splats written');
}
