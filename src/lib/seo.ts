// Fiches lues par Google et les IA (données structurées schema.org). Invisibles sur les pages.
// Règle : uniquement des faits déjà écrits sur le site ou dans le back-office. Rien d'inventé, aucun avis fictif.
import { altOf, content, plain, serviceOf, services, url, watch } from './media';
import type { Gallery, Photo } from './types';
import dates from '../data/videos.json';

const { settings, home, legal, about } = content;
const SITE = import.meta.env.SITE;
const abs = (path: string) => new URL(url(path), SITE).href;
export const PERSON = `${abs('/')}#quentin`, BUSINESS = `${abs('/')}#entreprise`, WEBSITE = `${abs('/')}#site`;

/** Texte court pour Google : coupé à la fin d'un mot, jamais au milieu. */
export function clip(text: string, max = 160) {
  const t = plain(text).replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:.]+$/, '')}…`;
}

const address = legal.address.match(/^(.*?),\s*(\d{5})\s+(.+)$/);
const place = address
  ? { '@type': 'PostalAddress', streetAddress: address[1], postalCode: address[2], addressLocality: address[3], addressCountry: 'FR' }
  : { '@type': 'PostalAddress', addressLocality: 'Paris', addressCountry: 'FR' };

/** Qui est Quentin, son entreprise et le site : sur toutes les pages, pour qu'on ne le confonde pas avec un homonyme. */
export const identity = (): object[] => [
  {
    '@type': 'Person', '@id': PERSON, name: settings.name, url: abs('/'), mainEntityOfPage: abs('/a-propos'),
    jobTitle: 'Photographe et vidéaste', description: home.tagline,
    ...(about.photo ? { image: abs(about.photo.src) } : {}),
    address: { '@type': 'PostalAddress', addressLocality: 'Paris', addressCountry: 'FR' },
    worksFor: { '@id': BUSINESS },
    knowsAbout: services.map((s) => s.title),
    sameAs: settings.socials.map((s) => s.url),
  },
  {
    '@type': 'ProfessionalService', '@id': BUSINESS, name: `${settings.name}, photographe et vidéaste`, url: abs('/'),
    description: home.tagline, slogan: home.kicker, founder: { '@id': PERSON },
    image: abs('/og/accueil.jpg'), logo: abs('/icon-512.png'), priceRange: 'Sur devis', address: place,
    areaServed: [{ '@type': 'City', name: 'Paris' }, { '@type': 'Country', name: 'France' }],
    sameAs: settings.socials.map((s) => s.url),
    contactPoint: { '@type': 'ContactPoint', contactType: 'Demande de devis', url: abs('/contact'), availableLanguage: 'fr' },
    hasOfferCatalog: {
      '@type': 'OfferCatalog', name: 'Prestations',
      itemListElement: services.map((s) => ({ '@type': 'Offer', url: abs(`/#${s.id}`), itemOffered: { '@type': 'Service', name: s.title, description: s.text, areaServed: 'France', provider: { '@id': BUSINESS } } })),
    },
  },
  { '@type': 'WebSite', '@id': WEBSITE, name: settings.name, url: abs('/'), inLanguage: 'fr-FR', publisher: { '@id': PERSON } },
];

export const crumbs = (...list: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Accueil', '/'] as [string, string], ...list].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })),
});

const image = (p: Photo, name: string, i: number) => ({
  '@type': 'ImageObject', contentUrl: abs(p.src), thumbnailUrl: abs(p.thumb), width: p.w, height: p.h, caption: altOf(p, name, i),
  creator: { '@id': PERSON }, creditText: settings.name, copyrightNotice: settings.name, acquireLicensePage: abs('/contact'), license: abs('/mentions-legales'),
});

/** Une galerie : les 30 premières photos suffisent, les autres sont dans le plan du site. */
export const galleryData = (g: Gallery) => ({
  '@type': 'ImageGallery', name: g.title, url: abs(`/photo/${g.slug}`), description: clip(g.description || g.context || g.title, 300), inLanguage: 'fr-FR',
  author: { '@id': PERSON }, isPartOf: { '@id': WEBSITE },
  ...(g.year ? { copyrightYear: g.year } : {}), ...(g.place ? { contentLocation: { '@type': 'Place', name: g.place } } : {}),
  ...(serviceOf(g) ? { about: { '@type': 'Service', name: serviceOf(g)!.title, provider: { '@id': BUSINESS } } } : {}),
  image: g.photos.slice(0, 30).map((p, i) => image(p, g.title, i)),
});

/** Une vidéo YouTube. Sans date connue (data/videos.json), Google la refuse : on ne la déclare pas. */
export function videoData(v: { youtube: string; title: string; info?: string }) {
  const d = (dates as Record<string, { date: string; seconds: number }>)[v.youtube];
  return d ? [{
    '@type': 'VideoObject', name: v.title, description: v.info || v.title, uploadDate: d.date, duration: `PT${Math.floor(d.seconds / 60)}M${d.seconds % 60}S`,
    thumbnailUrl: `https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg`, url: watch(v.youtube), embedUrl: `https://www.youtube.com/embed/${v.youtube}`,
    contributor: { '@id': PERSON },
  }] : [];
}

export const faqData = () => {
  const faq = home.faq.filter((f) => f.q.trim() && f.a.trim());
  return faq.length ? [{ '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plain(f.a) } })) }] : [];
};

export { abs };
