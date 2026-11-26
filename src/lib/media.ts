import data from '../data/content.json';
import type { Content, Photo } from './types';

export const content = data as Content;
export type { Photo };

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Préfixe un chemin interne avec la base du site (/ avec le domaine perso). */
export const url = (path: string) =>
  !path || /^(https?:|mailto:|#)/.test(path) ? path : `${base}${path.startsWith('/') ? path : '/' + path}`;

const resolve = (p: Photo): Photo => ({ ...p, src: url(p.src), thumb: url(p.thumb) });

// Ratios variés pour que les photos de démo ressemblent à une vraie planche
const RATIOS: [number, number][] = [[3, 2], [2, 3], [3, 2], [4, 5], [16, 9], [3, 2], [2, 3], [1, 1]];

/** Photos de démonstration (picsum.photos), stables pour une même graine. */
export function demoPhotos(seed: string, count: number, offset = 0): Photo[] {
  return Array.from({ length: count }, (_, k) => {
    const i = k + offset;
    const [rw, rh] = RATIOS[i % RATIOS.length];
    const w = rw * 600, h = rh * 600;
    const s = encodeURIComponent(`${seed}-${i}`);
    return {
      src: `https://picsum.photos/seed/${s}/${w}/${h}`,
      thumb: `https://picsum.photos/seed/${s}/${Math.round(w / 2)}/${Math.round(h / 2)}`,
      w, h, alt: 'Photo de démonstration',
    };
  });
}

/** Photos réelles d'une liste ; si elle est vide et que la démo est activée, des photos de démo. */
export function photos(list: Photo[] | undefined, seed: string, demoCount = 12): Photo[] {
  if (list?.length) return list.map(resolve);
  return content.settings.demoPhotos ? demoPhotos(seed, demoCount) : [];
}

/** Une seule image de couverture (vignette), éventuellement recadrée en paysage pour la démo. */
export function cover(list: Photo[] | undefined, seed: string): Photo | null {
  if (list?.length) return resolve(list[0]);
  if (!content.settings.demoPhotos) return null;
  const s = encodeURIComponent(`${seed}-cover`);
  return { src: `https://picsum.photos/seed/${s}/1800/1200`, thumb: `https://picsum.photos/seed/${s}/1200/800`, w: 1200, h: 800 };
}

/** Photo de couverture choisie pour une galerie (sinon la 1re). */
export const galleryCover = (g: { photos: Photo[]; cover?: string; slug: string }) =>
  cover([g.photos.find((p) => p.src === g.cover) ?? g.photos[0]].filter(Boolean), g.slug);

export const single = (p: Photo | null) => (p ? resolve(p) : null);

// maxresdefault : 16/9 sans bandes noires (hqdefault est en 4/3 avec bandes)
export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

/** Style CSS du cadrage choisi dans l'admin (pour les images en object-fit: cover). Utilise la propriété scale, compatible avec les transform de parallaxe. */
export function cropStyle(p?: { crop?: { x: number; y: number; zoom: number } } | null) {
  const c = p?.crop;
  if (!c) return undefined;
  return `object-position:${c.x}% ${c.y}%;transform-origin:${c.x}% ${c.y}%;scale:${c.zoom}`;
}

/** Prestation pro (par défaut) ou projet personnel (pro: false). */
export const isPro = (x: { pro?: boolean }) => x.pro !== false;

/** Ancre d'URL lisible (« Événements d'entreprise » → evenements-d-entreprise). */
export const anchor = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Vidéos d'un côté (pro ou perso), en gardant les catégories non vides. */
export const videosBy = (pro: boolean) =>
  content.videos.map((c) => ({ ...c, items: c.items.filter((v) => isPro(v) === pro) })).filter((c) => c.items.length);

/** Y a-t-il des projets personnels à montrer ? */
export const hasPerso = () =>
  content.galleries.some((g) => !isPro(g) && g.photos.length) || content.videos.some((c) => c.items.some((v) => !isPro(v))) ||
  content.creations.some((x) => !isPro(x)) || content.projects.some((p) => !isPro(p));

/** Paragraphes d'un texte (séparés par une ligne vide). */
export const paragraphs = (text: string) => (text ?? '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

/** Texte enrichi minimal : **mot** → gras. Le reste est échappé (aucun HTML injecté). */
export function rich(text: string) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
