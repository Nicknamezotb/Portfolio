// Structure de src/data/content.json — partagée par le site et le back-office.
import type { Texts } from './texts';

/** crop : endroit de la photo à garder quand elle remplit l'écran (ouverture de l'accueil). Point en %, zoom ≥ 1. */
export type Crop = { x: number; y: number; zoom: number };

export type Photo = { src: string; thumb: string; w: number; h: number; alt?: string; crop?: Crop };

export type Social = { label: string; url: string };

export type Video = {
  title: string;
  subtitle: string;
  credit: string;
  year: string;
  youtube: string;
  instagram?: string;   // code d'un reel Instagram, à la place de youtube
  cover?: Photo | null; // couverture d'un reel, ajoutée à la main (Instagram n'en fournit pas)
  file?: string;        // vidéo hébergée sur le site (/media/….mp4) : lue sur place, sans Instagram
  link: string;
  pro?: boolean;        // false = projet personnel (absent = prestation pro)
  service?: string;     // id de la prestation dans laquelle la vidéo est montrée (accueil)
};

/** text et color : pour la bande de la page « Projets perso » */
export type VideoCategory = { category: string; text?: string; color?: string; items: Video[] };

export type Gallery = {
  slug: string;
  title: string;
  context: string;
  place: string;
  year: string;
  description: string;  // texte affiché en haut de la galerie
  related: string;      // page liée (ex. /projets/machu-picchu)
  photos: Photo[];
  preview?: Photo[];    // photos montrées dans la bande, de la plus forte à la moins forte (vide = choix automatique)
  service?: string;     // id de la prestation (galerie pro)
  color?: string;       // couleur de la bande et de la page (galerie perso ; une galerie pro prend celle de sa prestation)
  pro?: boolean;        // false = projet personnel (absent = prestation pro)
};

export type Section = { title: string; caption: string; photos: Photo[] };

export type Creation = {
  slug: string;
  title: string;
  org: string;
  year: string;
  work: string;
  text: string;
  sections: Section[];
  video: { title: string; credit: string; youtube: string };
  pro?: boolean;
};

/** Grand projet : un texte, un film et des photos (ex. le voyage au Pérou). */
export type Project = {
  slug: string;
  title: string;
  kicker: string;
  date: string;
  place: string;
  intro: string;
  youtube: string;
  cover: Photo | null;
  sections: Section[];
  moreLabel: string;
  moreLink: string;
  color?: string;
  service?: string;
  pro?: boolean;
};

/** Une prestation = une bande de couleur sur l'accueil.
 *  id : ne change jamais (adresse /#interviews, et lien avec les galeries et vidéos). short : nom court du sommaire et du formulaire. */
export type Service = { id: string; title: string; short: string; text: string; color: string };

/** Étape de « Comment ça se passe » (page Devis). */
export type Step = { title: string; text: string };

/** Client affiché dans « Ils m'ont fait confiance ». logo : image transparente, en couleurs.
 *  mono : logo affiché en noir, pour un logo blanc invisible sur fond clair. */
export type Client = { name: string; url: string; logo: Photo | null; mono?: boolean };

/** Une série de l'ouverture de l'accueil : photo en largeur (ordinateur) et en hauteur (téléphone). */
export type Opening = { title: string; link: string; color: string; wide: Photo | null; tall: Photo | null };

export type Stat = { value: string; label: string };
export type Review = { name: string; role: string; service: string; text: string };
export type Faq = { q: string; a: string };

export type Content = {
  settings: {
    name: string;
    email: string;
    formspreeId: string;
    socials: Social[];
    theme: { bg: string; text: string; accent: string };
    titleFont?: 'sans' | 'serif' | 'bebas'; // police des titres : Archivo (défaut), serif élégante ou Bebas Neue
  };
  /** Petites phrases des pages (lib/texts.ts) ; vide = phrase d'origine */
  texts?: Texts;
  services: { items: Service[]; steps: Step[]; note: string };
  clients: Client[];
  about: { title: string; text: string; photo: Photo | null };
  /** Mentions légales (obligatoires pour un entrepreneur individuel) */
  legal: { name: string; status: string; siret: string; address: string; host: string };
  home: {
    kicker: string;                // au-dessus du nom, dans l'ouverture
    tagline: string;               // description pour Google et les partages
    opening: Opening[];
    intro: string;                 // « qui je suis », sous l'ouverture
    featured: string;              // slug de la galerie montrée en premier sur « Projets perso »
    /** Chiffres (affichés seulement si value est rempli) */
    stats: Stat[];
    /** Avis clients : service = id de la prestation (bande de l’accueil), vide = sous la présentation */
    reviews: Review[];
    /** Questions fréquentes de la page Devis */
    faq: Faq[];
  };
  videos: VideoCategory[];
  galleries: Gallery[];
  creations: Creation[];
  projects: Project[];
  /** Photos gardées dans la bibliothèque sans être affichées */
  archive?: Photo[];
};
