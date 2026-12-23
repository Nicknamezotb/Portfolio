// Visionneuse. Un seul état (ruban t, photo x/y/zoom, fond) animé par des ressorts : tout geste peut interrompre
// une animation en cours et repart exactement de là où en est l'image. Rien n'est jamais verrouillé.
import { $, $$, still, clamp, nav } from './dom';

/** s : vignette, l : grande photo, r : format, c : teinte d'attente, w : largeur réelle, el : case d'où elle s'ouvre */
export type Item = { s: string; l: string; r: number; c: string; w: number; alt: string; el?: HTMLElement };
type State = { t: number; x: number; y: number; z: number; b: number };
type Slide = { el: HTMLElement; im: HTMLImageElement; i: number };

const GAP = 24;
const W = () => innerWidth, H = () => innerHeight;
/** Résistance au bord : plus on tire, moins ça vient */
const rubber = (d: number, size: number) => Math.sign(d) * (1 - 1 / ((Math.abs(d) * 0.55) / size + 1)) * size;
const icon = (d: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="${d}"/></svg>`;

let D: HTMLDialogElement, back: HTMLElement, rail: HTMLElement, strip: HTMLElement, slides: Slide[];
let items: Item[] = [], i = 0, isOpen = false, closing = false, title = '';
let S: State = { t: 0, x: 0, y: 0, z: 1, b: 1 };
let raf = 0, idle: ReturnType<typeof setTimeout>, hist = false;
const ready = new Set<string>();

/** Taille d'une photo à l'écran, et son décalage vertical (place laissée aux commandes sur ordinateur) */
const fit = (r: number) => {
  const small = W() < 760, px = small ? 0 : 84, pt = small ? 0 : 60, pb = small ? 0 : W() < 1000 || H() < 620 ? 20 : 84;
  const aw = W() - 2 * px, ah = H() - pt - pb, w = Math.min(aw, ah * r);
  return { w, h: w / r, cy: pt + ah / 2 - H() / 2 };
};
const natural = () => Math.max(slides[1].im.naturalWidth, items[i].w || 0) || 1600;
// Zoom : jusqu'aux vrais pixels de la photo
const zoomIn = () => clamp(natural() / fit(items[i].r).w / devicePixelRatio, 1.6, 4);
const zoomMax = () => Math.max(2.4, zoomIn() * 1.3);

function build() {
  D = document.createElement('dialog');
  D.className = 'vw';
  D.setAttribute('aria-label', 'Photo en plein écran');
  D.tabIndex = -1;
  D.innerHTML = `<div class="vb"></div><div class="vt">${'<div class="vs"><img alt="" draggable="false"></div>'.repeat(3)}</div>
    <div class="vh"><span aria-live="polite"><b class="vn"></b> <span class="vc"></span></span>
      <button data-a="zoom" aria-label="Zoomer">${icon('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21M10.5 7.8v5.4M7.8 10.5h5.4')}</button>
      <button data-a="close" aria-label="Fermer">${icon('M5 5l14 14M19 5 5 19')}</button></div>
    <button class="vp" data-a="prev" aria-label="Photo précédente">${icon('M15 4l-8 8 8 8')}</button>
    <button class="vp n" data-a="next" aria-label="Photo suivante">${icon('M9 4l8 8-8 8')}</button>
    <div class="vf" tabindex="-1"></div>`;
  document.body.append(D);
  back = $('.vb', D)!; rail = $('.vt', D)!; strip = $('.vf', D)!;
  slides = $$('.vs', D).map((el) => ({ el, im: $<HTMLImageElement>('img', el)!, i: -1 }));

  D.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'prev') go(-1);
    else if (a === 'next') go(1);
    else if (a === 'close') shut();
    else if (a === 'zoom') S.z > 1.01 ? reset() : zoomAt(zoomIn(), W() / 2, H() / 2);
    const f = t.closest<HTMLElement>('.vf button');
    if (f) jump(+f.dataset.i!);
    wake();
  });
  D.addEventListener('cancel', (e) => { e.preventDefault(); S.z > 1.01 ? reset() : shut(); });
  D.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => go(-1), ArrowRight: () => go(1), Home: () => jump(0), End: () => jump(items.length - 1),
      '+': () => zoomAt(S.z * 1.5, W() / 2, H() / 2), '=': () => zoomAt(S.z * 1.5, W() / 2, H() / 2),
      '-': () => (S.z / 1.5 < 1.05 ? reset() : zoomAt(S.z / 1.5, W() / 2, H() / 2)), 0: reset,
    };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
  });
  // Le bouton « retour » du téléphone ferme la visionneuse
  addEventListener('popstate', () => { if (isOpen && hist) { hist = false; close(); } });
  addEventListener('resize', () => { if (isOpen) { stop(); S = { t: 0, x: 0, y: 0, z: 1, b: 1 }; place(); draw(); } });
  pointers();
  wheel();
}

// ---------- Images : la vignette d'abord, la grande la remplace une fois décodée, sans clignoter ----------
const load = (s: Slide, k: number) => {
  s.i = k;
  const p = items[k];
  s.el.style.visibility = p ? '' : 'hidden';
  if (!p) return;
  const f = fit(p.r);
  Object.assign(s.im.style, { width: f.w + 'px', height: f.h + 'px', transform: `translate(0,${f.cy}px)`, background: p.c });
  s.im.alt = p.alt;
  if (ready.has(p.l)) { s.im.src = p.l; return; }
  s.im.src = p.s;
  const big = new Image();
  big.src = p.l;
  big.decode().then(() => { ready.add(p.l); if (s.i === k) s.im.src = p.l; }, () => {});
};
const place = () => slides.forEach((s, k) => {
  s.el.style.transform = `translate3d(${(k - 1) * (W() + GAP)}px,0,0)`;
  const p = items[s.i];
  if (!p) return;
  const f = fit(p.r);
  s.im.style.width = f.w + 'px';
  s.im.style.height = f.h + 'px';
  if (k !== 1) s.im.style.transform = `translate(0,${f.cy}px)`;
});
const label = () => {
  $('.vn', D)!.textContent = title;
  $('.vc', D)!.textContent = `${i + 1} / ${items.length}`;
  $<HTMLButtonElement>('[data-a=prev]', D)!.disabled = i < 1;
  $<HTMLButtonElement>('[data-a=next]', D)!.disabled = i > items.length - 2;
  $$('.on', strip).forEach((x) => x.classList.remove('on'));
  const b = strip.children[i] as HTMLElement | undefined;
  if (!b) return;
  b.classList.add('on');
  strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: still ? 'auto' : 'smooth' });
};
const draw = () => {
  const f = fit(items[i].r);
  rail.style.transform = `translate3d(${S.t}px,0,0)`;
  slides[1].im.style.transform = `translate3d(${S.x}px,${S.y + f.cy}px,0) scale(${S.z})`;
  back.style.opacity = String(S.b);
  D.classList.toggle('zo', S.z > 1.01);
};

// ---------- Ressort amorti : part de l'état et de la vitesse du moment ----------
const stop = () => { cancelAnimationFrame(raf); raf = 0; };
const to = (goal: Partial<State>, speed: Partial<State> = {}, done?: () => void, w = 17) => {
  stop();
  if (still) { Object.assign(S, goal); draw(); done?.(); return; }
  const from = { ...S }, t0 = performance.now(), keys = Object.keys(goal) as (keyof State)[];
  const frame = (now: number) => {
    const t = Math.max(0, (now - t0) / 1000), e = Math.exp(-w * t);
    let moving = false;
    for (const k of keys) {
      const A = from[k] - goal[k]!, B = (speed[k] || 0) * 1000 + w * A, d = (A + B * t) * e;
      S[k] = goal[k]! + d;
      if (Math.abs(d) > (k === 'z' || k === 'b' ? 0.0008 : 0.25) || t < 0.05) moving = true;
    }
    if (moving) raf = requestAnimationFrame(frame);
    else { Object.assign(S, goal); raf = 0; }
    draw();
    if (!moving) done?.();
  };
  raf = requestAnimationFrame(frame);
};
const reset = () => to({ x: 0, y: 0, z: 1 });
/** Jusqu'où une photo zoomée peut se déplacer */
const limits = (z = S.z) => { const f = fit(items[i].r); return [Math.max(0, (f.w * z - W()) / 2), Math.max(0, (f.h * z - H()) / 2), f.cy]; };
const inside = (x: number, y: number, z: number) => { const [mx, my, cy] = limits(z); return [clamp(x, -mx, mx), my ? clamp(y + cy, -my, my) - cy : 0]; };
// Le point visé reste sous le doigt ou le curseur
const focal = (z: number, cx: number, cy: number) => {
  const k = z / S.z, f = fit(items[i].r), px = cx - W() / 2, py = cy - H() / 2 - f.cy;
  return [px - (px - S.x) * k, py - (py - S.y) * k];
};
const zoomAt = (z: number, cx: number, cy: number) => {
  z = clamp(z, 1, zoomMax());
  const [x, y] = focal(z, cx, cy), [a, b] = inside(x, y, z);
  to({ x: z === 1 ? 0 : a, y: z === 1 ? 0 : b, z, t: 0, b: 1 });
};

// ---------- Changer de photo : l'index change tout de suite, le ruban rattrape. Dix flèches d'affilée font dix photos ----------
const go = (d: number, v = 0) => {
  if (!isOpen || closing) return;
  if (!items[i + d]) { to({ t: 0, x: 0, y: 0, z: 1, b: 1 }, { t: -d * 1.6 }); return; }
  i += d;
  if (d > 0) { slides.push(slides.shift()!); load(slides[2], i + 1); }
  else { slides.unshift(slides.pop()!); load(slides[0], i - 1); }
  S.t += d * (W() + GAP); S.x = 0; S.y = 0; S.z = 1;
  place(); label(); draw();
  to({ t: 0, x: 0, y: 0, z: 1, b: 1 }, { t: v });
};
const fill = () => { stop(); S.t = 0; [i - 1, i, i + 1].forEach((k, n) => load(slides[n], k)); place(); };
const jump = (k: number) => {
  if (k === i) return;
  if (Math.abs(k - i) === 1) return go(k - i);
  const d = Math.sign(k - i);
  i = k - d;
  fill();
  go(d);
};

// ---------- Souris, doigt, stylet ----------
function pointers() {
  type Point = { x: number; y: number; t: number };
  type Gesture = { id: number; x: number; y: number; S: State; m: 'h' | 'v' | 'pan' | 'x' | null; h: Point[] };
  type Pinch = { d: number; mx: number; my: number; S: State; z?: number; fx: number; fy: number };
  const P = new Map<number, PointerEvent>();
  let g: Gesture | null = null, pz: Pinch | null = null, tap: Point | null = null, tapTimer: ReturnType<typeof setTimeout>;
  const speed = (h: Point[]) => {
    const b = h.at(-1)!, a = h.find((q) => b.t - q.t <= 90) || h[0], d = Math.max(1, b.t - a.t);
    return [(b.x - a.x) / d, (b.y - a.y) / d];
  };
  const start = (e: PointerEvent) => { g = { id: e.pointerId, x: e.clientX, y: e.clientY, S: { ...S }, m: null, h: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] }; };
  const edge = (t: number) => ((t > 0 && !items[i - 1]) || (t < 0 && !items[i + 1]) ? rubber(t, W()) : t);

  D.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button, .vf') || closing || (e.pointerType === 'mouse' && e.button)) return;
    stop();
    P.set(e.pointerId, e);
    try { D.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    if (P.size === 1) { start(e); if (Math.abs(S.t) > 2) g!.m = 'h'; }
    else if (P.size === 2) {
      const [a, b] = [...P.values()];
      S.t = 0;
      const mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
      pz = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), mx, my, fx: mx, fy: my, S: { ...S } };
      g = null;
      draw();
    }
  });

  D.addEventListener('pointermove', (e) => {
    if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse') wake(); return; }
    P.set(e.pointerId, e);
    if (pz && P.size === 2) {
      const [a, b] = [...P.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), M = zoomMax();
      const mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
      let z = (pz.S.z * d) / pz.d;
      if (z > M) z = M * (1 + rubber(z / M - 1, 1) * 0.5);
      if (z < 1) z = Math.max(0.35, z);
      const k = z / pz.S.z, f = fit(items[i].r), px = pz.mx - W() / 2, py = pz.my - H() / 2 - f.cy;
      S.z = z;
      S.x = px - (px - pz.S.x) * k + mx - pz.mx;
      S.y = py - (py - pz.S.y) * k + my - pz.my;
      S.b = z < 1 ? clamp((z - 0.3) / 0.7, 0, 1) : 1;
      pz.z = z; pz.fx = mx; pz.fy = my;
      D.classList.toggle('drag', z < 1);
      draw();
      return;
    }
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    g.h.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (g.h.length > 12) g.h.shift();
    if (!g.m) {
      if (Math.hypot(dx, dy) < 7) return;
      g.m = S.z > 1.01 ? 'pan' : Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
      g.x = e.clientX; g.y = e.clientY;
      D.classList.toggle('drag', g.m === 'v');
      D.classList.add('mv');
      return;
    }
    if (g.m === 'h') S.t = edge(g.S.t + dx);
    else if (g.m === 'v') {
      S.x = dx * 0.7; S.y = dy;
      S.z = 1 - Math.min(Math.abs(dy) / H(), 1) * 0.35;
      S.b = 1 - Math.min(Math.abs(dy) / (H() * 0.55), 1);
    } else if (g.m === 'pan') {
      const [mx, my, cy] = limits(), x = g.S.x + dx, y = g.S.y + dy + cy, ox = x - clamp(x, -mx, mx), oy = y - clamp(y, -my, my);
      S.x = clamp(x, -mx, mx); S.t = edge(ox); S.y = clamp(y, -my, my) + rubber(oy, H()) - cy;
    }
    draw();
  });

  const up = (e: PointerEvent) => {
    if (!P.delete(e.pointerId)) return;
    D.classList.remove('mv');
    const cancelled = e.type === 'pointercancel';
    if (pz) {
      if (P.size < 2) {
        const q = pz;
        pz = null;
        D.classList.remove('drag');
        if ((q.z ?? 1) < 0.72) { P.clear(); return shut(); }
        if (S.z <= 1.02) to({ x: 0, y: 0, z: 1, b: 1, t: 0 });
        else if (S.z > zoomMax()) zoomAt(zoomMax(), q.fx, q.fy);
        else { const [x, y] = inside(S.x, S.y, S.z); to({ x, y, b: 1, t: 0 }); }
        const rest = [...P.values()][0];
        if (rest) { start(rest); g!.m = S.z > 1.02 ? 'pan' : 'x'; }
      }
      return;
    }
    if (!g || g.id !== e.pointerId) return;
    const q = g, quiet = e.timeStamp - q.h.at(-1)!.t > 90, [vx, vy] = quiet ? [0, 0] : speed(q.h);
    g = null;
    D.classList.remove('drag');
    if (!q.m) {
      if (cancelled) return to({ t: 0 });
      const box = slides[1].im.getBoundingClientRect();
      const on = e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom;
      if (e.pointerType === 'mouse') { if (!on) return shut(); S.z > 1.01 ? reset() : zoomAt(zoomIn(), e.clientX, e.clientY); return; }
      if (tap && e.timeStamp - tap.t < 300 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 34) {
        clearTimeout(tapTimer);
        tap = null;
        S.z > 1.01 ? reset() : zoomAt(zoomIn(), e.clientX, e.clientY);
        return;
      }
      tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => D.classList.toggle('bare'), 290);
      if (S.t) to({ t: 0 });
      return;
    }
    if (q.m === 'h' || (q.m === 'pan' && Math.abs(S.t) > 1)) {
      const pan = q.m === 'pan', dx = e.clientX - q.x, way = pan ? S.t : dx, far = Math.abs(way) > W() * (pan ? 0.18 : 0.28);
      const fast = Math.abs(vx) > 0.25 && Math.sign(vx) === Math.sign(dx), d = fast ? -Math.sign(vx) : way < 0 ? 1 : -1;
      if (!cancelled && (fast || (far && Math.sign(vx || -d) === -d)) && items[i + d]) go(d, vx);
      else to({ t: 0 }, { t: vx });
      return;
    }
    if (q.m === 'v') {
      if (!cancelled && (Math.abs(S.y) > H() * 0.18 || Math.abs(vy) > 0.55) && Math.sign(vy || S.y) === Math.sign(S.y)) shut({ x: vx, y: vy });
      else to({ x: 0, y: 0, z: 1, b: 1 }, { x: vx, y: vy });
      return;
    }
    if (q.m === 'pan') { const [x, y] = inside(S.x + vx * 190, S.y + vy * 190, S.z); to({ x, y, t: 0 }, { x: vx, y: vy }, undefined, 11); }
    else to({ x: 0, y: 0, z: 1, b: 1, t: 0 });
  };
  D.addEventListener('pointerup', up);
  D.addEventListener('pointercancel', up);
}

// ---------- Molette et pavé tactile : défiler = photo suivante, pincer = zoomer, défiler une fois zoomé = se déplacer ----------
function wheel() {
  let sum = 0, last = 0, size = 0, locked = false, settle: ReturnType<typeof setTimeout>;
  D.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (closing || (e.target as Element).closest('.vf')) return;
    const unit = e.deltaMode === 1 ? 33 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey) {
      stop();
      const z = clamp(S.z * Math.exp(-clamp(dy, -60, 60) * 0.011), 0.8, zoomMax()), [x, y] = focal(z, e.clientX, e.clientY), [a, b] = z > 1 ? inside(x, y, z) : [0, 0];
      Object.assign(S, { x: a, y: b, z, t: 0 });
      draw();
      clearTimeout(settle);
      settle = setTimeout(() => { if (S.z < 1.04) reset(); }, 130);
      return;
    }
    if (S.z > 1.01) { stop(); [S.x, S.y] = inside(S.x - dx, S.y - dy, S.z); draw(); return; }
    // un geste = une photo : l'élan du pavé tactile est ignoré, sauf si on relance franchement
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy, now = e.timeStamp;
    if (now - last > 110) { locked = false; sum = 0; }
    else if (locked && Math.abs(d) > size * 1.8 && Math.abs(d) > 30) locked = false;
    last = now; size = Math.abs(d);
    if (locked) return;
    sum += d;
    if (Math.abs(sum) > 38) { go(Math.sign(sum)); sum = 0; locked = true; }
  }, { passive: false });

  // Safari sur Mac envoie ses propres événements de pincement
  let z0 = 1;
  const safari = (name: string, fn: (e: MouseEvent & { scale: number }) => void) => D.addEventListener(name, (e) => { e.preventDefault(); fn(e as MouseEvent & { scale: number }); });
  safari('gesturestart', () => { z0 = S.z; });
  safari('gesturechange', (e) => {
    if (W() < 760) return;
    stop();
    const z = clamp(z0 * e.scale, 0.8, zoomMax()), [x, y] = focal(z, e.clientX, e.clientY), [a, b] = inside(x, y, z);
    Object.assign(S, { x: a, y: b, z });
    draw();
  });
  safari('gestureend', () => { if (S.z < 1.04) reset(); });
}

const wake = () => {
  D.classList.remove('idle');
  clearTimeout(idle);
  if (matchMedia('(hover: hover)').matches) idle = setTimeout(() => D.classList.add('idle'), 2400);
};

// ---------- Ouverture et fermeture : la photo part de sa vignette et y retourne ----------
const boxOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect(), f = fit(items[i].r);
  return { x: r.left + r.width / 2 - W() / 2, y: r.top + r.height / 2 - H() / 2 - f.cy, z: r.width / f.w, ok: r.width > 0 && r.bottom > 0 && r.top < H() && r.right > 0 && r.left < W() };
};

export function show(list: Item[], n: number, name = '') {
  if (isOpen) return;
  if (!D) build();
  items = list; i = n; title = name; isOpen = true; closing = false;
  D.classList.remove('bare', 'drag', 'out');
  strip.replaceChildren(...items.map((p, k) => {
    const b = document.createElement('button'), im = document.createElement('img');
    b.dataset.i = String(k); b.tabIndex = -1;
    b.setAttribute('aria-label', `Photo ${k + 1}`);
    b.style.cssText = `aspect-ratio:${clamp(p.r, 0.66, 1.5)};background:${p.c}`;
    im.loading = 'lazy'; im.alt = ''; im.src = p.s;
    b.append(im);
    return b;
  }));
  fill();
  D.showModal();
  D.focus({ preventScroll: true });
  document.documentElement.style.overflow = 'hidden';
  label();
  try { history.scrollRestoration = 'manual'; history.pushState({ viewer: 1 }, ''); hist = true; } catch { /* page ouverte hors du site */ }
  const el = items[i].el, o = el && boxOf(el);
  if (el && o?.ok && !still) {
    Object.assign(S, { t: 0, x: o.x, y: o.y, z: o.z, b: 0 });
    draw();
    el.style.visibility = 'hidden';
    to({ x: 0, y: 0, z: 1, b: 1 }, {}, undefined, 15);
    setTimeout(() => { el.style.visibility = ''; }, 380);
  } else { Object.assign(S, { t: 0, x: 0, y: 0, z: 1, b: 1 }); draw(); }
  wake();
}

const shut = (v?: Partial<State>) => {
  if (!isOpen || closing) return;
  if (hist && history.state?.viewer) { hist = false; try { history.back(); } catch { /* sans historique */ } }
  close(v);
};
const close = (v: Partial<State> = {}) => {
  if (closing) return;
  closing = true;
  D.classList.add('out');
  const el = items[i].el;
  let o = el && el.offsetWidth ? boxOf(el) : null;
  if (el && o && !o.ok) {
    // la photo regardée n'est plus à l'écran : la page y va avant de la reposer
    nav.hush = performance.now() + 400;
    const r = el.getBoundingClientRect(), row = el.closest<HTMLElement>('.row');
    scrollTo({ top: scrollY + r.top - H() / 2 + r.height / 2, behavior: 'instant' });
    if (row && row.scrollWidth > row.clientWidth) row.scrollLeft += r.left - (W() - r.width) / 2;
    o = boxOf(el);
  }
  const end = () => {
    if (el) el.style.visibility = '';
    D.close();
    isOpen = closing = false;
    setTimeout(() => { try { history.scrollRestoration = 'auto'; } catch { /* rien */ } }, 300);
    document.documentElement.style.overflow = '';
    el?.focus?.({ preventScroll: true });
  };
  if (!el || !o || still) return end();
  el.style.visibility = 'hidden';
  to({ t: 0, x: o.x, y: o.y, z: o.z, b: 0 }, v, end, 19);
};

export const state = () => ({ ...S, i, open: isOpen, closing });

/** Les photos d'un bloc, dans l'ordre, prêtes pour la visionneuse. */
export const itemsOf = (root: HTMLElement): Item[] => $$('.ph[data-l]', root).map((el) => {
  const im = $<HTMLImageElement>('img', el)!;
  return { s: im.getAttribute('src')!, l: el.dataset.l!, r: +el.style.getPropertyValue('--r'), c: el.style.getPropertyValue('--p'), w: +im.getAttribute('width')!, alt: im.alt, el };
});

/** Un clic sur une photo d'un bloc [data-vw="nom"] l'ouvre en grand. Ctrl/molette : ouverture normale dans un onglet. */
export function initViewer() {
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('.ph[data-l]'), root = el?.closest<HTMLElement>('[data-vw]');
    if (!el || !root || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (performance.now() < +(root.dataset.hush ?? 0)) return;
    const list = itemsOf(root);
    show(list, list.findIndex((p) => p.el === el), root.dataset.vw);
  });
}
