// Ouverture de l'accueil : une photo plein écran, quatre séries qui se fondent l'une dans l'autre.
import { $, $$, still, nav } from './dom';
import { returning } from './page-under';

const PAUSE = '<svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M1.5 1h3v10h-3zM7.5 1h3v10h-3z"/></svg>';
const PLAY = '<svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 .8v10.4L11 6z"/></svg>';
const EVERY = 6500;

export function initOpening(box = $('#ouverture')) {
  if (!box) return;
  const slides = $$('.s', box), marks = $$<HTMLButtonElement>('.pt button', box), link = $<HTMLAnchorElement>('.co a', box)!, button = $<HTMLButtonElement>('.ar', box)!;
  if (slides.length < 2) return;
  let now = 0, asked = 0, paused = still, seen = true, timer: ReturnType<typeof setTimeout>;

  // Une photo n'est téléchargée qu'au moment où elle sort de « hidden »
  const prepare = (i: number) => { const s = slides[i], im = $<HTMLImageElement>('img', s)!; if (s.hidden) { s.style.opacity = '0'; s.hidden = false; } return im.decode().catch(() => {}); };
  const plan = (delay = EVERY) => { clearTimeout(timer); if (!paused && seen) timer = setTimeout(() => show((now + 1) % slides.length), delay); };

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
