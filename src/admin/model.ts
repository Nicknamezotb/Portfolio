// Contenu du site vu par le back-office : valeurs par défaut, vérifications, rangement, recherche de photos.
import type { Content, Photo, Video } from '../lib/types';

export const isPro = (x: { pro?: boolean }) => x.pro !== false;

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** Extrait l'identifiant d'une URL YouTube (ou renvoie la saisie si c'est déjà un identifiant). */
export function youtubeId(input: string) {
  const s = input.trim();
  const m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : s;
}

/** Code d'un reel ou d'une vidéo Instagram, ou '' si ce n'est pas un lien Instagram. */
export const instagramId = (input: string) => input.match(/instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]+)/)?.[1] ?? '';

/** La vidéo a un lien, YouTube ou Instagram. */
export const hasLink = (v: Video) => !!(v.youtube || v.instagram || v.file);

export const VIDEO_MAX = 50 * 1048576;

/** Pourquoi ce fichier ne peut pas aller sur le site, ou '' s'il convient. */
export async function videoProblem(f: File) {
  if (!/\.mp4$/i.test(f.name) && f.type !== 'video/mp4') return 'Il faut un fichier MP4 (H.264).';
  if (f.size > VIDEO_MAX) return `Cette vidéo pèse ${Math.ceil(f.size / 1048576)} Mo, 50 au maximum : réexporte-la en 1080p, vers 6 Mbit/s.`;
  // le H.265 (iPhone) ne se lit pas partout : son nom figure dans la fiche « moov » du fichier
  for (let at = 0; at + 8 <= f.size;) {
    const head = new DataView(await f.slice(at, at + 16).arrayBuffer());
    let size = head.getUint32(0);
    const type = String.fromCharCode(...new Uint8Array(head.buffer, 4, 4));
    if (size === 1 && head.byteLength >= 16) size = Number(head.getBigUint64(8));
    if (size === 0) size = f.size - at;
    if (size < 8) break;
    if (type === 'moov') {
      const text = new TextDecoder('latin1').decode(await f.slice(at, at + size).arrayBuffer());
      return /hvc1|hev1/.test(text) ? 'Cette vidéo est en H.265 : elle ne se lirait pas partout. Exporte-la en H.264.' : '';
    }
    at += size;
  }
  return 'Ce fichier ne ressemble pas à une vidéo MP4 complète.';
}

/** Vidéos hébergées sur le site (mêmes chemins que les photos : ajout et suppression suivent le contenu). */
export const videoPaths = (c: Content): string[] => c.videos.flatMap((x) => x.items.flatMap((v) => (v.file ? [v.file] : [])));

/** Une photo n'apparaît qu'une fois dans une même série. */
const once = (l: Photo[] | undefined) => (l ?? []).filter((p, i, a) => a.findIndex((x) => x.src === p.src) === i);

/** Complète un contenu : un champ ajouté après coup ne fait jamais planter le back-office. */
export function normalize(d: any): Content {
  const s = d.settings ?? {}, h = d.home ?? {}, sv = d.services ?? {};
  return {
    ...d,
    settings: { name: '', email: '', formspreeId: '', titleFont: 'sans', ...s, socials: s.socials ?? [], theme: { bg: '#f2f2f0', text: '#131417', accent: '#2b5bd0', ...s.theme } },
    services: { note: '', ...sv, items: (sv.items ?? []).map((x: any) => ({ short: '', text: '', color: '#d8dadc', ...x, id: x.id || slugify(x.title ?? '') })), steps: sv.steps ?? [] },
    texts: d.texts ?? {},
    clients: d.clients ?? [],
    about: { title: '', text: '', photo: null, ...d.about },
    legal: { name: '', status: '', siret: '', address: '', host: '', ...d.legal },
    home: { kicker: '', tagline: '', intro: '', featured: '', ...h, opening: h.opening ?? [], stats: h.stats ?? [], reviews: h.reviews ?? [], faq: h.faq ?? [] },
    videos: (d.videos ?? []).map((c: any) => ({ ...c, items: c.items ?? [] })),
    galleries: (d.galleries ?? []).map((g: any) => ({ context: '', place: '', year: '', description: '', related: '', ...g, photos: once(g.photos) })),
    creations: (d.creations ?? []).map((c: any) => ({ org: '', year: '', work: '', text: '', ...c, sections: (c.sections ?? []).map((s: any) => ({ caption: '', ...s, photos: once(s.photos) })), video: { title: '', credit: '', youtube: '', ...c.video } })),
    projects: (d.projects ?? []).map((p: any) => ({ kicker: '', date: '', place: '', intro: '', youtube: '', cover: null, moreLabel: '', moreLink: '', ...p, sections: (p.sections ?? []).map((s: any) => ({ caption: '', ...s, photos: once(s.photos) })) })),
    archive: d.archive ?? [],
  };
}

const isPhoto = (v: any): v is Photo => !!v && typeof v === 'object' && typeof v.src === 'string' && typeof v.thumb === 'string' && 'w' in v;

/** Passe sur toutes les photos citées dans un contenu. */
export function eachPhoto(v: any, fn: (p: Photo) => void) {
  if (!v || typeof v !== 'object') return;
  if (isPhoto(v)) return fn(v);
  Object.values(v).forEach((x) => eachPhoto(x, fn));
}

/** Tous les fichiers photo cités dans un contenu. */
export function photoPaths(c: Content): Set<string> {
  const set = new Set<string>();
  eachPhoto(c, (p) => { set.add(p.src); set.add(p.thumb); });
  return set;
}

/** Une même photo peut servir à plusieurs endroits : sa description change partout. */
export const setAlt = (d: Content, src: string, alt: string) => eachPhoto(d, (p) => { if (p.src === src) p.alt = alt; });

/* ---------- Photos déjà sur le site ---------- */

export type PhotoGroup = { label: string; photos: Photo[] };

export function photoLibrary(c: Content): PhotoGroup[] {
  const seen = new Set<string>(), groups: PhotoGroup[] = [];
  const push = (label: string, list: (Photo | null | undefined)[]) => {
    const photos = list.filter((p): p is Photo => !!p && !seen.has(p.src) && !!seen.add(p.src));
    if (photos.length) groups.push({ label, photos });
  };
  for (const g of c.galleries) push(g.title, g.photos);
  for (const p of c.projects) push(p.title, [p.cover, ...p.sections.flatMap((s) => s.photos)]);
  for (const x of c.creations) push(x.title, x.sections.flatMap((s) => s.photos));
  push('Accueil', c.home.opening.flatMap((o) => [o.wide, o.tall]));
  push('Portrait', [c.about.photo]);
  push('Couvertures Instagram', c.videos.flatMap((x) => x.items.map((v) => v.cover)));
  push('Mises de côté', c.archive ?? []);
  return groups;
}

/* ---------- Pages et liens ---------- */

export type Page = { path: string; label: string; group: string };
export const pages = (c: Content): Page[] => [
  ...c.galleries.map((g) => ({ path: `/photo/${g.slug}`, label: g.title, group: 'Galeries' })),
  ...c.projects.map((p) => ({ path: `/projets/${p.slug}`, label: p.title, group: 'Grands projets' })),
  ...c.creations.map((x) => ({ path: `/creations/${x.slug}`, label: x.title, group: 'Campagnes' })),
  ...c.services.items.map((s) => ({ path: `/#${s.id}`, label: s.title, group: 'Prestations' })),
  { path: '/perso', label: 'Projets perso', group: 'Pages' },
  { path: '/a-propos', label: 'À propos', group: 'Pages' },
  { path: '/contact', label: 'Devis', group: 'Pages' },
];

/** Une page change d'adresse : les liens du site vers elle suivent. */
export function moveLinks(d: Content, from: string, to: string) {
  for (const o of d.home.opening) if (o.link === from) o.link = to;
  for (const g of d.galleries) if (g.related === from) g.related = to;
  for (const p of d.projects) if (p.moreLink === from) p.moreLink = to;
  for (const v of d.videos.flatMap((x) => x.items)) if (v.link === from) v.link = to;
}

/* ---------- Rangement ---------- */

/** Où se montre un élément : 's:<prestation>', 's:' (aucune) ou 'perso'. */
export const whereOf = (x: { pro?: boolean; service?: string }) => (isPro(x) ? `s:${x.service ?? ''}` : 'perso');
export function setWhere(x: { pro?: boolean; service?: string }, w: string) {
  x.pro = w !== 'perso';
  if (w.length > 2 && x.pro) x.service = w.slice(2); else delete x.service;
}

/** Échange l'élément i avec son voisin du même groupe (même prestation, même rubrique). */
export function swapNear<T>(list: T[], i: number, dir: number, same: (x: T) => boolean) {
  for (let j = i + dir; j >= 0 && j < list.length; j += dir) {
    if (same(list[j])) { [list[i], list[j]] = [list[j], list[i]]; return; }
  }
}

export type VideoRef = { c: number; v: number; video: Video };
export const videoRefs = (c: Content, test: (v: Video, cat: number) => boolean): VideoRef[] =>
  c.videos.flatMap((cat, ci) => cat.items.map((video, v) => ({ c: ci, v, video }))).filter((r) => test(r.video, r.c));

/** Range une vidéo : 's:<prestation>', 's:' ou 'c:<n° de rubrique perso>'. */
export function placeVideo(d: Content, at: { c: number; v: number }, w: string) {
  const v = d.videos[at.c].items[at.v];
  if (!w.startsWith('c:')) { setWhere(v, w); return; }
  setWhere(v, 'perso');
  const to = Number(w.slice(2));
  if (to === at.c || !d.videos[to]) return;
  d.videos[at.c].items.splice(at.v, 1);
  d.videos[to].items.push(v);
}

/** Rubrique où ranger une nouvelle vidéo pro : celle des vidéos de la même prestation, sinon une nouvelle. */
export function shelfFor(d: Content, service: string) {
  let i = d.videos.findIndex((c) => c.items.some((v) => isPro(v) && v.service === service));
  if (i < 0) i = d.videos.push({ category: d.services.items.find((s) => s.id === service)?.title ?? 'Vidéos', items: [] }) - 1;
  return i;
}

/** Adresse libre : « paris », puis « paris-2 ». */
export function freeSlug(taken: string[], title: string, fallback = 'page') {
  const base = slugify(title) || fallback;
  let s = base;
  for (let n = 2; taken.includes(s); n++) s = `${base}-${n}`;
  return s;
}

/* ---------- Vérifications ---------- */

/** Ce qui empêche de publier. */
export function validate(c: Content): string[] {
  const errs: string[] = [];
  const check = (list: { slug: string; title: string }[], label: string) => {
    const seen = new Set<string>();
    for (const x of list) {
      if (!x.slug || !/^[a-z0-9][a-z0-9-]*$/.test(x.slug)) errs.push(`${label} « ${x.title || 'sans titre'} » : son adresse est vide ou incorrecte.`);
      else if (seen.has(x.slug)) errs.push(`${label} « ${x.title} » : l'adresse « ${x.slug} » est déjà prise.`);
      seen.add(x.slug);
    }
  };
  check(c.galleries, 'Galerie');
  check(c.creations, 'Campagne');
  check(c.projects, 'Projet');
  if (!c.settings.name.trim()) errs.push('Réglages : ton nom est vide.');
  c.services.items.forEach((s) => { if (!s.title.trim()) errs.push('Prestations : une prestation n’a pas de titre.'); });
  return errs;
}

export type Issue = { id: string; title: string; text: string; to: string };

/** « À regarder » : rien de bloquant, mais utile. Le plus important d'abord. */
export function issues(c: Content): Issue[] {
  const list: Issue[] = [], add = (id: string, title: string, text: string, to: string) => list.push({ id, title, text, to });
  const known = new Set(pages(c).map((p) => p.path)), ids = new Set(c.services.items.map((s) => s.id));
  const dead = (l: string) => !!l && l.startsWith('/') && !known.has(l) && !known.has(l.replace(/\/$/, ''));

  c.home.opening.forEach((o) => { if (dead(o.link)) add(`lien-${o.title}`, `Ouverture « ${o.title} »`, 'Son lien mène vers une page qui n’existe plus.', 'accueil'); });
  c.projects.forEach((p, i) => { if (dead(p.moreLink)) add(`suite-${p.slug}`, `Projet « ${p.title} »`, 'Son bouton de fin mène vers une page qui n’existe plus.', `projet/${i}`); });
  if (!c.home.opening.some((o) => o.wide || o.tall)) add('ouverture', 'Pas de photo d’ouverture', 'Ton accueil commence sans image.', 'accueil');
  if (!c.settings.formspreeId) add('formspree', 'Formulaire non relié', 'Les demandes de devis ouvrent la messagerie du visiteur.', 'reglages');
  if (!c.legal.siret || !c.legal.address) add('legal', 'Mentions légales incomplètes', 'Le SIRET et l’adresse sont obligatoires.', 'reglages');
  c.galleries.forEach((g, i) => {
    if (!g.photos.length) add(`vide-${g.slug}`, `« ${g.title} » est vide`, 'Elle n’apparaît pas sur le site.', `galerie/${i}`);
    else if (isPro(g) && !ids.has(g.service ?? '')) add(`range-${g.slug}`, `« ${g.title} » n’est rangée nulle part`, 'Choisis sa prestation.', `galerie/${i}`);
  });
  const lost = videoRefs(c, (v) => isPro(v) && hasLink(v) && !ids.has(v.service ?? ''));
  if (lost.length) add('videos', plural(lost.length, 'vidéo sans prestation', 'vidéos sans prestation'), 'Elles sont dans « Autres travaux ».', 'prestations');
  const noLink = videoRefs(c, (v) => !hasLink(v));
  const noCover = videoRefs(c, (v) => !v.youtube && !!(v.instagram || v.file) && !v.cover);
  if (noCover.length) add('sans-couverture', plural(noCover.length, 'vidéo sans couverture', 'vidéos sans couverture'), noCover.map((x) => x.video.title || 'Sans titre').join(', '), isPro(noCover[0].video) ? 'prestations' : 'perso');
  if (noLink.length) add('sans-lien', plural(noLink.length, 'vidéo sans lien', 'vidéos sans lien'), noLink.map((r) => r.video.title).join(', '), isPro(noLink[0].video) ? 'prestations' : 'perso');
  if (!c.home.reviews.some((r) => r.text.trim())) add('avis', 'Aucun avis client', 'Demande-en un après ta prochaine prestation.', 'accueil');
  const mute = shownPhotos(c).filter((p) => !p.alt?.trim()).length;
  if (mute) add('alt', plural(mute, 'photo à décrire', 'photos à décrire'), 'Celles des bandes de couleur. Utile pour Google Images.', 'descriptions');
  return list;
}

/** Photos les plus visibles : l'ouverture, puis celles des bandes. */
export function shownPhotos(c: Content): Photo[] {
  const seen = new Set<string>();
  return [
    ...c.home.opening.flatMap((o) => [o.wide, o.tall]), c.about.photo,
    ...c.galleries.flatMap((g) => (g.preview?.length ? g.preview : g.photos.slice(0, 6))),
    ...c.projects.flatMap((p) => [p.cover]),
  ].filter((p): p is Photo => !!p && !seen.has(p.src) && !!seen.add(p.src));
}

/** Résumé de ce qui a changé depuis la dernière publication. */
export function changes(a: Content, b: Content): string[] {
  const out: string[] = [], same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const list = <T extends { slug: string; title: string }>(x: T[], y: T[], name: string, photos: (t: T) => Photo[]) => {
    for (const n of y) {
      const o = x.find((t) => t.slug === n.slug);
      if (!o) { out.push(`${name} « ${n.title} » : ajout`); continue; }
      if (same(o, n)) continue;
      const was = new Set(photos(o).map((p) => p.src)), is = new Set(photos(n).map((p) => p.src));
      const plus = [...is].filter((s) => !was.has(s)).length, less = [...was].filter((s) => !is.has(s)).length;
      const parts = [plus && plural(plus, 'photo ajoutée', 'photos ajoutées'), less && plural(less, 'photo retirée', 'photos retirées')].filter(Boolean);
      out.push(`${name} « ${n.title} » : ${parts.join(', ') || 'modification'}`);
    }
    for (const o of x) if (!y.some((t) => t.slug === o.slug)) out.push(`${name} « ${o.title} » : suppression`);
    if (x.length === y.length && !same(x.map((t) => t.slug), y.map((t) => t.slug)) && x.every((t) => y.some((n) => n.slug === t.slug))) out.push(`${name}s : nouvel ordre`);
  };
  if (!same(a.home, b.home)) out.push('Accueil');
  if (!same(a.services.items, b.services.items)) out.push('Prestations');
  list(a.galleries, b.galleries, 'Galerie', (g) => g.photos);
  if (!same(a.videos, b.videos)) out.push('Vidéos');
  list(a.projects, b.projects, 'Projet', (p) => p.sections.flatMap((s) => s.photos));
  list(a.creations, b.creations, 'Campagne', (p) => p.sections.flatMap((s) => s.photos));
  if (!same(a.clients, b.clients)) out.push('Logos clients');
  if (!same(a.about, b.about)) out.push('À propos');
  if (!same([a.services.steps, a.services.note], [b.services.steps, b.services.note])) out.push('Page Devis');
  if (!same(a.texts, b.texts)) out.push('Petites phrases des pages');
  if (!same([a.settings, a.legal, a.archive], [b.settings, b.legal, b.archive])) out.push('Réglages');
  return out;
}
