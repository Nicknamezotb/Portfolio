// Structure de src/data/content.json — partagée par le site et le back-office.

/** crop : cadrage d'une photo utilisée en couverture/fond (point visible en %, zoom ≥ 1). Non destructif. */
export type Crop = { x: number; y: number; zoom: number };

export type Photo = { src: string; thumb: string; w: number; h: number; alt?: string; crop?: Crop };

export type Social = { label: string; url: string };

export type Video = {
  title: string;
  subtitle: string;
  credit: string;
  year: string;
  youtube: string;
  link: string;
  pro?: boolean;        // false = projet personnel (absent = prestation pro)
};

export type VideoCategory = { category: string; items: Video[] };

export type Gallery = {
  slug: string;
  title: string;
  context: string;
  place: string;
  year: string;
  description: string;  // texte affiché en haut de la galerie
  related: string;
  photos: Photo[];
  cover?: string;       // src de la photo de couverture choisie (sinon la 1re)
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
  pro?: boolean;
};

/** Une offre de la page « Services ». Exemple optionnel (offre pas encore réalisée = aucun exemple) :
 *  photo OU youtube (miniature de la vidéo) comme aperçu, link = page de l'exemple (ex. /photo/afterworks, /video#interviews). */
export type Service = { title: string; text: string; photo: Photo | null; youtube: string; link: string };

/** Étape de « Comment ça se passe » (page Services). */
export type Step = { title: string; text: string };

/** Client affiché dans « Ils m'ont fait confiance ». logo : image transparente, en couleurs.
 *  mono : logo affiché d'une seule teinte (couleur du texte), pour un logo blanc invisible sur fond clair. */
export type Client = { name: string; url: string; logo: Photo | null; mono?: boolean };

export type Slide = { photo: Photo | null; caption: string };
export type Stat = { value: string; label: string };
export type Review = { name: string; role: string; service: string; text: string };
export type Faq = { q: string; a: string };

export type Content = {
  settings: {
    name: string;
    role: string;
    email: string;
    formspreeId: string;
    socials: Social[];
    theme: { bg: string; text: string; accent: string };
    demoPhotos: boolean;
    zone: string;                  // zone d'intervention, affichée sur Services, Contact, À propos
    titleFont?: 'sans' | 'serif' | 'bebas'; // police des titres : celle du nom (défaut), serif élégante ou Bebas Neue
  };
  services: { intro: string; items: Service[]; steps: Step[]; note: string };
  clients: Client[];
  about: { title: string; text: string; photo: Photo | null };
  /** Mentions légales (obligatoires pour un entrepreneur individuel) */
  legal: { name: string; status: string; siret: string; address: string; host: string };
  home: {
    tagline: string;
    heroPhoto: Photo | null;
    heroCaption: string;           // petite légende sur la photo (ex. « Paris, 2025 »)
    heroSide: 'left' | 'right';    // côté du texte
    heroOpacity: number;           // opacité du voile derrière le texte, 0–100
    worksBg: Photo | null;          // photo floutée derrière la section « Travaux »
    cards: { photo: Photo | null; video: Photo | null; creations: Photo | null }; // plus affichées depuis 2026-12-08
    featured: string;
    /** Photos qui défilent en haut de l'accueil, chacune avec sa petite légende. Vide = heroPhoto seule. */
    heroSlides: Slide[];
    /** Bloc « Photographie » : texte + mosaïque de photos choisies */
    showcase: { text: string; photos: Photo[] };
    /** Bloc « Showreel » : une vidéo YouTube mise en avant */
    showreel: { youtube: string; title: string; text: string };
    /** Chiffres sous « À propos » (affichés seulement si value est rempli) */
    stats: Stat[];
    /** Avis clients (bloc masqué tant que la liste est vide) */
    reviews: Review[];
    faq: Faq[];
  };
  /** photo floutée en fond du haut des pages Photo, Vidéo, Créations et Contact */
  pageBgs: { photo: Photo | null; video: Photo | null; creations: Photo | null; contact: Photo | null };
  videos: VideoCategory[];
  galleries: Gallery[];
  creations: Creation[];
  projects: Project[];
};
