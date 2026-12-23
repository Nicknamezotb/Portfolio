// Galerie en rangées, chaque photo dans son format. Aucun bouton : pincer change la hauteur des rangées, en un seul mouvement,
// centré sur la photo que l'on vise ; elle reste sous les doigts, sous le curseur ou au milieu de l'écran.
import { $$, still, clamp, nav } from './dom';
import { layGallery, type Root } from './grid-layout';

function attach(root: Root) {
  let level = +(root.dataset.lv ?? 1);
  const cells = root.cells ?? $$('.gf', root);
  const near = (x: number, y: number) => {
    let best = cells[0], d0 = Infinity;
    for (const c of cells) {
      const r = c.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) continue;
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < d0) { d0 = d; best = c; }
    }
    return best;
  };

  let busy: ViewTransition | null = null;
  /** Passage d'une taille à l'autre : l'ancienne et la nouvelle vue grandissent ensemble autour du même point. */
  const resize = (n: number, x: number, y: number) => {
    n = clamp(n, 0, 2);
    if (n === level && !root.style.transform) return;
    busy?.skipTransition?.();
    const f = near(x, y), A = f.getBoundingClientRect();
    const swap = () => {
      root.style.transform = root.style.transition = '';
      level = n;
      layGallery(root, level);
      const r = f.getBoundingClientRect();
      nav.hush = performance.now() + 400;
      scrollBy({ top: r.top + r.height / 2 - (A.top + A.height / 2), behavior: 'instant' });
    };
    if (still || !document.startViewTransition) { swap(); return; }
    const t = (busy = document.startViewTransition(swap));
    t.ready.then(() => {
      const B = f.getBoundingClientRect(), k = B.width / A.width, html = document.documentElement;
      const ax = A.left + A.width / 2, ay = A.top + A.height / 2, bx = B.left + B.width / 2, by = B.top + B.height / 2;
      const e = { duration: 480, easing: 'cubic-bezier(.3,.7,.1,1)', fill: 'both' as const };
      html.animate({ transform: ['none', `translate(${bx - ax}px,${by - ay}px) scale(${k})`], transformOrigin: [`${ax}px ${ay}px`, `${ax}px ${ay}px`] }, { ...e, pseudoElement: '::view-transition-old(root)' });
      html.animate({ transform: [`translate(${ax - bx}px,${ay - by}px) scale(${1 / k})`, 'none'], transformOrigin: [`${bx}px ${by}px`, `${bx}px ${by}px`] }, { ...e, pseudoElement: '::view-transition-new(root)' });
      html.animate({ opacity: [0, 1] }, { duration: 300, delay: 40, easing: 'linear', fill: 'both', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    t.finished.finally(() => { if (busy === t) busy = null; });
  };

  // Pendant le pincement, toute la grille suit les doigts, sans rien réorganiser
  let g: { x: number; y: number; s: number; mx: number; my: number } | null = null;
  const live = (s: number, x: number, y: number, mx = x, my = y) => {
    if (!g) {
      const r = root.getBoundingClientRect();
      g = { x, y, s: 1, mx, my };
      root.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
      root.style.transition = 'none';
    }
    if (s > 1 && level === 0) s = 1 + (s - 1) * 0.25;
    if (s < 1 && level === 2) s = 1 - (1 - s) * 0.25;
    Object.assign(g, { s, mx, my });
    root.style.transform = `translate(${mx - g.x}px,${my - g.y}px) scale(${s})`;
  };
  const drop = () => {
    if (!g) return;
    const { s, mx, my } = g;
    g = null;
    const n = s > 1.18 ? level - 1 : s < 0.42 ? level + 2 : s < 0.84 ? level + 1 : level;
    if (clamp(n, 0, 2) !== level) return resize(n, mx, my);
    root.style.transition = 'transform .32s var(--ease)';
    root.style.transform = 'none';
    setTimeout(() => { if (!g) root.style.transform = root.style.transition = ''; }, 330);
  };

  let d0 = 0, mid: [number, number] = [0, 0];
  const two = (e: TouchEvent) => {
    const [a, b] = [e.touches[0], e.touches[1]];
    mid = [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  root.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { d0 = two(e); live(1, ...mid); } }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (!d0 || e.touches.length !== 2 || !g) return;
    e.preventDefault();
    const d = two(e);
    live(d / d0, g.x, g.y, ...mid);
  }, { passive: false });
  const end = (e: TouchEvent) => {
    if (!d0 || e.touches.length > 1) return;
    d0 = 0;
    root.dataset.hush = String(performance.now() + 350); // le doigt qui se lève n'ouvre pas de photo
    drop();
  };
  root.addEventListener('touchend', end, { passive: true });
  root.addEventListener('touchcancel', end, { passive: true });

  // Pavé tactile. Ctrl + molette de souris reste au navigateur : c'est le zoom de lecture du visiteur
  let sum = 0, timer: ReturnType<typeof setTimeout>;
  root.addEventListener('wheel', (e) => {
    if (!e.ctrlKey || Math.abs(e.deltaY) >= 50) return;
    e.preventDefault();
    if (busy) return;
    sum += -e.deltaY * 0.012;
    live(Math.exp(sum), e.clientX, e.clientY);
    clearTimeout(timer);
    timer = setTimeout(() => { sum = 0; drop(); }, 110);
  }, { passive: false });
  root.addEventListener('gesturestart', (e) => e.preventDefault());

  let w = innerWidth, h = innerHeight;
  addEventListener('resize', () => {
    // sur téléphone, la barre d'adresse qui se replie change la hauteur : on n'y touche pas
    if (Math.abs(innerWidth - w) > 1 || (w >= 760 && Math.abs(innerHeight - h) > 1)) { w = innerWidth; h = innerHeight; layGallery(root, level); }
  });
}

export const initGrids = () => $$('.gal').forEach(attach);
