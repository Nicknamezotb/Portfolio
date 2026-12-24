// Téléphone : glisser le doigt vers la droite ramène à la page d'avant, comme dans une appli (réglages repris d'IsepLife).
// La page suit le doigt, puis part ou revient en place. Le défilement vertical reste celui du navigateur : « touch-action »
// (swipe-back.css) lui laisse la verticale et nous donne l'horizontale. Menu ou vidéo ouverts : le geste les ferme.
import { $, clamp, still } from './dom';

const SLOP = 8;       // px avant de choisir entre horizontal et vertical
const EDGE = 24;      // px laissés au geste retour de l'iPhone et d'Android, sinon on reviendrait deux fois
const FLING = 0.2;    // px/ms : un coup sec suffit…
const MIN_FLING = 20; // … s'il a parcouru au moins ça
const FAR = 0.25;     // geste lent : un quart de l'écran

type Past = { currentEntry: { index: number } | null; entries(): { url: string | null; key: string }[]; traverseTo(key: string): Record<'committed' | 'finished', Promise<unknown>> };
type Layer = { move: (x: number) => void; leave: () => void; clear: () => void };
type Drag = { id: number; x: number; y: number; from: number; on: boolean; layer: Layer; h: { x: number; t: number }[] };

/** Une rangée de photos qui défile garde son geste ; les champs et le lecteur vidéo aussi. */
const taken = (start: Element) => {
  if (start.closest('input, textarea, select, video')) return true;
  for (let el: Element | null = start; el && el !== document.body; el = el.parentElement)
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  return false;
};

/** Couleur des pages déjà vues : c'est celle qu'on aperçoit dessous pendant le geste. */
const colors = (): Record<string, string> => { try { return JSON.parse(sessionStorage.getItem('qg-fonds') ?? '{}'); } catch { return {}; } };

export function initSwipeBack() {
  const root = document.documentElement, body = document.body;
  const top = $('#top')!, page = $('#page')!, menu = $('#menu')!, burger = $('#burger')!;
  const home = $<HTMLAnchorElement>('.logo', top)!;
  const mine = getComputedStyle(root).getPropertyValue('--page').trim();
  try { sessionStorage.setItem('qg-fonds', JSON.stringify({ ...colors(), [location.pathname]: mine })); } catch { /* stockage refusé */ }
  if (location.pathname === home.pathname) return; // pas de geste sur l'accueil

  // Page d'avant si elle est de ce site, sinon la page parente (lien du haut de page, ou l'accueil).
  // L'historique du navigateur donne la vraie page d'avant ; les plus anciens ne disent que d'où l'on vient.
  const past = (window as { navigation?: Past }).navigation;
  const before = (): { path: string; key?: string } | null => {
    if (past?.currentEntry) {
      const e = past.entries().slice(0, past.currentEntry.index).reverse().find((x) => x.url && new URL(x.url).pathname !== location.pathname);
      return e ? { path: new URL(e.url!).pathname, key: e.key } : null;
    }
    const from = document.referrer ? new URL(document.referrer) : null;
    return from && from.origin === location.origin && from.pathname !== location.pathname && history.length > 1 ? { path: from.pathname } : null;
  };
  const parent = $<HTMLAnchorElement>('.back', page) ?? home;

  // Page agrandie avec deux doigts : le doigt sert à s'y déplacer, pas à revenir
  const view = window.visualViewport;
  const fit = () => root.classList.toggle('sb', !view || view.scale < 1.02);
  view?.addEventListener('resize', fit);
  fit();

  const under = document.createElement('div');
  under.className = 'sb-under';
  under.append(document.createElement('i'));
  page.before(under);

  // ---------- Position : le doigt, puis un ressort qui repart à sa vitesse ----------
  let x = 0, raf = 0, drag: Drag | null = null, current: Layer | null = null, leaving = false, hush = 0;
  const put = (v: number) => { x = v; current?.move(v); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const spring = (goal: number, v: number, done: () => void, w = 20) => {
    stop();
    if (still) { put(goal); done(); return; }
    const A = x - goal, B = v * 1000 + w * A, t0 = performance.now();
    const frame = (now: number) => {
      const t = Math.max(0, (now - t0) / 1000), d = (A + B * t) * Math.exp(-w * t);
      const end = goal ? goal + d >= goal - 22 : Math.abs(d) < 0.4 && t > 0.05;
      put(end ? goal : Math.max(0, goal + d));
      if (end) { raf = 0; done(); } else raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
  const clear = () => { stop(); x = 0; current?.clear(); current = null; };

  // ---------- Ce que le geste déplace ----------
  const go = () => {
    leaving = true;
    const last = before();
    if (last) {
      if (last.key) { const r = past!.traverseTo(last.key); r.committed.catch(() => {}); r.finished.catch(() => {}); }
      else history.back();
      setTimeout(() => { if (leaving && !document.hidden) toParent(); }, 5000); // rien derrière (nouvel onglet)
    } else toParent();
  };
  // Remplace la page au lieu de s'y ajouter, et sans provenance : la page parente ne ramènera pas ici
  const toParent = () => {
    const m = document.createElement('meta');
    m.name = 'referrer'; m.content = 'no-referrer';
    document.head.append(m);
    location.replace(parent.href);
  };
  const thePage: Layer = {
    move(v) {
      if (!root.classList.contains('sb-on')) {
        under.style.backgroundColor = colors()[before()?.path ?? parent.pathname] ?? 'var(--pap)';
        root.classList.add('sb-on');
      }
      page.style.translate = top.style.translate = `${v}px 0`;
      (under.firstChild as HTMLElement).style.opacity = String(0.32 * (1 - clamp(v / innerWidth, 0, 1)));
    },
    leave: go,
    clear() { root.classList.remove('sb-on'); page.style.translate = top.style.translate = ''; },
  };
  const theMenu: Layer = {
    move(v) { root.classList.add('sb-menu'); menu.style.translate = `${v}px 0`; },
    leave() {
      menu.style.transition = 'none'; // déjà sorti de l'écran : pas de seconde animation
      burger.click();
      void menu.offsetWidth;
      clear();
      menu.style.transition = '';
    },
    clear() { root.classList.remove('sb-menu'); menu.style.translate = ''; },
  };
  const theFilm = (film: HTMLDialogElement): Layer => ({
    move(v) { film.classList.add('sb-film'); film.style.translate = `${v}px 0`; },
    leave() { film.close(); clear(); },
    clear() { film.classList.remove('sb-film'); film.style.translate = ''; },
  });
  /** Ce qui est au-dessus de tout, ou rien si la visionneuse est ouverte : elle a ses propres gestes. */
  const layerNow = () => {
    const open = $<HTMLDialogElement>('dialog[open]');
    if (open) return open.classList.contains('fm') ? theFilm(open) : null;
    return body.classList.contains('m') ? theMenu : thePage;
  };

  // ---------- Doigt ----------
  const settle = () => spring(0, 0, clear);
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || leaving) return;
    if (!e.isPrimary) { if (drag) { const was = drag.on; drag = null; if (was || x) settle(); } return; } // deux doigts : zoom
    drag = null;
    const target = e.target as Element;
    if (!root.classList.contains('sb') || e.clientX < EDGE) return;
    const caught = raf !== 0 && !!current; // rattrapée pendant qu'elle bouge
    const layer = caught ? current : layerNow();
    if (!layer || (!caught && taken(target))) return;
    if (caught) stop();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: x, on: false, layer, h: [{ x: e.clientX, t: e.timeStamp }] };
  }, { passive: true });

  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.h.push({ x: e.clientX, t: e.timeStamp });
    while (drag.h.length > 2 && e.timeStamp - drag.h[0].t > 100) drag.h.shift();
    if (!drag.on) {
      if (Math.hypot(dx, dy) < SLOP) return;
      const text = getSelection();
      if (!drag.from && (Math.abs(dy) > Math.abs(dx) || dx < 0 || (text && !text.isCollapsed))) { drag = null; return; }
      drag.on = true;
      drag.x = e.clientX; // part de là où le doigt est, sans saut
      current = drag.layer;
      return;
    }
    put(Math.max(0, drag.from + dx));
  }, { passive: true });

  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { on, from, h, x: x0 } = drag, dx = e.clientX - x0;
    drag = null;
    if (!on) { if (from) settle(); return; }
    hush = performance.now() + 400;
    const a = h[0], quiet = e.timeStamp - h[h.length - 1].t > 100;
    const v = quiet || e.timeStamp <= a.t ? 0 : (e.clientX - a.x) / (e.timeStamp - a.t);
    // un geste interrompu par le téléphone ne ramène jamais en arrière
    const back = e.type !== 'pointercancel' && ((v > FLING && dx > MIN_FLING) || (x > innerWidth * (from ? 0.5 : FAR) && v > -FLING));
    if (!back) return spring(0, Math.min(0, v), clear);
    const layer = current!;
    leaving = true;
    spring(innerWidth + 24, Math.max(v, 1.2), () => { leaving = false; layer.leave(); });
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  // Le doigt qui se lève après un geste n'ouvre ni photo ni lien
  addEventListener('click', (e) => { if (e.isTrusted && performance.now() < hush) { e.preventDefault(); e.stopPropagation(); } }, true);

  // ---------- Départ et retour de la page ----------
  // Un lien interne (#…) a ajouté une étape sur cette même page : on continue jusqu'à la vraie page d'avant
  addEventListener('popstate', () => { if (leaving && !past) history.back(); });
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; drag = null; hush = 0; current ??= thePage; clear(); } });
}
