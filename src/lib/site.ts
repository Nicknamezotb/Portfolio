// Commun à toutes les pages : photos, menu, bas de page, petites animations.
import { $, $$, still, isPhone, nav } from './dom';
import { initCopyEmail } from './email';

// ---------- Photos : elles apparaissent en fondu une fois chargées ----------
export const arrive = (root: ParentNode = document) =>
  $$<HTMLImageElement>('.ph > img:not(.in):not(.now)', root).forEach((img) => {
    const show = () => img.classList.add('in');
    if (img.complete && img.naturalWidth) show();
    else { img.addEventListener('load', show, { once: true }); img.addEventListener('error', show, { once: true }); }
  });

// ---------- Menu ----------
// Il s'efface quand on descend, revient dès qu'on remonte, à la couleur de la bande. Le diaphragme du logo tourne avec la page.
function initNav() {
  const top = $('#top')!, body = document.body, root = document.documentElement, burger = $('#burger')!, menu = $('#menu')!;
  const zones = $$('[data-nav]'), discs = $$('.logo svg');
  let last = scrollY, asked = 0;
  const draw = () => {
    asked = 0;
    const y = scrollY, open = body.classList.contains('m');
    let zone: HTMLElement = body;
    for (const s of zones) { const r = s.getBoundingClientRect(); if (r.top <= 30 && r.bottom > 30) zone = s; }
    const css = getComputedStyle(zone), none = css.backgroundColor === 'rgba(0, 0, 0, 0)';
    const back = zone.dataset.fond || (none ? getComputedStyle(body).backgroundColor : css.backgroundColor);
    const clear = open || (!!zone.dataset.fond && y < 30);
    top.classList.remove('over');
    top.style.color = open ? '#fff' : css.color;
    top.style.setProperty('--tb', open ? '#131417' : back);
    top.style.background = clear ? 'transparent' : back;
    // posé sur les logos seulement : sur la page entière, chaque image du défilement recalculait les styles de toutes les photos
    if (!still) discs.forEach((d) => d.style.setProperty('--tour', (y * 0.09).toFixed(1) + 'deg'));
    if (performance.now() >= nav.hush) {
      if (open || y < 80 || y < last - 4) top.classList.remove('off');
      else if (y > last + 4) top.classList.add('off');
    }
    last = y;
  };
  nav.draw = draw;
  // Arrivée sur « Prestations » par un lien : le saut de page n'efface pas le menu, il s'effacera au prochain défilement
  const keep = () => { nav.hush = performance.now() + 700; top.classList.remove('off'); };
  if (location.hash === '#prestations') keep();
  document.addEventListener('click', (e) => { if ((e.target as Element).closest('a[href$="#prestations"]')) keep(); });
  addEventListener('scroll', () => { asked ||= requestAnimationFrame(draw); }, { passive: true });
  addEventListener('resize', draw);
  draw();

  const page = $('#page')!;
  const toggle = (open: boolean) => {
    body.classList.toggle('m', open);
    burger.setAttribute('aria-expanded', String(open));
    root.style.overflow = open ? 'hidden' : '';
    page.inert = open;
    menu.inert = !open;
    draw();
  };
  menu.inert = true;
  burger.addEventListener('click', () => toggle(!body.classList.contains('m')));
  menu.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) toggle(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && body.classList.contains('m')) { toggle(false); burger.focus(); } });
  matchMedia('(min-width: 901px)').addEventListener('change', (e) => { if (e.matches && body.classList.contains('m')) toggle(false); });
  top.addEventListener('focusin', () => top.classList.remove('off'));
}

// ---------- Arrivées ----------
/** Un nombre qui monte quand on le voit. */
function countUp(el: HTMLElement) {
  const full = el.textContent!, m = full.replace(/[\s\u00a0\u202f]/g, '').match(/^(\D*)(\d+)(.*)$/);
  if (!m || still || document.documentElement.classList.contains('vu')) return;
  const end = +m[2], write = (n: number) => m[1] + n.toLocaleString('fr-FR').replace(/\s/g, '\u00a0') + m[3];
  el.style.minWidth = el.offsetWidth + 'px';
  let t0 = 0;
  const step = (t: number) => {
    t0 ||= t;
    const q = Math.min(1, (t - t0) / 1300);
    el.textContent = q < 1 ? write(Math.round(end * (1 - (1 - q) ** 4))) : full;
    if (q < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function initArrivals() {
  const io = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    $$('.nbr', e.target).forEach(countUp);
    io.unobserve(e.target);
  }), { rootMargin: '0px 0px -8% 0px' });
  // Rangée par rangée : celle du bas d'une bande attend d'être à l'écran. « .bd » sert aux bandes vivantes.
  $$('.rv, .bd, .bd .bt, .bd .row').forEach((x) => io.observe(x));
}

// ---------- Bandes vivantes ----------
/** De temps en temps, une photo laisse la place à une autre de la même série et du même format. */
function initLiving() {
  if (still || !$('.gp[data-vie]')) return;
  let turn = 0;
  setInterval(() => {
    if (document.hidden) return;
    const seen = $$('.bd.in').filter((b) => {
      const r = b.getBoundingClientRect();
      return r.top < innerHeight * 0.75 && r.bottom > innerHeight * 0.25 && !b.matches(':hover, :focus-within') && $('.gp[data-vie]', b);
    });
    if (!seen.length) return;
    const groups = $$('.gp[data-vie]', seen[turn++ % seen.length]).filter((g) => g.offsetWidth);
    const group = groups[Math.floor(Math.random() * groups.length)];
    const all = $$('.ph', group), shown = all.filter((p) => p.offsetWidth), box = shown[Math.floor(Math.random() * shown.length)];
    if (!box) return;
    const key = (p: HTMLElement) => p.dataset.now ?? p.dataset.l!, used = new Set(shown.map(key));
    const spare = all.filter((p) => !used.has(p.dataset.l!) && Math.abs(+p.style.getPropertyValue('--r') - +box.style.getPropertyValue('--r')) < 0.02);
    const next = spare[Math.floor(Math.random() * spare.length)];
    if (!next) return;
    const from = $<HTMLImageElement>('img', next)!, old = $$('img', box), img = new Image();
    img.alt = from.alt; img.sizes = from.sizes; img.srcset = from.srcset; img.src = from.dataset.src ?? from.src;
    img.decode().then(() => {
      box.dataset.now = next.dataset.l!;
      box.append(img);
      void img.offsetWidth;
      img.classList.add('in');
      setTimeout(() => old.forEach((o) => o.remove()), 1000);
    }).catch(() => {});
  }, 2600);
}

export function initSite() {
  arrive();
  initNav();
  initArrivals();
  initLiving();
  initCopyEmail();
  $$('.tout').forEach((b) => b.addEventListener('click', () => {
    const rows = b.parentElement!;
    rows.classList.add('o');
    $('.suite a, .suite button', rows)?.focus({ preventScroll: true });
  }));
  $$('.fold').forEach((f) => $('.more', f)?.addEventListener('click', () => {
    f.classList.add('o');
    const next = f.children[1] as HTMLElement; next.tabIndex = -1; next.focus({ preventScroll: true });
  }));
}
export { isPhone };
