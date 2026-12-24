import type { APIRoute } from 'astro';
import { content, galleries } from '../lib/media';
import { abs } from '../lib/seo';
import type { Photo } from '../lib/types';

/** Plan du site pour Google et Bing : chaque page et ses photos (Google Images). Adresses finales, avec « / » à la fin. */
export const GET: APIRoute = () => {
  const pages: [string, Photo[]][] = [
    ['/', []], ['/a-propos', content.about.photo ? [content.about.photo] : []], ['/contact', []], ['/perso', []],
    ...galleries.map((g): [string, Photo[]] => [`/photo/${g.slug}`, g.photos]),
    ...content.projects.map((p): [string, Photo[]] => [`/projets/${p.slug}`, [...(p.cover ? [p.cover] : []), ...p.sections.flatMap((s) => s.photos)]]),
    ...content.creations.map((c): [string, Photo[]] => [`/creations/${c.slug}`, c.sections.flatMap((s) => s.photos)]),
    ['/mentions-legales', []],
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${pages.map(([p, photos]) =>
    `  <url><loc>${abs(p)}</loc>${[...new Set(photos.map((x) => x.src))].map((s) => `<image:image><image:loc>${abs(s)}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
