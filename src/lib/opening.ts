// Ouverture de l'accueil : une photo plein écran, quatre séries qui se fondent l'une dans l'autre.
// Au doigt, la photo suit : vers la droite = la série d'avant, vers la gauche = la suivante.
import { $, $$, still, nav } from './dom';
import { returning } from './page-under';

const PAUSE = '<svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M1.5 1h3v10h-3zM7.5 1h3v10h-3z"/></svg>';
const PLAY = '<svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 .8v10.4L11 6z"/></svg>';
const EVERY = 6500;
const SLOP = 8;      // px avant de choisir entre horizontal et vertical
const EDGE = 24;     // px laissés au geste retour du téléphone
const FLING = 0.2;   // px/ms : un coup sec suffit…
const FAR = 0.25;    // … sinon il faut un quart de l'écran

export function initOpening(box = $('#ouverture')) {
  if (!box) return;
  const slides = $$('.s', box), marks = $$<HTMLButtonElement>('.pt button', box), link = $<HTMLAnchorElement>('.co a', box)!, button = $<HTMLButtonElement>('.ar', box)!;
  if (slides.length < 2) return;
  let now = 0, asked = 0, paused = still, seen = true, held = false, timer: ReturnType<typeof setTimeout>;
  let settle = () => {}; // termine tout de suite le glissement en cours

  // Une photo n'est téléchargée qu'au moment où elle sort de « hidden »
  const prepare = (i: number) => { const s = slides[i], im = $<HTMLImageElement>('img', s)!; if (s.hidden) { s.style.opacity = '0'; s.hidden = false; } return im.decode().catch(() => {}); };
  const plan = (delay = EVERY) => { clearTimeout(timer); if (!paused && seen && !held) timer = setTimeout(() => show((now + 1) % slides.length), delay); };

  /** Met la série devant, avec sa couleur, son titre et son repère. */
  const face = (i: number) => {
    now = i;
    const s = slides[i], { fond = '', title = '', link: href = '' } = s.dataset;
    box.style.setProperty('--c', fond);
    box.dataset.fond = fond;
    nav.draw();
    link.textContent = title;
    link.href = href;
    marks.forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-current', String(k === i)); });
    slides.forEach((x) => { x.style.zIndex = x === s ? '2' : '1'; });
    s.style.opacity = '';
    return s;
  };

  const show = async (i: number) => {
    settle();
    const turn = ++asked;
    clearTimeout(timer);
    await prepare(i);
    if (turn !== asked) return;
    const s = face(i);
    const clean = () => { if (now === i) slides.forEach((x) => { if (x !== s) x.hidden = true; }); };
    if (still) clean();
    else s.animate({ opacity: [0, 1] }, { duration: 1300, easing: 'cubic-bezier(.16,1,.3,1)' }).finished.then(clean, () => {});
    plan();
    if (!paused) setTimeout(() => { if (now === i) prepare((i + 1) % slides.length); }, 2500);
  };

  // ---------- Le doigt ----------
  type Drag = { id: number; x: number; y: number; dx: number; on: boolean; h: { x: number; t: number }[] };
  let drag: Drag | null = null;
  const beside = (side: number) => slides[(now + side + slides.length) % slides.length];

  /** La photo de devant suit le doigt, sa voisine arrive du côté qu'on découvre. */
  const put = (dx: number) => {
    const s = slides[now], side = dx < 0 ? 1 : -1, next = beside(side);
    slides.forEach((x) => { if (x !== s) x.style.opacity = x === next ? '' : '0'; });
    s.style.translate = `${dx}px`;
    next.style.translate = `${dx + side * box.clientWidth}px`;
  };

  const grab = () => {
    settle();
    held = true;
    asked++; // un changement en attente est abandonné
    clearTimeout(timer);
    slides.forEach((x, k) => { x.getAnimations().forEach((a) => a.cancel()); if (k !== now) x.style.opacity = '0'; });
    prepare((now + 1) % slides.length);
    prepare((now + slides.length - 1) % slides.length);
  };

  /** Doigt levé : la voisine prend la place (go), ou la photo revient. */
  const release = (dx: number, go: boolean) => {
    const s = slides[now], side = dx < 0 ? 1 : -1, next = beside(side), w = box.clientWidth, end = go ? -side * w : 0;
    if (go) face(slides.indexOf(next));
    next.style.opacity = '';
    const moves = still ? [] : [[s, dx, end], [next, dx + side * w, end + side * w]].map(([el, a, b]) =>
      (el as HTMLElement).animate({ translate: [`${a}px`, `${b}px`] }, { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' }));
    const done = () => {
      if (settle !== done) return;
      settle = () => {};
      moves.forEach((a) => a.cancel());
      slides.forEach((x, k) => { x.style.translate = ''; x.style.opacity = ''; x.hidden = k !== now; });
      held = false;
      plan();
      if (!paused) setTimeout(() => { if (!held) prepare((now + 1) % slides.length); }, 600);
    };
    settle = done;
    Promise.all(moves.map((a) => a.finished)).then(done, () => {});
  };

  const drop = () => { if (drag?.on) release(drag.dx, false); drag = null; };

  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (!e.isPrimary) return drop(); // deuxième doigt : c'est un zoom
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE || (window.visualViewport?.scale ?? 1) > 1.02) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, h: [] };
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) < SLOP) return;
      if (Math.abs(dy) >= Math.abs(dx)) { drag = null; return; } // défilement de la page
      drag.on = true;
      drag.x = e.clientX;
      box.setPointerCapture(e.pointerId);
      grab();
    }
    drag.dx = e.clientX - drag.x;
    drag.h.push({ x: e.clientX, t: e.timeStamp });
    while (drag.h.length > 2 && e.timeStamp - drag.h[0].t > 100) drag.h.shift();
    put(drag.dx);
  });
  box.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { on, dx, h } = drag;
    drag = null;
    if (!on) return;
    const first = h[0], v = first && e.timeStamp > first.t ? (e.clientX - first.x) / (e.timeStamp - first.t) : 0;
    release(dx, Math.abs(v) > FLING && Math.abs(dx) > 20 ? Math.sign(v) === Math.sign(dx) : Math.abs(dx) > box.clientWidth * FAR);
  });
  box.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.id) drop(); });

  const pause = (v: boolean) => {
    paused = v;
    box.classList.toggle('pa', v);
    button.innerHTML = v ? PLAY : PAUSE;
    button.setAttribute('aria-label', v ? 'Relancer le défilement' : 'Mettre en pause');
    plan(2500);
  };
  button.addEventListener('click', () => pause(!paused));
  marks.forEach((b, i) => b.addEventListener('click', () => { if (i !== now) show(i); }));
  new IntersectionObserver(([e]) => { if (seen !== e.isIntersecting) { seen = e.isIntersecting; plan(2500); } }).observe(box);
  document.addEventListener('visibilitychange', () => { seen = !document.hidden; plan(2500); });
  // Geste retour : l'accueil repart de la photo qu'on a vue sous la page
  const from = returning()?.s ?? 0;
  if (from && slides[from]) { slides.forEach((x, k) => { x.hidden = k !== from; }); face(from); }
  pause(paused);
  if (!paused) { plan(); setTimeout(() => prepare((now + 1) % slides.length), 2500); }
}
