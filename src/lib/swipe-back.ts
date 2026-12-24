// Téléphone : glisser le doigt vers la droite ramène à la page d'avant, comme dans une appli (réglages repris d'IsepLife).
// La page suit le doigt, puis part ou revient en place. Le défilement vertical reste celui du navigateur : « touch-action »
// (swipe-back.css) lui laisse la verticale et nous donne l'horizontale. Menu ou vidéo ouverts : le geste les ferme.
import { $, $$, clamp, nav, still } from './dom';
import { entry, keepView, kept, layUnder, photosReady, spot, touch } from './page-under';

const SLOP = 8;       // px avant de choisir entre horizontal et vertical
const EDGE = 24;      // px laissés au geste retour de l'iPhone et d'Android, sinon on reviendrait deux fois
const FLING = 0.2;    // px/ms : un coup sec suffit…
const MIN_FLING = 20; // … s'il a parcouru au moins ça
const FAR = 0.25;     // geste lent : un quart de l'écran

type Past = EventTarget & { currentEntry: { index: number; key: string } | null; entries(): { url: string | null; key: string }[]; traverseTo(key: string): Record<'committed' | 'finished', Promise<unknown>> };
type Layer = { move: (x: number) => void; leave: () => void; clear: () => void };
type Drag = { id: number; x: number; y: number; from: number; on: boolean; layer: Layer; h: { x: number; t: number }[] };

/** Une rangée de photos qui défile garde son geste ; le lecteur vidéo et le champ en cours de saisie aussi. */
const taken = (start: Element) => {
  const field = start.closest('input, textarea, select');
  if (start.closest('video') || (field && field === document.activeElement)) return true;
  for (let el: Element | null = start; el && el !== document.body; el = el.parentElement)
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  return false;
};

const RETURN = 'qg-retour'; // lu aussi dans Base.astro, avant le premier affichage
/** Couleur des pages déjà vues : aperçue dessous si le geste commence avant que la page d'avant soit prête. */
const colors = (): Record<string, string> => { try { return JSON.parse(sessionStorage.getItem('qg-fonds') ?? '{}'); } catch { return {}; } };

export function initSwipeBack() {
  const root = document.documentElement, body = document.body;
  const top = $('#top')!, page = $('#page')!, menu = $('#menu')!, burger = $('#burger')!;
  const home = $<HTMLAnchorElement>('.logo', top)!;
  const mine = getComputedStyle(root).getPropertyValue('--page').trim();
  try { sessionStorage.setItem('qg-fonds', JSON.stringify({ ...colors(), [location.pathname]: mine })); } catch { /* stockage refusé */ }

  // Chaque page quittée laisse sa copie à la suivante
  const past = (window as { navigation?: Past }).navigation;
  let leaving = false, id = entry();
  past?.addEventListener('currententrychange', () => { id = entry(); });
  if (touch) {
    addEventListener('pagehide', () => { if (!leaving) keepView(id); });
    // Ce qui n'a pas fini d'arriver s'affiche en partant : la page reviendra telle quelle, sans rejouer ses arrivées
    addEventListener('click', (e) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (a && !e.defaultPrevented && !a.target && a.origin === location.origin && a.pathname !== location.pathname) root.classList.add('vu');
    });
  }
  // Arrivée par le geste : la page est déjà sous les yeux du visiteur, elle prend sa place sans fondu ni animation (« .vu », « .net »).
  // « .wait » garde la copie devant tant que les photos de l'écran ne sont pas prêtes (swipe-back.css).
  // Elle est remise à l'endroit exact montré dessous et y reste jusqu'au premier toucher : certains téléphones l'ouvrent en haut
  // puis la font descendre après coup, et c'est ce saut qu'on voyait.
  const land = (fresh: boolean) => {
    const view = kept(entry(), location.pathname) ?? (fresh ? { y: 0, b: -1, o: 0, hash: location.hash.slice(1) } : null);
    const place = () => {
      const y = view ? spot(document, view) : scrollY;
      if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
    };
    if (fresh && view && 'x' in view) {
      const rows = $$('.row', document);
      view.x.forEach(([i, left]) => rows[i]?.scrollTo({ left, behavior: 'instant' }));
    }
    const hold = new AbortController(), { signal } = hold, size = new ResizeObserver(place);
    const free = () => {
      if (signal.aborted) return;
      nav.draw();
      nav.hush = 0;
      size.disconnect();
      hold.abort();
    };
    nav.hush = performance.now() + 5000; // le menu reste comme on l'a vu, jusqu'à free()
    size.observe(page);
    addEventListener('scroll', place, { signal });
    for (const act of ['pointerdown', 'wheel', 'keydown']) addEventListener(act, free, { signal, capture: true, passive: true });
    const settled = () => setTimeout(() => { free(); if (!$('dialog[open]')) history.scrollRestoration = 'auto'; }, 1100);
    if (document.readyState === 'complete') settled(); else addEventListener('load', settled, { once: true });
    setTimeout(free, 4000);
    place();
    const reveal = () => root.classList.remove('wait');
    root.classList.add('vu', 'net', 'wait');
    setTimeout(() => root.classList.remove('net'), 1100);
    setTimeout(reveal, 700); // réseau lent : on n'attend pas plus
    requestAnimationFrame(() => {
      place();
      nav.draw();
      photosReady($$<HTMLImageElement>('img', page).filter((im) => im.getAttribute('src'))).then(() => requestAnimationFrame(reveal));
    });
  };
  // Page restée en mémoire
  addEventListener('pageshow', (e) => {
    try {
      if (e.persisted && sessionStorage.getItem(RETURN)) land(false);
      sessionStorage.removeItem(RETURN);
    } catch { /* stockage refusé */ }
  });
  // Page rechargée : son menu comme on l'a vu dessous
  if (root.classList.contains('net')) {
    let off = false;
    try { off = !!JSON.parse(sessionStorage.getItem(RETURN)!)[2]; } catch { /* menu visible */ }
    top.classList.toggle('off', off);
    land(true);
  }

  if (location.pathname === home.pathname) return; // pas de geste sur l'accueil

  // Page d'avant si elle est de ce site, sinon la page parente (lien du haut de page, ou l'accueil).
  // L'historique du navigateur donne la vraie page d'avant ; les plus anciens ne disent que d'où l'on vient.
  const before = (): { path: string; hash?: string; key?: string } | null => {
    if (past?.currentEntry) {
      const e = past.entries().slice(0, past.currentEntry.index).reverse().find((x) => x.url && new URL(x.url).pathname !== location.pathname);
      return e ? { path: new URL(e.url!).pathname, hash: new URL(e.url!).hash, key: e.key } : null;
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

  const below = document.createElement('div');
  below.className = 'sb-under';
  const veil = document.createElement('i'), shade = document.createElement('b');
  below.append(veil, shade);
  page.before(below);

  // La page d'avant se prépare dessous une fois celle-ci chargée et tranquille, donc avant tout geste
  let wide = 0;
  const lay = () => {
    const last = before(), w = wide = innerWidth;
    below.classList.remove('ok');
    layUnder(below, last?.key ?? last?.path ?? '', last ? location.origin + last.path + (last.hash ?? '') : parent.href)
      .then((ok) => { if (ok && w === innerWidth) below.classList.add('ok'); }, () => { /* hors ligne : la couleur suffit */ });
  };
  if (touch) {
    const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 60));
    const soon = () => setTimeout(() => idle(lay, { timeout: 1500 }), 150);
    if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true });
    let turn: ReturnType<typeof setTimeout>;
    addEventListener('resize', () => { if (wide && innerWidth !== wide) { clearTimeout(turn); turn = setTimeout(lay, 400); } }); // téléphone tourné
  }

  // ---------- Position : le doigt, puis un ressort qui repart à sa vitesse ----------
  let x = 0, raf = 0, drag: Drag | null = null, current: Layer | null = null, hush = 0;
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
    try { sessionStorage.setItem(RETURN, JSON.stringify([last?.path ?? parent.pathname, Date.now(), !!$<HTMLIFrameElement>('iframe', below)?.contentDocument?.querySelector('.top.off')])); } catch { /* arrivée normale */ }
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
      if (!below.classList.contains('on')) {
        below.style.backgroundColor = colors()[before()?.path ?? parent.pathname] ?? 'var(--pap)';
        for (const el of [below, page, top]) el.classList.add('on');
      }
      const left = 1 - clamp(v / innerWidth, 0, 1), frame = $<HTMLIFrameElement>('iframe', below);
      page.style.translate = top.style.translate = `${v}px 0`;
      shade.style.translate = `${v}px 0`;
      veil.style.opacity = String(0.32 * left);
      if (frame && !still) frame.style.translate = `${-0.25 * left * innerWidth}px 0`; // la page du dessous avance un peu moins vite
    },
    leave: go,
    clear() { for (const el of [below, page, top]) el.classList.remove('on'); page.style.translate = top.style.translate = ''; },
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

  // Champs d'une ligne : le navigateur y garde l'horizontale malgré « touch-action », on la lui reprend une fois le geste reconnu
  for (const field of $$('input', page)) field.addEventListener('touchmove', (e) => { if (drag?.on && e.cancelable) e.preventDefault(); }, { passive: false });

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
