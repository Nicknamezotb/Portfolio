// La page d'avant, prête sous la page affichée pour le geste retour (lib/swipe-back.ts).
// En quittant une page, on en garde une copie figée (texte de la page, sans aucun script) et l'endroit exact du défilement.
// La page suivante la pose dessous dans un cadre isolé, une fois chargée elle-même, avec les seules photos visibles à l'écran :
// elles sont déjà dans le téléphone. Arrivée directe sur le site : pas de copie, on va chercher la page parente.
import { $, $$ } from './dom';
import { gallery, type Root } from './grid-layout';

/** p : adresse, w : largeur d'écran, y : défilement, b/o : bloc en haut de l'écran et décalage dedans, x : rangées déjà glissées, m : où en est le bandeau des logos (ms), lv : tailles des galeries, op : parties dépliées, s : photo d'ouverture de l'accueil */
type View = { p: string; w: number; y: number; b: number; o: number; x: [number, number][]; m?: number; lv?: number[]; op?: number[]; s?: number; head: string; cls: string; body: string; hash?: string };

const LIST = 'qg-vues', KEY = 'qg-vue:', MAX = 8;
/** Téléphones et tablettes seulement : ailleurs, rien n'est gardé ni préparé. */
export const touch = navigator.maxTouchPoints > 0;

/** L'étape de l'historique où l'on est ; les navigateurs plus anciens n'ont que l'adresse. */
export const entry = () => (window as { navigation?: { currentEntry: { key: string } | null } }).navigation?.currentEntry?.key ?? location.pathname;
const FOLDS = '.rows, .fold';

const blocks = (d: Document) => $$('#page > main > *, .foot', d).filter((e) => e.tagName !== 'SCRIPT' && e.tagName !== 'STYLE');
const bare = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/g, '');
const headOf = (d: Document) => [...d.querySelectorAll('link[rel=stylesheet], style')].map((e) => e.outerHTML).join('');
const bodyOf = (d: Document) => bare(d.querySelector('#top')!.outerHTML + d.querySelector('#page')!.outerHTML);

/** Attend que les photos visibles à l'écran soient chargées et dessinables d'un coup. `wake` leur rend d'abord leur adresse, si besoin. */
export const photosReady = (list: HTMLImageElement[], wake?: (im: HTMLImageElement) => void) => {
  const W = innerWidth, H = innerHeight;
  return Promise.all(list.map(async (im) => {
    const r = im.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) return;
    im.loading = 'eager'; im.decoding = 'sync';
    wake?.(im);
    if (!im.complete || !im.naturalWidth) await new Promise((done) => { im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true }); });
    await im.decode().catch(() => {});
  }));
};

// ---------- Garder une copie en partant ----------
export function keepView(id: string) {
  const all = blocks(document), b = all.findIndex((e) => { const r = e.getBoundingClientRect(); return r.top <= 0 && r.bottom > 0; });
  const view: View = {
    p: location.pathname, w: innerWidth, y: scrollY, b, o: b < 0 ? 0 : -all[b].getBoundingClientRect().top,
    x: $$('.row').flatMap((r, i): [number, number][] => (r.scrollLeft > 1 ? [[i, r.scrollLeft]] : [])),
    lv: $$('.gal').map((g) => +(g.dataset.lv ?? 0)),
    op: $$(FOLDS).flatMap((e, i) => (e.classList.contains('o') ? [i] : [])),
    s: Math.max(0, $$('#ouverture .pt button').findIndex((e) => e.classList.contains('on'))),
    m: Number($('.def > div')?.getAnimations?.()[0]?.currentTime ?? 0),
    head: headOf(document), cls: document.body.className.replace(/\bm\b/, ''), body: bodyOf(document),
  };
  try {
    let list: string[] = JSON.parse(sessionStorage.getItem(LIST) ?? '[]');
    list = list.filter((k) => k !== id);
    while (list.length >= MAX) sessionStorage.removeItem(KEY + list.shift());
    const text = JSON.stringify(view);
    for (;;) {
      try { sessionStorage.setItem(KEY + id, text); break; }
      catch (e) { if (!list.length) throw e; sessionStorage.removeItem(KEY + list.shift()); } // plus de place : la plus ancienne s'en va
    }
    sessionStorage.setItem(LIST, JSON.stringify([...list, id]));
  } catch { /* stockage refusé ou plein : la page d'avant sera redemandée */ }
}

export const kept = (id: string, path: string): View | null => {
  try { const v: View | null = JSON.parse(sessionStorage.getItem(KEY + id) ?? 'null'); return v?.p === path ? v : null; } catch { return null; }
};
/** Page rechargée par le geste retour : ce qu'on en avait gardé en la quittant. */
export const returning = () => (document.documentElement.classList.contains('net') ? kept(entry(), location.pathname) : null);

/** Avant tout le reste, une page rechargée reprend sa forme : même taille de galerie, mêmes parties dépliées. */
export function reshape() {
  const v = returning();
  if (!v || v.w !== innerWidth) return;
  $$<Root>('.gal').forEach((g, i) => { const lv = v.lv?.[i]; if (lv !== undefined && lv !== +(g.dataset.lv ?? 0)) gallery(g).lay(lv); });
  const all = $$(FOLDS);
  v.op?.forEach((i) => all[i]?.classList.add('o'));
}

/** Défilement qui remet l'écran là où il était. Repère : le bloc en haut de l'écran, plus fiable que la hauteur. */
export function spot(d: Document, v: Pick<View, 'y' | 'b' | 'o' | 'hash'>) {
  const w = d.defaultView!, target = v.hash ? d.getElementById(v.hash) : blocks(d)[v.b];
  const at = target ? target.getBoundingClientRect().top + w.scrollY + (v.hash ? -(parseFloat(w.getComputedStyle(target).scrollMarginTop) || 0) : v.o) : v.y;
  return Math.max(0, Math.min(at, $('#page', d)!.offsetHeight - w.innerHeight));
}

const fetched = async (href: string): Promise<View> => {
  const u = new URL(href), answer = await fetch(u.pathname);
  if (!answer.ok) throw new Error(String(answer.status));
  const d = new DOMParser().parseFromString(await answer.text(), 'text/html');
  return { p: u.pathname, w: 0, y: 0, b: -1, o: 0, x: [], head: headOf(d), cls: d.body.className, body: bodyOf(d), hash: u.hash.slice(1) };
};

// ---------- La poser dessous ----------
/** Pose dans `box` la page `href` (copie gardée sous `id`, sinon demandée au site). Vrai quand elle est prête à être vue. */
export async function layUnder(box: HTMLElement, id: string, href: string): Promise<boolean> {
  const v = kept(id, new URL(href).pathname) ?? (await fetched(href));
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin'); // aucun script ne peut y tourner
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  $('iframe', box)?.remove();
  box.prepend(frame);
  const d = frame.contentDocument!;
  d.open();
  d.write(`<!doctype html><html lang="fr" class="js vu net"><head><meta charset="utf-8">${v.head}</head><body class="${v.cls}">${v.body}</body></html>`);
  d.close();

  // Les photos attendent : seules celles de l'écran seront demandées
  const photos = new Map([...d.querySelectorAll<HTMLImageElement>('.ph > img')].map((im) => {
    const from = [im.getAttribute('srcset') ?? '', im.getAttribute('src') ?? ''];
    im.removeAttribute('srcset'); im.removeAttribute('src');
    return [im, from];
  }));
  await Promise.all([...d.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].map((l) => l.sheet ?? new Promise((r) => { l.onload = l.onerror = r; })));
  await d.fonts?.ready;
  if (!frame.isConnected) return false;

  if (v.w !== innerWidth) d.querySelectorAll<Root>('.gal').forEach((g) => { g.replaceChildren(...g.querySelectorAll('.gf')); gallery(g).lay(); });
  const rows = d.querySelectorAll('.row');
  v.x.forEach(([i, left]) => { if (rows[i]) { (rows[i] as HTMLElement).style.scrollSnapType = 'none'; rows[i].scrollLeft = left; } });
  const logos = d.querySelector<HTMLElement>('.def > div');
  if (logos) Object.assign(logos.style, { animationDelay: `-${v.m ?? 0}ms`, animationPlayState: 'paused' });
  // La copie est remontée d'un bloc au lieu de défiler : un cadre caché peut ignorer son défilement et montrer le haut de la page
  const at = spot(d, v);
  d.documentElement.style.overflow = 'hidden';
  $('#page', d)!.style.top = `${-at}px`;
  if (!v.w) tint(d, frame.contentWindow!, at);

  await photosReady([...photos.keys(), ...$$<HTMLImageElement>('.s:not([hidden]) img', d)], (im) => { const [set, src] = photos.get(im) ?? []; if (set) im.srcset = set; if (src) im.src = src; });
  return frame.isConnected;
}

/** Page jamais affichée : son menu prend la couleur de la bande où l'on arrive, comme le fera la vraie page (initNav). */
function tint(d: Document, w: Window, y: number) {
  const top = d.querySelector<HTMLElement>('#top')!;
  if (y < 30) return;
  let zone: HTMLElement = d.body;
  d.querySelectorAll<HTMLElement>('[data-nav]').forEach((s) => { const r = s.getBoundingClientRect(); if (r.top <= 30 && r.bottom > 30) zone = s; });
  const css = w.getComputedStyle(zone), none = css.backgroundColor === 'rgba(0, 0, 0, 0)';
  const back = zone.dataset.fond || (none ? w.getComputedStyle(d.body).backgroundColor : css.backgroundColor);
  top.classList.remove('over');
  top.style.color = css.color;
  top.style.background = back;
  top.style.setProperty('--tb', back);
}
