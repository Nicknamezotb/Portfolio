import type { APIRoute } from 'astro';
import { content, galleries, url } from '../lib/media';

export const GET: APIRoute = ({ site }) => {
  const pages = ['/', '/perso', '/a-propos', '/contact', ...galleries.map((g) => `/photo/${g.slug}`), ...content.projects.map((p) => `/projets/${p.slug}`), ...content.creations.map((c) => `/creations/${c.slug}`), '/mentions-legales'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${new URL(url(p), site).href}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
