// Petits raccourcis partagés par les scripts du site.
export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
/** Réglage « réduire les animations » de l'appareil */
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => innerWidth <= 700;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Le menu ne réagit pas au défilement pendant ce délai (défilement déclenché par la page elle-même). */
export const nav = { hush: 0, draw: () => {} };
