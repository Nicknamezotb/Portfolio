import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import { csp } from './src/lib/csp.mjs';

// URL finale : https://quentingirard.fr (domaine perso, fichier public/CNAME)
export default defineConfig({
  site: 'https://quentingirard.fr',
  base: '/',
  trailingSlash: 'ignore',
  integrations: [preact(), csp()],
  devToolbar: { enabled: false },
  // Anciennes adresses → nouvelles pages (aucun lien partagé ne doit casser)
  redirects: {
    // site d'avant décembre 2026 : tout est maintenant sur l'accueil, par prestation
    '/services': '/#prestations',
    '/photo': '/#prestations',
    '/video': '/#aftermovies',
    '/creations': '/perso/#campagnes',
    '/projets': '/perso/',
    // Adobe Portfolio
    '/projets-video-1': '/#aftermovies',
    '/work': '/#prestations',
    '/autres': '/perso/#campagnes',
    '/projet-mp': '/projets/machu-picchu/',
    '/machu-picchu': '/projets/machu-picchu/',
    '/soirees-afterworks-isep': '/photo/afterworks/',
    '/concert-isepband': '/photo/concert-isepband/',
    '/conference-macro-landi': '/photo/conference-marco-landi/',
    '/paris': '/photo/paris/',
    '/galerie-photos': '/photo/perou/',
    '/italie': '/photo/italie/',
    '/baiana': '/creations/baiana/',
    '/nevera': '/creations/nevera/',
    '/copie-de-nevera': '/creations/exalte/',
  },
});
