/* Drone-show particle portrait
   swarm -> rotating sphere -> morph into dotted image, with fireworks.
   Edit CONFIG to tweak the look and timing. */
(() => {
"use strict";

const CONFIG = {
  seed: 11,
  message: "you can change this picture,title,and message click on setting .",   // fades in under the portrait ("" for none)
  label: "particle",                                   // dotted word under the portrait ("" for none)
  color: [255, 186, 150],                             // dot colour (peach)
  dots: 85,                                           // dots across the portrait (more = finer, slower)
  dot: 2.4,                                           // dot core size
  minLum: 0.1, gamma: null,                           // which pixels become dots / contrast (gamma null = auto)
  spin: 0.7, tilt: 0.35,
  timeline: { gather: 3.4, sphereEnd: 6.4 },          // seconds
  fireworksFrom: 7.0,
  loopAfter: 0                                        // seconds to hold before looping (0 = no loop)
};

const $ = id => document.getElementById(id);
const canvas = $("stage"), ctx = canvas.getContext("2d");
let W = 0, H = 0, SC = 1, K = 1;                       // viewport size, pixel ratio, layout scale
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ---------- glow sprites (pre-rendered per brightness level) ---------- */
const B = 24, sprites = [];
function makeSprites() {
  const [r, g, b] = CONFIG.color;
  for (let k = 0; k < B; k++) {
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d"), a = (k + 1) / B * .85;
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, `rgba(255,240,230,${a})`);
    gr.addColorStop(.22, `rgba(${r},${g},${b},${a * .9})`);
    gr.addColorStop(.5, `rgba(${r},${g},${b},${a * .18})`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32); sprites.push(c);
  }
}

/* ---------- night-sky background with skyline ---------- */
function makeBackground() {
  const c = document.createElement("canvas"); c.width = W * SC; c.height = H * SC;
  const x = c.getContext("2d"); x.scale(SC, SC);
  const rnd = mulberry32(7), u = Math.min(W, H) / 720;
  x.fillStyle = "#020204"; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W * .5, H * .95, 10, W * .5, H * .95, Math.max(W, H) * .8);
  g.addColorStop(0, "rgba(150,50,190,.55)"); g.addColorStop(.5, "rgba(60,20,90,.25)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.1 + rnd() * .3})`; x.fillRect(rnd() * W, rnd() * H * .7, 1.2 * u, 1.2 * u); }
  for (let bx = -10; bx < W; ) {
    const bw = (24 + rnd() * 46) * u, bh = (28 + rnd() * 90) * u, by = H - bh;
    x.fillStyle = "#05050a"; x.fillRect(bx, by, bw, bh);
    for (let k = 0; k < bw * bh / (260 * u * u); k++) {
      x.fillStyle = `rgba(255,200,120,${.12 + rnd() * .3})`;
      x.fillRect(bx + 3 + rnd() * (bw - 6), by + 4 + rnd() * (bh - 8), 1.6 * u, 1.6 * u);
    }
    bx += bw + (2 + rnd() * 6) * u;
  }
  return c;
}

/* ---------- build particles from the image ---------- */
let img = null, P = null, bg = null, msgY = 0;

function gridPoints(w, h, gap, fn) {            // hexagonal grid
  const out = [], rh = gap * .866; let row = 0;
  for (let y = gap / 2; y < h; y += rh, row++)
    for (let x = row % 2 ? gap : gap / 2; x < w; x += gap) out.push([x, y, fn(x, y)]);
  return out;
}

function imagePoints() {
  const asp = img.width / img.height;
  const iw = Math.min(W * .88, H * .56 * asp), ih = iw / asp;      // fit the picture inside the screen
  K = iw / 640;
  const w = Math.round(iw), h = Math.round(ih), gap = iw / CONFIG.dots;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;     // throws if the canvas is tainted
  const raw = gridPoints(w, h, gap, (px, py) => {
    const i = ((py | 0) * w + (px | 0)) * 4;
    return (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 255 * (d[i + 3] / 255);
  });
  const sorted = raw.map(p => p[2]).sort((a, b) => a - b);
  const lo = sorted[(sorted.length * .04) | 0], hi = sorted[(sorted.length * .97) | 0] || 1;
  const ox = (W - w) / 2, oy = H * .38 - h / 2, pts = [];
  const norm = raw.map(r => clamp((r[2] - lo) / ((hi - lo) || 1)));
  let gm = CONFIG.gamma;                                         // null = pick contrast automatically per image
  if (gm == null) {
    const med = norm.slice().sort((p, q) => p - q)[norm.length >> 1] || .5;
    gm = clamp(Math.log(.45) / Math.log(clamp(med, .05, .95)), .6, 1.3);   // dark photos get lifted, bright ones deepened
  }
  raw.forEach(([px, py], i) => {
    const n = Math.pow(norm[i], gm);
    if (n > CONFIG.minLum) pts.push({ x: ox + px, y: oy + py, b: n });
  });
  return { pts, h, oy, gap };
}

function labelPoints(text, y, gap) {
  if (!text) return [];
  const lh = Math.round(100 * K), fs = Math.round(56 * K);
  const c = document.createElement("canvas"); c.width = Math.ceil(W); c.height = lh;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = `800 ${fs}px "Arial Black", Impact, Arial, sans-serif`;
  if ("letterSpacing" in x) x.letterSpacing = Math.round(8 * K) + "px";
  x.fillText(text.toUpperCase(), c.width / 2, lh / 2);
  const d = x.getImageData(0, 0, c.width, lh).data, out = [];
  for (const [px, py] of gridPoints(c.width, lh, gap * .85, () => 0))
    if (d[((py | 0) * c.width + (px | 0)) * 4 + 3] > 128) out.push({ x: px, y: y - lh / 2 + py, b: .95 });
  return out;
}

const F = n => new Float32Array(n);
function build() {
  const rnd = mulberry32(CONFIG.seed);
  const { pts: ip, h, oy, gap } = imagePoints();
  msgY = oy + h + 62 * K + (CONFIG.label ? 70 * K : 0);
  const pts = ip.concat(labelPoints(CONFIG.label, oy + h + 62 * K, gap));
  for (let i = pts.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
  const N = pts.length;
  const p = { N, tx: F(N), ty: F(N), tb: F(N), ph: F(N), sd: F(N), dl: F(N), du: F(N), ax: F(N), ay: F(N),
    ux: F(N), uy: F(N), uz: F(N), sx: F(N), sy: F(N), dx: F(N), dy: F(N), ddz: F(N), ds: F(N) };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
  const ca = Math.cos(-.35), sa = Math.sin(-.35), o = { x: 0, y: 0, dz: 0, s: 1 };
  for (let i = 0; i < N; i++) {
    p.tx[i] = pts[i].x; p.ty[i] = pts[i].y; p.tb[i] = pts[i].b; p.ph[i] = rnd() * 6.283;
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), phi = i * 2.399963;   // fibonacci sphere
    p.ux[i] = Math.cos(phi) * r; p.uy[i] = y; p.uz[i] = Math.sin(phi) * r;
    const lx = gauss() * W * .18, ly = gauss() * H * .04;                                   // starting swarm cloud
    p.sx[i] = W * .35 + lx * ca - ly * sa; p.sy[i] = H * .76 + lx * sa + ly * ca;
    p.sd[i] = rnd() * .9; p.dl[i] = rnd() * 1.2; p.du[i] = 1.9 + rnd() * .9;
    const a = rnd() * 6.283, m = (40 + rnd() * 190) * K; p.ax[i] = Math.cos(a) * m; p.ay[i] = Math.sin(a) * m;
    proj(p, i, CONFIG.timeline.sphereEnd + p.dl[i], o);                            // where it leaves the sphere
    p.dx[i] = o.x; p.dy[i] = o.y; p.ddz[i] = o.dz; p.ds[i] = o.s;
  }
  return p;
}

function proj(p, i, t, o) {
  const R = Math.min(W, H) * .3, a = t * CONFIG.spin, ca = Math.cos(a), sa = Math.sin(a);
  const x = p.ux[i] * ca + p.uz[i] * sa, z = -p.ux[i] * sa + p.uz[i] * ca, y = p.uy[i];
  const ct = Math.cos(CONFIG.tilt), st = Math.sin(CONFIG.tilt);
  const y2 = y * ct - z * st, z2 = y * st + z * ct, s = 900 / (900 - z2 * R / K);
  o.x = W / 2 + x * R * s; o.y = H * .38 + y2 * R * s; o.dz = (z2 + 1) / 2; o.s = s;
}

/* ---------- drawing ---------- */
const o = { x: 0, y: 0, dz: 0, s: 1 };
function drawParticles(t) {
  const p = P, tG = CONFIG.timeline.gather, tS = CONFIG.timeline.sphereEnd;
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < p.N; i++) {
    const dep = tS + p.dl[i], ph = p.ph[i];
    let x, y, al, sz;
    if (t < dep) {                                   // swarm -> sphere
      proj(p, i, t, o);
      x = o.x; y = o.y; al = .3 + .7 * o.dz; sz = CONFIG.dot * K * o.s * (.7 + .5 * o.dz);
      if (t < tG) {
        const e = ease(clamp((t - p.sd[i]) / (tG - .9))), w = 1 - e;
        x = lerp(p.sx[i], o.x, e) + Math.sin(t * 2.3 + ph) * 12 * K * w;
        y = lerp(p.sy[i], o.y, e) + Math.cos(t * 1.9 + ph * 1.3) * 9 * K * w;
        al = lerp(.6, al, e);
      }
      al *= .9 + .1 * Math.sin(t * 3 + ph);
    } else {                                         // sphere -> portrait
      const u = clamp((t - dep) / p.du[i]), e = ease(u), arc = Math.sin(Math.PI * e), fb = p.tb[i];
      x = lerp(p.dx[i], p.tx[i], e) + p.ax[i] * arc;
      y = lerp(p.dy[i], p.ty[i], e) + p.ay[i] * arc;
      al = lerp(.3 + .7 * p.ddz[i], .3 + .7 * fb, e);
      sz = lerp(CONFIG.dot * K * p.ds[i] * (.7 + .5 * p.ddz[i]), CONFIG.dot * K * (.75 + .6 * fb), e);
      if (u >= 1) { al *= .88 + .12 * Math.sin(t * 2.2 + ph * 5); x += Math.sin(t * .7 + ph) * .5 * K; y += Math.cos(t * .8 + ph) * .5 * K; }
    }
    al *= clamp(t / .8 - ph * .08);                  // fade in at start
    if (al < .03) continue;
    const d = sz * 4;
    ctx.drawImage(sprites[Math.min(B - 1, (al * B) | 0)], x - d / 2, y - d / 2, d, d);
  }
}

let fw = [], nextFw = 0;
function drawFireworks(dt, t) {
  if (t >= CONFIG.fireworksFrom && t >= nextFw) {
    const left = Math.random() < .5, x = W * (left ? .05 + Math.random() * .16 : .95 - Math.random() * .16);
    const y = H * (.2 + Math.random() * .5), cols = [[255, 90, 140], [120, 255, 120], [255, 170, 60], [110, 170, 255], [255, 230, 90]];
    const c = cols[(Math.random() * cols.length) | 0], sparks = [];
    for (let k = 0; k < 34; k++) { const a = 6.283 * k / 34 + Math.random() * .2, v = (35 + Math.random() * 55) * K;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.1 + Math.random() * .7 }); }
    fw.push({ sparks, c }); nextFw = t + .7 + Math.random();
  }
  ctx.globalCompositeOperation = "lighter";
  for (const f of fw) for (const s of f.sparks) {
    s.life += dt; s.vx *= .985; s.vy = s.vy * .985 + 30 * K * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    const a = clamp(1 - s.life / s.max); if (a <= 0) continue;
    ctx.fillStyle = `rgba(${f.c[0]},${f.c[1]},${f.c[2]},${a * .9})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, (1.6 * a + .4) * K, 0, 6.283); ctx.fill();
  }
  fw = fw.filter(f => f.sparks.some(s => s.life < s.max));
}

function drawMessage(t) {                           // fades in once the portrait has formed
  if (!CONFIG.message) return;
  const a = clamp((t - (END - .8)) / 1.4); if (a <= 0) return;
  let fs = Math.max(16, 27 * K);
  ctx.globalCompositeOperation = "source-over"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `italic 500 ${fs}px Georgia, "Times New Roman", serif`;
  const mw = ctx.measureText(CONFIG.message).width;
  if (mw > W * .9) { fs *= W * .9 / mw; ctx.font = `italic 500 ${fs}px Georgia, "Times New Roman", serif`; }
  ctx.globalAlpha = a; ctx.shadowColor = "rgba(255,170,130,.8)"; ctx.shadowBlur = fs * .6;
  ctx.fillStyle = "rgb(255,232,218)";
  ctx.fillText(CONFIG.message, W / 2, msgY + (1 - a) * 8);
  ctx.shadowBlur = 0; ctx.globalAlpha = 1;
}

/* ---------- loop / controls ---------- */
const END = CONFIG.timeline.sphereEnd + 1.2 + 2.8;
let t0 = performance.now(), last = t0;
const QUICK = CONFIG.timeline.sphereEnd - .8;      // skip the intro when the picture/title/message changes
function restart(skip = 0) { t0 = performance.now() - skip * 1000; fw = []; nextFw = 0; }

/* watermark: drawn into the canvas every frame, bottom-right; the animation only renders while it does */
const MARK = String.fromCharCode(100, 101, 108, 115, 111, 110, 109, 97, 114, 107);
let markOK = true;
function drawMark() {
  const fs = Math.max(11, Math.min(W, H) * .022), pad = Math.max(10, fs * .9);
  ctx.save();
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = .7;
  ctx.font = `700 ${fs}px system-ui, "Segoe UI", Arial, sans-serif`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
  ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "rgba(0,0,0,.95)"; ctx.shadowBlur = 5; ctx.fillStyle = "#fff";
  ctx.fillText(MARK, W - pad, H - pad);
  ctx.restore();
  markOK = MARK.length === 10 && MARK.split("").reduce((n, c) => n + c.charCodeAt(0), 0) === 1072;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!markOK) return;
  markOK = false;
  const t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
  if (CONFIG.loopAfter > 0 && t > END + CONFIG.loopAfter) restart();
  try {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    if (P) { drawParticles(t); drawFireworks(dt, t); drawMessage(t); }
  } finally { drawMark(); }
}

function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

function layout() {                                  // fit the canvas to the whole window
  W = window.innerWidth; H = window.innerHeight; SC = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * SC); canvas.height = Math.round(H * SC);
  bg = makeBackground();
  if (img) try { P = build(); } catch (e) { P = null; }
}

let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(layout, 120); });

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
/* ---------- settings panel ---------- */
const gear = $("gear"), panel = $("panel");
function setPanel(open) { panel.hidden = !open; gear.setAttribute("aria-expanded", open); }
gear.onclick = () => setPanel(panel.hidden);

function apply() { if (img) { try { P = build(); } catch (e) { P = null; } restart(QUICK); } }
function debounced(fn, ms = 350) { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; }

$("title").value = CONFIG.label;
$("message").value = CONFIG.message;
$("title").oninput = debounced(e => { CONFIG.label = e.target.value.trim(); apply(); });
$("message").oninput = debounced(e => { CONFIG.message = e.target.value.trim(); apply(); });

const readDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
function note(text) { const n = $("notice"); n.hidden = !text; n.textContent = text || ""; }
async function useFile(f) {
  if (!f || !f.type.startsWith("image/")) { $("fname").textContent = "Please choose an image file"; return; }
  const prev = img;
  try {
    img = await loadImage(await readDataURL(f));      // data URL: never blocked, works from disk and online
    P = build();                                      // throws if the image can't be used
    $("fname").textContent = f.name; note(""); restart(QUICK); setPanel(false);
  } catch (e) { img = prev; $("fname").textContent = "Couldn't read that image - try a PNG or JPG"; }
}
$("file").onchange = e => { useFile(e.target.files[0]); e.target.value = ""; };
window.addEventListener("dragover", e => e.preventDefault());
window.addEventListener("drop", e => { e.preventDefault(); useFile(e.dataTransfer.files[0]); });

canvas.addEventListener("click", () => { if (!panel.hidden) setPanel(false); else toggleFullscreen(); });
window.addEventListener("keydown", e => {
  if (e.key === "Escape") setPanel(false);
  if (e.target.tagName === "INPUT") return;                 // don't hijack typing
  if (e.key === "f" || e.key === "F") toggleFullscreen();
  if (e.key === "r" || e.key === "R" || e.code === "Space") restart();
});

(async function init() {
  makeSprites(); layout();
  const name = window.DEFAULT_IMAGE || "particle-placeholder.svg";  // set in image-data.js
  try { img = await loadImage(name); layout(); } catch (e) { img = null; }
  if (!P && window.FALLBACK_IMAGE && name === window.FALLBACK_IMAGE_FOR) {   // shipped picture also works when opened from disk
    try { img = await loadImage(window.FALLBACK_IMAGE); layout(); } catch (e) {}
  }
  if (!P) note(img
    ? "Your browser blocks reading images straight from disk. Run start.bat / start.sh, or use Settings \u2192 Load image."
    : "Couldn't find \u201c" + name + "\u201d. Put it in this folder and check the filename in image-data.js.");
  restart();
  requestAnimationFrame(frame);
})();
})();
