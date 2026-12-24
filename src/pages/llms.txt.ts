// Résumé du site en texte simple, pour les IA (convention llms.txt). Produit à partir du contenu : toujours à jour, rien d'inventé.
import type { APIRoute } from 'astro';
import { content, galleries, paragraphs, personalFilms, plain, services, trips, watch, worksOf } from '../lib/media';
import { abs, clip } from '../lib/seo';

export const GET: APIRoute = () => {
  const { settings, home, clients, about } = content;
  const note = (slug: string) => { const g = galleries.find((x) => x.slug === slug); return g ? clip(g.description || g.context, 300) : ''; };
  const faq = home.faq.filter((f) => f.q.trim() && f.a.trim()), stats = home.stats.filter((s) => s.value.trim());
  const text = [
    `# ${settings.name}, photographe et vidéaste à Paris`,
    `> ${home.tagline}`,
    ...paragraphs(plain(about.text)),
    [`- Site : ${abs('/')}`, `- Demander un devis : ${abs('/contact')}`, '- Zone : Paris, déplacements partout en France', `- Tarifs : ${content.services.note}`,
      ...(stats.length ? [`- En chiffres : ${stats.map((s) => `${s.value} ${s.label}`).join(', ')}`] : []),
      ...(clients.length ? [`- Clients : ${clients.map((c) => c.name).join(', ')}`] : []),
      ...settings.socials.map((s) => `- ${s.label} : ${s.url}`)].join('\n'),
    '## Prestations',
    ...services.map((s) => [`### ${s.title}`, s.text, ...worksOf(s.id).map((w) => w.kind === 'video'
      ? `- [${w.title}](${watch(w.video.youtube)}) : vidéo. ${[w.video.subtitle, w.video.credit].filter(Boolean).join('. ')}`
      : `- [${w.title}](${abs(w.href)}) : ${w.meta}. ${note(w.href.split('/').pop()!)}`)].join('\n').replace(/[ :.]+$/gm, (m) => (m.includes('.') ? '.' : ''))),
    ...(faq.length ? ['## Questions fréquentes', ...faq.map((f) => `### ${f.q}\n${plain(f.a)}`)] : []),
    '## Projets personnels',
    [...trips().map((t) => `- [${t.title}](${abs(t.href)}) : ${t.meta}`), ...personalFilms().flatMap((c) => c.items).map((v) => `- [${v.title}](${watch(v.youtube)}) : ${[v.subtitle, v.credit].filter(Boolean).join(', ')}`)].join('\n'),
  ].join('\n\n');
  return new Response(`${text}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
