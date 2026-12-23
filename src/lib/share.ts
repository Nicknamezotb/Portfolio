// Images de partage (WhatsApp, Instagram, LinkedIn, Google) : une par page, 1200 × 630, produites à la construction du site.
import { content, galleries, previewOf, projectPhotos, ratio, trips } from './media';
import type { Photo } from './types';

/** La première photo en paysage, sinon la première. */
const best = (list: (Photo | null | undefined)[]) => { const l = list.filter((p): p is Photo => !!p); return l.find((p) => ratio(p) > 1.2) ?? l[0]; };

export function shareImages(): Record<string, Photo> {
  const out: Record<string, Photo | undefined> = {
    accueil: best(content.home.opening.map((o) => o.wide)) ?? best(galleries.flatMap((g) => previewOf(g))),
    perso: best(trips().flatMap((t) => t.photos)),
  };
  for (const g of galleries) out[`galerie-${g.slug}`] = best(previewOf(g));
  for (const p of content.projects) out[`projet-${p.slug}`] = p.cover ?? best(projectPhotos(p));
  return Object.fromEntries(Object.entries(out).filter(([, p]) => p && !p.src.endsWith('.svg'))) as Record<string, Photo>;
}
