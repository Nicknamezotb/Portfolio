// Petites phrases des pages, modifiables dans le back-office (rubrique où elles s'affichent). Vide = texte ci-dessous.
export const TEXTS = {
  footerAsk: 'Un projet à photographier ou à filmer ?',
  footerLine: 'Photographe et vidéaste à Paris, partout en France.',
  persoHome: 'Voyages, documentaires, campagnes étudiantes.',
  perso: 'Mes voyages, mes documentaires et mes campagnes étudiantes. Ici, rien n’est une commande.',
  campaigns: 'Logos, chansons et clips, à l’ISEP',
  aboutPro: 'Vos événements, vos équipes, vos produits.',
  aboutPerso: 'Mes voyages et mes documentaires.',
  devis: 'La date, le lieu et votre besoin suffisent pour commencer.',
};
export type Texts = Partial<Record<keyof typeof TEXTS, string>>;
