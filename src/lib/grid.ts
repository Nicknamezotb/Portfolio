// Zoom des galeries, repris d'IsepLife (façon Google Photos). Aucun bouton : on pince, au doigt ou au pavé tactile, ou Ctrl + molette.
// Chaque case va de sa place à la même place dans la taille voisine en suivant les doigts (grid-morph.ts), et la rangée en haut
// de l'écran y reste. Pendant le geste, la vraie galerie est cachée et un seul canvas dessine l'écran ; elle n'est rangée de
// nouveau qu'une fois, au lâcher, sous le dernier dessin : rien ne clignote. Le titre et le menu ne sont jamais touchés.
import { $, $$, still, clamp, nav } from './dom';
import { gallery, type Root } from './grid-layout';
import { passage, place, type Level, type Slot } from './grid-morph';
import { bitmap, hold, onBitmap, want } from './grid-bitmaps';

const DEAD = 0.015;       // écart des doigts en deçà duquel le geste n'a pas encore de sens
const FADE = 0.7;         // le fondu des photos est fini à 70 % du passage ; la fin ne fait que donner aux cases leur taille
const COVER = 1200;       // au plus, attente des photos de l'écran sous le dernier dessin
const easeOut = (x: number) => 1 - (1 - x) ** 3;
/** Quand le navigateur n'a rien d'autre à faire (Safari ne sait pas le dire) */
const idle: (fn: () => void, o?: { timeout: number }) => void = window.requestIdleCallback?.bind(window) ?? ((fn) => setTimeout(fn, 60));
/** Pas de zoom (en logarithme) fait en « ms » : un geste très vif ne traverse pas toutes les tailles d'un coup */
const damp = (step: number, ms: number) => {
  const max = 0.004 * Math.max(ms, 8), size = Math.abs(step);
  return size <= max ? step : Math.sign(step) * (max + (size - max) * 0.25);
};

/** Repères pris au début d'un geste. Les positions verticales se comptent depuis le haut de la galerie. */
type Gesture = {
  levels: Level[]; slots: Map<number, Slot[]>;
  /** point fixe : photo repère, part de sa rangée au-dessus de lui, position */ photo: number; part: number; at: number;
  /** galerie : gauche à l'écran, largeur, marge à droite */ left: number; width: number; edge: number;
  /** page au départ : haut de la galerie à l'écran, sa hauteur, défilement, hauteur de la page */ y: number; h: number; scroll: number; page: number;
  /** bande dessinée */ from: number; to: number;
  /** hauteur donnée à la galerie pendant le geste */ tall: number | null;
  /** décalage du dessin quand le titre est à l'écran */ off: number;
  /** photos à l'écran, déjà décodées par la page */ seen: Set<number>;
};

let zoomed = false; // le visiteur s'est déjà servi du zoom : on peut préparer plus de photos

function attach(root: Root) {
  const G = gallery(root), { cells, ratios } = G;
  const imgs = cells.map((c) => $<HTMLImageElement>('img', c)!), urls = imgs.map((im) => im.getAttribute('src')!);
  const tones = cells.map((c) => c.style.getPropertyValue('--p') || '#8883');
  const box = root.firstElementChild as HTMLElement, html = document.documentElement;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);

  let level = +root.dataset.lv!;      // taille de la vraie galerie
  let visual = level;                 // taille montrée pendant le geste
  let dir: 0 | 1 | -1 = 0;            // 1 : vers plus grand, -1 : vers plus petit
  let progress = 0;                   // de 0 (taille montrée) à 1 (taille visée)
  let g: Gesture | null = null;
  let shot: { slots: Slot[]; t: number; fade: number } | null = null; // dernier dessin
  let paintRaf = 0, settleRaf = 0, finish: (() => void) | null = null, uncover: (() => void) | null = null;
  // Repère du dernier zoom : repris si la page n'a pas défilé depuis, pour qu'un aller-retour revienne exactement au départ
  let last: { scroll: number; level: number; photo: number; part: number; y: number } | null = null;
  const dpr = () => Math.min(devicePixelRatio || 1, 3);

  // ---------- Dessin ----------
  /** Photo entière à la hauteur de la case, centrée, rognée à la source si elle dépasse. Jamais étirée. */
  const photo = (i: number, x: number, y: number, w: number, h: number, alpha: number) => {
    const pw = h * ratios[i], px = x + (w - pw) / 2, x0 = Math.max(px, x), x1 = Math.min(px + pw, x + w);
    if (x1 <= x0 || h <= 0) return;
    ctx.globalAlpha = alpha;
    const im = bitmap(urls[i]), el = imgs[i];
    const [src, sw, sh] = im ? [im, im.width, im.height] : g?.seen.has(i) ? [el, el.naturalWidth, el.naturalHeight] : [null, 0, 0];
    if (src) ctx.drawImage(src, ((x0 - px) / pw) * sw, 0, ((x1 - x0) / pw) * sw, sh, x0, y, x1 - x0, h);
    else { ctx.fillStyle = tones[i]; ctx.fillRect(x0, y, x1 - x0, h); }
  };
  const draw = (slots: Slot[], t: number, fade: number, shift = 0) => {
    if (!g) return;
    const d = dpr(), { from, to, left } = g, right = canvas.width / d, rest = t === 0 || t === 1;
    // au repos, cases posées sur les pixels de l'écran, comme le fait le navigateur pour la vraie galerie
    const snap = (v: number) => (rest ? Math.round(v * d) / d : v);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, right, canvas.height / d);
    for (const { a, b, pa, pb, slides } of slots) {
      const x = snap(left + a.x + (b.x - a.x) * t), w = snap(left + a.x + a.w + (b.x + b.w - a.x - a.w) * t) - x;
      const y = a.y + (b.y - a.y) * t + shift, h = a.h + (b.h - a.h) * t;
      if (x >= right || y >= to || y + h <= from) continue;
      const y0 = snap(y - from), h0 = snap(y - from + h) - y0;
      if (pa === pb) { photo(pa, x, y0, w, h0, 1); continue; }
      if (pa < 0) { photo(pb, x, y0, w, h0, slides ? 1 : fade); continue; }
      if (pb < 0) { photo(pa, x, y0, w, h0, slides ? 1 : 1 - fade); continue; }
      // Deux photos dans la case : la plus large dessous, opaque ; la plus étroite par-dessus, en fondu
      const wideB = ratios[pb] > ratios[pa];
      photo(wideB ? pb : pa, x, y0, w, h0, 1);
      const alpha = wideB ? 1 - fade : fade;
      if (alpha > 0) photo(wideB ? pa : pb, x, y0, w, h0, alpha);
    }
    ctx.globalAlpha = 1;
  };

  /** Les cases entre la taille « k » et la suivante, et leurs photos demandées à la bonne taille. */
  const slotsOf = (k: number) => {
    const s = g!, known = s.slots.get(k);
    if (known) return known;
    const slots = passage(s.levels[k], s.levels[k + 1], ratios, s.width, s.edge, s.from, s.to), tall = new Map<number, number>();
    for (const { a, b, pa, pb } of slots) {
      if (pa >= 0) tall.set(pa, Math.max(tall.get(pa) ?? 0, a.h));
      if (pb >= 0) tall.set(pb, Math.max(tall.get(pb) ?? 0, b.h));
    }
    s.slots.set(k, slots);
    hold([...s.slots.values()].flat().flatMap(({ pa, pb }) => [pa, pb]).filter((i) => i >= 0).map((i) => urls[i]));
    want([...tall].map(([i, h]) => ({ url: urls[i], r: ratios[i], h: h * dpr() })), true);
    return slots;
  };
  const around = () => { for (const k of [visual - 1, visual]) if (k >= 0 && k + 1 < g!.levels.length) slotsOf(k); };

  // ---------- Début du geste ----------
  const begin = () => {
    cancelAnimationFrame(settleRaf); settleRaf = 0; finish = null;
    uncover?.();
    g = null; visual = level; dir = 0; progress = 0;
    html.style.overflowAnchor = 'none';
    scrollTo({ top: scrollY, behavior: 'instant' }); // un défilement encore lancé s'arrête net
    const R = root.getBoundingClientRect(), lines = [...box.children].map((l) => l.getBoundingClientRect());
    const top = $('#top')!, roof = top.classList.contains('off') ? 0 : top.offsetHeight, floor = innerHeight;
    const n = lines.findIndex((l) => l.bottom > roof);
    if (n < 0) return;
    const first = lines[n], end = lines[lines.length - 1], { list } = G.sizes(), rows = list.map((s) => G.rows(s.w));
    let start = 0; // première photo de la rangée du haut
    for (let k = 0; k < n; k++) start += rows[level][k].list.length;
    // Point fixe : le haut de la galerie s'il est à l'écran, son bas s'il y est, sinon le haut de l'écran
    let mark = { photo: 0, part: 0, y: first.top };
    if (n > 0) {
      const kept = last && last.level === level && Math.abs(scrollY - last.scroll) < 2 ? last : null, r = kept && rowOf(kept.photo);
      if (kept && r && Math.abs(r.top + r.height * kept.part - kept.y) < 2) mark = kept;
      else if (end.bottom <= floor) mark = { photo: cells.length - 1, part: 1, y: end.bottom };
      else mark = { photo: start, part: clamp((roof - first.top) / first.height, 0, 1), y: Math.max(roof, first.top) };
    }
    const gap = parseFloat(getComputedStyle(box).rowGap) / list[level].gk, at = mark.y - R.top;
    const levels = rows.map((r, k) => place(r, list[k].w, gap * list[k].gk, ratios, first.width, mark.photo, mark.part, at));
    const page = html.scrollHeight, phone = innerWidth < 760;
    // Ce que la page peut redescendre si la galerie rétrécit alors qu'on est tout en bas
    const slack = Math.max(0, ...levels.map((l) => Math.min(scrollY, scrollY - (page - R.height + l.bottom - floor))));
    g = {
      levels, slots: new Map(), photo: mark.photo, part: mark.part, at,
      left: first.left, width: first.width, edge: html.clientWidth - first.right,
      y: R.top, h: R.height, scroll: scrollY, page,
      // sur téléphone, la page se voit aussi sous les barres du navigateur
      from: -R.top - slack - (phone ? 60 : 0), to: -R.top + (phone ? Math.max(floor, screen.height) : floor),
      tall: null, off: 0,
      seen: new Set(onScreen().filter((i) => imgs[i].complete && imgs[i].naturalWidth)),
    };
    const d = dpr();
    canvas.width = Math.round(html.clientWidth * d);
    canvas.height = Math.round((g.to - g.from) * d);
    Object.assign(canvas.style, { left: `${-R.left}px`, top: `${g.from}px`, width: `${html.clientWidth}px`, height: `${g.to - g.from}px`, transform: '', opacity: '0' });
    around();
  };
  const rowOf = (i: number) => cells[i].parentElement!.getBoundingClientRect();
  /** Numéros des photos à l'écran, trouvées par rangée */
  const onScreen = () => {
    const seen = new Set<Element>();
    for (const line of box.children) { const r = line.getBoundingClientRect(); if (r.top > innerHeight) break; if (r.bottom > 0) for (const c of line.children) seen.add(c); }
    return cells.flatMap((c, i) => (seen.has(c) ? [i] : []));
  };
  // Juste après un zoom, les rangées loin de l'écran gardent leur hauteur mais leurs photos ne sont remises en page qu'ensuite,
  // par petits lots : le lâcher ne fige pas l'écran.
  let asleep: HTMLElement[] = [];
  const wake = () => {
    for (const line of asleep.splice(0, 5)) line.style.contentVisibility = '';
    if (asleep.length) idle(wake, { timeout: 200 });
  };
  const doze = (l: Level) => {
    const lines = [...box.children] as HTMLElement[], far = innerHeight * 1.2;
    let above = 0, below = 0, k = l.anchor;
    while (k > 0 && above < far) above += l.heights[--k] + l.gap;
    const first = k;
    for (k = l.anchor; k < lines.length && below < far; k++) below += l.heights[k] + l.gap;
    // les plus proches de l'écran se réveillent d'abord
    const order = lines.map((line, i) => ({ line, h: l.heights[i], d: i < first ? first - i : i >= k ? i - k + 1 : 0 })).filter((x) => x.d).sort((a, b) => a.d - b.d);
    // hauteur gardée après le réveil : rien ne bouge, même d'un pixel (les rangées sont refaites au zoom suivant ou si la fenêtre change)
    for (const { line, h } of order) { line.style.contentVisibility = 'hidden'; line.style.height = `${h}px`; }
    asleep = order.map((x) => x.line);
  };

  // ---------- Une image du geste ----------
  const paint = () => {
    if (!g) return;
    let t = 0, fade = 0, slots: Slot[] | null = null, A = g.levels[visual], B = A;
    if (dir) {
      const goal = visual - dir, out = goal > visual, seen = Math.min(progress / FADE, 1);
      slots = slotsOf(Math.min(visual, goal));
      t = out ? progress : 1 - progress;
      fade = out ? seen : 1 - seen;
      [A, B] = out ? [A, g.levels[goal]] : [g.levels[goal], A];
    } else if (visual !== level) {
      // taille franchie, doigts toujours posés : on s'arrête dessus
      const up = visual + 1 < g.levels.length;
      slots = slotsOf(up ? visual : visual - 1);
      t = fade = up ? 0 : 1;
      [A, B] = up ? [A, g.levels[visual + 1]] : [g.levels[visual - 1], A];
    }
    const top = A.top + (B.top - A.top) * t, bottom = A.bottom + (B.bottom - A.bottom) * t;
    // La suite de la page accompagne la galerie. En bas de page, elle redescend au lieu de laisser un vide ; si le titre
    // revient à l'écran, il reste collé au haut de la galerie (off).
    const down = clamp(g.scroll - (g.page - g.h + bottom - innerHeight), 0, g.scroll), y = g.y + down;
    const off = Math.max(y, y + top) > 0 ? top : 0;
    if (off || g.off || down || g.tall !== null || y + Math.min(bottom, g.h) < innerHeight + 1) {
      root.style.height = `${bottom - off}px`;
      g.tall = bottom - off;
      const goal = Math.max(0, g.scroll - off - down);
      if (Math.abs(scrollY - goal) > 0.5) { nav.hush = performance.now() + 400; scrollTo({ top: goal, behavior: 'instant' }); }
    }
    g.off = off;
    box.style.opacity = slots ? '0' : '';
    canvas.style.opacity = slots ? '1' : '0';
    canvas.style.transform = off ? `translateY(${-off}px)` : '';
    shot = slots && { slots, t, fade };
    if (shot) draw(shot.slots, t, fade);
  };
  const ask = () => { paintRaf ||= requestAnimationFrame(() => { paintRaf = 0; paint(); }); };

  // ---------- Suivre les doigts ----------
  const can = (way: 1 | -1) => !!g && visual - way >= 0 && visual - way < g.levels.length;
  /** Taille visée atteinte : elle devient la taille montrée, le geste peut continuer vers la suivante. */
  const reach = () => { visual -= dir; dir = 0; progress = 0; around(); paint(); };
  /** « log » : zoom voulu depuis la taille montrée. Renvoie vrai quand une taille vient d'être franchie. */
  const follow = (log: number) => {
    if (!g || (Math.abs(log) < DEAD && !dir)) return false;
    const way = log >= 0 ? 1 : -1;
    if (!can(way)) { if (dir) { dir = 0; progress = 0; ask(); } return false; } // bout de l'échelle : rien ne bouge
    dir = way;
    progress = clamp(Math.abs(log / Math.log(g.levels[visual].w / g.levels[visual - way].w)), 0, 1);
    if (progress < 1) { ask(); return false; }
    reach();
    return true;
  };

  // ---------- Lâcher ----------
  /** Glisse jusqu'à la taille visée (1) ou revient (0). */
  const settle = (to: 0 | 1, ms: number) => {
    const from = progress, t0 = performance.now();
    finish = () => { cancelAnimationFrame(settleRaf); settleRaf = 0; finish = null; progress = to; if (to && dir) reach(); end(); };
    if (still) return finish();
    const step = (now: number) => {
      const k = clamp((now - t0) / ms, 0, 1);
      progress = from + (to - from) * easeOut(k);
      paint();
      // la galerie se range à l'image d'après : la fin du mouvement ne marque pas d'arrêt
      settleRaf = requestAnimationFrame(k < 1 ? step : () => finish?.());
    };
    settleRaf = requestAnimationFrame(step);
  };
  const release = () => {
    if (settleRaf) return;
    if (!g || !dir || !progress) return end();
    const to = progress >= 0.5 ? 1 : 0;
    settle(to, Math.max(90, 300 * Math.sqrt(2 * Math.abs(to - progress))));
  };

  const end = () => {
    cancelAnimationFrame(paintRaf); paintRaf = 0;
    dir = 0; progress = 0;
    if (!g) return;
    if (visual === level) { paint(); root.style.height = ''; close(); return; }
    // La vraie galerie passe à la nouvelle taille, calée au même endroit, sous le dernier dessin
    paint();
    const s = g, R = root.getBoundingClientRect(), y = R.top + s.at - s.off, roof = R.top + s.from - s.off;
    root.style.height = '';
    level = G.lay(visual);
    doze(s.levels[level]);
    zoomed = true;
    nav.hush = performance.now() + 400;
    const spot = () => { const r = rowOf(s.photo); return r.top + r.height * s.part; };
    scrollBy({ top: spot() - y, behavior: 'instant' });
    canvas.style.transform = `translateY(${roof - s.from - root.getBoundingClientRect().top}px)`;
    if (shot) draw(shot.slots, shot.t, shot.fade, spot() - y);
    box.style.opacity = '';
    last = { scroll: scrollY, level, photo: s.photo, part: s.part, y: spot() };
    // Le dessin reste par-dessus jusqu'à ce que les photos de l'écran soient prêtes dessous
    const shown = onScreen().map((i) => imgs[i]);
    let done = false;
    const off = () => { if (done) return; done = true; clearTimeout(timer); uncover = null; close(); };
    const timer = setTimeout(off, COVER);
    uncover = off;
    Promise.all(shown.map((im) => {
      im.loading = 'eager';
      if (!im.matches('.in, .now')) { im.style.transition = 'none'; im.classList.add('in'); }
      return im.decode().catch(() => {});
    })).then(() => requestAnimationFrame(() => requestAnimationFrame(off)));
  };
  /** Plus rien du geste à l'écran. */
  const close = () => {
    canvas.style.opacity = '0';
    canvas.style.transform = '';
    canvas.width = canvas.height = 0;
    html.style.overflowAnchor = '';
    g = null; shot = null;
    hold([]);
    if (asleep.length) idle(wake, { timeout: 200 });
    prepare();
  };
  onBitmap(() => { if (shot && canvas.style.opacity === '1' && !uncover) ask(); });

  // ---------- Doigts ----------
  let ids: [number, number] | null = null, wide = 1, when = 0, log = 0;
  const pair = (e: TouchEvent) => { const l = [...e.touches], a = l.find((t) => t.identifier === ids?.[0]), b = l.find((t) => t.identifier === ids?.[1]); return a && b ? ([a, b] as const) : null; };
  const gapOf = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
  const lift = () => {
    if (!ids) return;
    ids = null;
    root.dataset.hush = String(performance.now() + 400); // le doigt qui se lève n'ouvre pas de photo
    release();
  };
  root.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) { lift(); root.dataset.hush = '0'; } // un nouveau doigt seul : un vrai toucher
    if (e.touches.length !== 2 || ids) return;
    finish?.();
    const [a, b] = e.touches;
    ids = [a.identifier, b.identifier]; wide = gapOf(a, b); when = e.timeStamp; log = 0;
    begin(); // tout est prêt avant que les doigts bougent
  }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (!ids) return;
    const p = e.touches.length === 2 && pair(e);
    if (!p) return lift();
    if (e.cancelable) e.preventDefault();
    const d = gapOf(...p);
    log += damp(Math.log(d / wide), e.timeStamp - when);
    wide = d; when = e.timeStamp;
    if (follow(log)) log = 0;
  }, { passive: false });
  // Un doigt levé n'importe où termine le geste
  for (const name of ['touchend', 'touchcancel'] as const) addEventListener(name, (e) => { if (ids && !pair(e)) lift(); }, { capture: true, passive: true });

  // ---------- Pavé tactile et Ctrl + molette ----------
  let wLog = 0, wWhen = 0, wTimer: ReturnType<typeof setTimeout> | undefined, peak = 0, size = 0, falling = 0, stopped = false;
  root.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); // sinon le navigateur zoome toute la page
    const lines = e.deltaMode === 1, px = e.deltaY * (lines ? 40 : e.deltaMode === 2 ? 800 : 1), old = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
    if (ids) return;
    if (lines || (old && old % 120 === 0)) {
      // Cran de souris : une taille entière. Ceux qui arrivent pendant le mouvement sont ignorés
      if (settleRaf || wTimer !== undefined || !px) return;
      begin();
      const way = px < 0 ? 1 : -1;
      if (!can(way)) return end();
      dir = way;
      return settle(1, 220);
    }
    if (wTimer === undefined) { wLog = 0; wWhen = e.timeStamp - 16; peak = size = falling = 0; stopped = !!settleRaf; if (!stopped) begin(); }
    clearTimeout(wTimer);
    wTimer = setTimeout(() => { wTimer = undefined; if (!stopped) release(); }, 150);
    if (stopped) return;
    // Doigts levés, le pavé envoie encore des pas de plus en plus petits : on s'arrête tout de suite au lieu de filer
    const s = Math.abs(px);
    peak = Math.max(peak, s);
    falling = s < size ? falling + 1 : 0;
    size = s;
    if (falling >= 3 && s < peak * 0.35) { stopped = true; return release(); }
    wLog += damp(-px / 100, e.timeStamp - wWhen);
    wWhen = e.timeStamp;
    if (follow(wLog)) wLog = 0;
  }, { passive: false });

  // Safari sur Mac envoie ses propres événements de pincement ; sur iPhone, les doigts suffisent
  type Pinch = Event & { scale: number };
  let sLast = 1, sLog = 0, sWhen = 0;
  const mac = !navigator.maxTouchPoints;
  root.addEventListener('gesturestart', (e) => { e.preventDefault(); if (!mac) return; finish?.(); sLast = 1; sLog = 0; sWhen = e.timeStamp; begin(); });
  root.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (!mac) return;
    const { scale } = e as Pinch;
    sLog += damp(Math.log(scale / sLast), e.timeStamp - sWhen);
    sLast = scale; sWhen = e.timeStamp;
    if (follow(sLog)) sLog = 0;
  });
  root.addEventListener('gestureend', (e) => { e.preventDefault(); if (mac) release(); });

  // ---------- Au repos : décoder d'avance les photos de l'écran et celles que ferait entrer la taille du dessous ----------
  let rest: ReturnType<typeof setTimeout>;
  let home: { photo: number; part: number } | null = null; // photo en haut de l'écran, à garder si le téléphone est tourné
  const prepare = () => {
    clearTimeout(rest);
    rest = setTimeout(() => idle(() => {
      if (g || document.hidden) return;
      home = null;
      const R = root.getBoundingClientRect();
      if (R.bottom < 0 || R.top > innerHeight) return;
      const { list } = G.sizes(), h = (k: number) => (R.width / list[clamp(k, 0, list.length - 1)].w) * dpr();
      const on = onScreen();
      if (!on.length) return;
      if (R.top < 0) { const r = rowOf(on[0]); home = { photo: on[0], part: r.top / r.height }; }
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
      const down = list[level + 1], more = down ? Math.min(140, Math.ceil(on.length * ((down.w / list[level].w) ** 2 - 1) * 1.3) + 4) : 0;
      const a = on[0], b = on[on.length - 1], near: number[] = [];
      for (let k = 1; k <= more; k++) { if (b + k < cells.length) near.push(b + k); if ((k <= more * 0.3 || b === cells.length - 1) && a - k >= 0) near.push(a - k); }
      // tant que le visiteur n'a pas zoomé, seulement des photos déjà téléchargées : rien de plus à charger
      const ok = (i: number) => zoomed || (imgs[i].complete && imgs[i].naturalWidth > 0);
      want([...on.map((i) => ({ i, h: h(level - 1) })), ...near.map((i) => ({ i, h: h(level + 1) }))].filter((x) => ok(x.i)).map(({ i, h }) => ({ url: urls[i], r: ratios[i], h })));
    }), 400);
  };
  addEventListener('scroll', prepare, { passive: true });
  prepare();

  let w = innerWidth, h = innerHeight, { base } = G.sizes();
  addEventListener('resize', () => {
    // sur téléphone, la barre d'adresse qui se replie change la hauteur : on n'y touche pas
    if (Math.abs(innerWidth - w) <= 1 && (w < 760 || Math.abs(innerHeight - h) <= 1)) return;
    const flip = (innerWidth < 760) !== (w < 760);
    w = innerWidth; h = innerHeight;
    cancelAnimationFrame(settleRaf); cancelAnimationFrame(paintRaf); settleRaf = paintRaf = 0;
    finish = null; last = null; ids = null; dir = 0;
    if (uncover) uncover(); else if (g) { box.style.opacity = ''; close(); }
    root.style.height = '';
    // autant de crans au-dessus ou au-dessous de la taille d'arrivée ; téléphone tourné : retour à celle-ci
    const now = G.sizes().base;
    level = visual = G.lay(flip ? undefined : Math.max(0, now + level - base));
    base = now;
    if (home) { const r = rowOf(home.photo); nav.hush = performance.now() + 400; scrollBy({ top: r.top - r.height * home.part, behavior: 'instant' }); }
  });
}

export const initGrids = () => $$('.gal').forEach(attach);
