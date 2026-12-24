import data from '../data/content.json';
import type { Content, Creation, Gallery, Photo, Project, Service, Video } from './types';
import { inkOn } from './color';
import { TEXTS } from './texts';

export const content = data as Content;
export type { Photo };

/** Petites phrases des pages : celles du back-office, sinon celles d'origine. */
export const texts = Object.fromEntries(Object.entries(TEXTS).map(([k, v]) => [k, content.texts?.[k as keyof typeof TEXTS]?.trim() || v])) as typeof TEXTS;

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Préfixe un chemin interne avec la base du site (/ avec le domaine perso).
 *  Une page finit toujours par « / » (/perso/) : c'est sa vraie adresse sur GitHub Pages, sans détour pour Google. */
export const url = (path: string) =>
  !path || /^(https?:|mailto:|#)/.test(path) ? path : `${base}${path.startsWith('/') ? path : '/' + path}`.replace(/^([^?#]*\/[^./?#]+)(?=[?#]|$)/, '$1/');

export const ratio = (p: { w: number; h: number }) => (p.w && p.h ? +(p.w / p.h).toFixed(4) : 1.5);

/** Prestation pro (par défaut) ou projet personnel (pro: false). */
export const isPro = (x: { pro?: boolean }) => x.pro !== false;

/** Adresse courte lisible (« Événements d'entreprise » → evenements-d-entreprise). */
export const anchor = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Paragraphes d'un texte (séparés par une ligne vide). */
export const paragraphs = (text: string) => (text ?? '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

/** Espace insécable avant : ; ? ! et dans les grands nombres : la ponctuation ne passe jamais seule à la ligne. */
export const typo = (s: string) => (s ?? '').replace(/ ([:?!;»])/g, '\u00a0$1').replace(/(\d) (?=\d{3})/g, '$1\u00a0').replace(/« /g, '«\u00a0');

/** Texte enrichi minimal : **mot** → gras. Le reste est échappé (aucun HTML injecté). */
export function rich(text: string) {
  const esc = typo(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
export const plain = (text: string) => (text ?? '').replace(/\*\*/g, '');

/** Description d'une photo pour les lecteurs d'écran et Google : la sienne, sinon celle de sa série. */
export const altOf = (p: Photo, name: string, i: number) => p.alt?.trim() || `${name}, photo ${i + 1}`;

// ---------- Galeries ----------

export const PAPER = content.settings.theme.bg;
export const SAND = '#d9b88c';

/** Galeries affichables : au moins une photo. */
export const galleries = content.galleries.filter((g) => g.photos.length);

/** Photos d'une bande : celles choisies dans le back-office, sinon un choix réparti dans la galerie. */
export function previewOf(g: Pick<Gallery, 'photos' | 'preview'>, max = 12): Photo[] {
  if (g.preview?.length) return g.preview.slice(0, max);
  const n = Math.min(max, g.photos.length), step = g.photos.length / n;
  return Array.from({ length: n }, (_, i) => g.photos[Math.floor(i * step)]);
}

export const count = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;

/** Projet lié à une galerie (ex. la galerie Pérou et le Projet Machu Picchu). */
export const projectOf = (g: Gallery) => content.projects.find((p) => g.related === `/projets/${p.slug}`);
export const galleryOf = (p: Project) => galleries.find((g) => g.related === `/projets/${p.slug}`);

// ---------- Prestations ----------

export type Work =
  | { kind: 'gallery'; title: string; meta: string; href: string; photos: Photo[] }
  | { kind: 'video'; title: string; meta: string; href: string; video: Video };

export const services = content.services.items;
const known = new Set(services.map((s) => s.id));

const galleryWork = (g: Gallery): Work => ({ kind: 'gallery', title: g.title, meta: count(g.photos.length, 'photo'), href: `/photo/${g.slug}`, photos: previewOf(g) });
const videoWork = (v: Video): Work => ({ kind: 'video', title: v.title, meta: '', href: filmUrl(v), video: v });
const projectWork = (p: Project): Work => ({ kind: 'gallery', title: p.title, meta: p.date, href: `/projets/${p.slug}`, photos: projectPhotos(p) });
const creationWork = (c: Creation): Work => ({ kind: 'gallery', title: c.title, meta: c.org, href: `/creations/${c.slug}`, photos: c.sections.flatMap((s) => s.photos).slice(0, 4) });

/** Ce qui a été fait pour une prestation : galeries, grands projets, puis vidéos. */
export const worksOf = (id: string): Work[] => [
  ...galleries.filter((g) => isPro(g) && g.service === id).map(galleryWork),
  ...content.projects.filter((p) => isPro(p) && p.service === id).map(projectWork).filter((w) => w.kind === 'gallery' && w.photos.length),
  ...content.videos.flatMap((c) => c.items).filter((v) => isPro(v) && hasFilm(v) && v.service === id).map(videoWork),
];

/** Travaux pro rangés dans aucune prestation : montrés à part, pour que rien ne disparaisse du site. */
export const looseWorks = (): Work[] => [
  ...galleries.filter((g) => isPro(g) && !known.has(g.service ?? '')).map(galleryWork),
  ...content.projects.filter((p) => isPro(p) && !known.has(p.service ?? '')).map(projectWork),
  ...content.creations.filter(isPro).map(creationWork),
  ...content.videos.flatMap((c) => c.items).filter((v) => isPro(v) && hasFilm(v) && !known.has(v.service ?? '')).map(videoWork),
].filter((w) => w.kind === 'video' || w.photos.length);

export const serviceOf = (x: { service?: string }): Service | undefined => services.find((s) => s.id === x.service);

/** Couleur de la page d'une galerie : celle de sa prestation, ou la sienne si c'est un voyage. */
export const colorOf = (x: { pro?: boolean; service?: string; color?: string }) => (isPro(x) ? serviceOf(x)?.color : x.color) || (isPro(x) ? '#d8dadc' : SAND);

// ---------- Projets perso ----------

export const projectPhotos = (p: Project): Photo[] => {
  const g = galleryOf(p);
  if (g?.preview?.length) return g.preview;
  return [...(p.cover ? [p.cover] : []), ...p.sections.flatMap((s) => s.photos)].slice(0, 12);
};

export type Trip = { slug: string; title: string; meta: string; text: string; color: string; href: string; photos: Photo[]; film: boolean };

/** Une bande par voyage : la galerie, ou le grand projet auquel elle est liée. La première est celle mise en avant. */
export function trips(): Trip[] {
  const list: Trip[] = galleries.filter((g) => !isPro(g)).map((g) => {
    const p = projectOf(g);
    return {
      slug: g.slug, title: g.title, text: g.description, color: colorOf(g), photos: previewOf(g),
      meta: [count(g.photos.length, 'photo'), g.year].filter(Boolean).join(', '),
      href: p ? `/projets/${p.slug}` : `/photo/${g.slug}`, film: !!p?.youtube,
    };
  });
  for (const p of content.projects.filter((x) => !isPro(x) && !galleryOf(x))) {
    const photos = projectPhotos(p);
    if (photos.length) list.push({ slug: p.slug, title: p.title, text: plain(paragraphs(p.intro)[0] ?? ''), color: p.color || SAND, photos, meta: p.date, href: `/projets/${p.slug}`, film: !!p.youtube });
  }
  const i = list.findIndex((t) => t.slug === content.home.featured);
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
}

/** Vidéos perso par catégorie. Un clip déjà présent sur la page d'une campagne n'est pas répété. */
export function personalFilms() {
  const inCreation = new Set(content.creations.map((c) => c.video?.youtube).filter(Boolean));
  return content.videos
    .map((c) => ({ ...c, items: c.items.filter((v) => !isPro(v) && hasFilm(v) && !(v.youtube && inCreation.has(v.youtube))) }))
    .filter((c) => c.items.length);
}

// ---------- Vidéos ----------

export const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** Une vidéo vient de YouTube, d'Instagram ou d'un fichier hébergé sur le site. */
export const hasFilm = (v: Video) => !!(v.youtube || v.instagram || v.file);
export const filmUrl = (v: Video) => (v.youtube ? watch(v.youtube) : v.instagram ? `https://www.instagram.com/reel/${v.instagram}/` : url(v.file!));
/** Format de la vignette : 16/9 pour YouTube ; sinon celui de la couverture (9/16 sans couverture). */
export const filmRatio = (v: Video) => (v.youtube ? 1.778 : v.cover ? ratio(v.cover) : 0.5625);

/** Miniature YouTube. La grande n'existe pas pour toutes les vidéos : on vérifie à la construction du site. */
const thumbs = new Map<string, Promise<string>>();
export function ytThumb(id: string): Promise<string> {
  const big = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, small = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  if (!thumbs.has(id)) {
    thumbs.set(id, fetch(big, { method: 'HEAD', signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? big : small)).catch(() => small));
  }
  return thumbs.get(id)!;
}

export { inkOn };
