// Rangées de photos : toutes à la même hauteur, chacune dans son format, jusqu'au bord de l'écran.
// Plus l'écran est large, plus on montre de photos, sans qu'elles grossissent. Tout est calculé ici, à la
// construction du site, sous forme de règles CSS par largeur d'écran : rien ne bouge au chargement, et aucun script n'est requis.

const clamp = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

/** Mêmes mesures que styles/site.css (--g, --gap, colonne de texte des bandes). À changer aux deux endroits. */
export const gutter = (vw: number) => clamp(18, vw * 0.02, 34);
export const gap = (vw: number) => clamp(8, vw * 0.009, 14);
const textCol = (vw: number) => clamp(230, vw * 0.2, 340);
const colGap = (vw: number) => clamp(20, vw * 0.024, 44);

/** Hauteur visée d'une rangée. */
export const target = (vw: number) => clamp(190, vw * 0.172, 290);

const PHONE = 700, STACK = 900, MAX = 3840, STEP = 10;

const rowWidth = (vw: number, wide: boolean) => vw - 15 - 2 * gutter(vw) - (wide || vw <= STACK ? 0 : textCol(vw) + colGap(vw));

/** Nombre de photos qui donne la hauteur la plus proche de celle visée. */
export function fit(ratios: number[], width: number, g: number, height: number, min = 1) {
  let best = Infinity, n = min, sum = 0;
  ratios.forEach((r, i) => {
    sum += r;
    if (i + 1 < min) return;
    const d = Math.abs(Math.log((width - i * g) / sum / height));
    if (d < best) { best = d; n = i + 1; }
  });
  return Math.min(n, ratios.length);
}

export type RowOptions = {
  /** hauteur par rapport aux autres rangées */ scale?: number;
  /** rangée sans colonne de texte à gauche */ wide?: boolean;
  /** nombre minimum de photos sur ordinateur */ min?: number;
  /** nombre maximum de photos sur téléphone (la rangée se fait glisser) */ phone?: number;
  /** agrandissement maximal d'une rangée trop courte (1 = jamais plus haute que les autres) */ cap?: number;
};

type Plan = { counts: number[]; fill: number };

/** Découpe les largeurs d'écran en tranches où la rangée ne change pas, et écrit une règle par tranche. */
function byWidth(plan: (vw: number) => Plan, rules: (p: Plan) => string) {
  const css: string[] = [];
  let from = PHONE + 0.02, last = plan(PHONE + 1);
  const close = (to?: number) => css.push(`@media(min-width:${from}px)${to ? ` and (max-width:${to - 0.02}px)` : ''}{${rules(last)}}`);
  for (let vw = PHONE + STEP; vw <= MAX; vw += STEP) {
    const p = plan(vw);
    if (JSON.stringify(p) !== JSON.stringify(last)) { close(vw); from = vw; last = p; }
  }
  close();
  return css.join('');
}

/** Peu de photos sur un très grand écran : la rangée s'arrête avant le bord plutôt que de devenir énorme. */
const CAP = 1.5;
const filler = (sum: number, room: number, height: number, cap = CAP) => {
  const missing = room / (height * cap) - sum;
  return missing > 0.1 ? Math.ceil(missing * 4) / 4 : 0;
};
const rest = (id: string, fill: number) => (fill ? `#${id}::after{content:'';flex:${fill * 100} 1 0;margin-left:calc(-1*var(--gap))}` : '');

/**
 * Rangée de travaux (accueil). groups = formats des photos de chaque travail, de la plus forte à la moins forte.
 * On ajoute une photo à chaque travail, à tour de rôle, jusqu'à la bonne hauteur.
 */
export function worksCss(id: string, groups: number[][], { scale = 1, wide = false, min, phone, cap }: RowOptions = {}) {
  const order: [number, number][] = [];
  for (let k = 0; k < Math.max(...groups.map((g) => g.length)); k++) groups.forEach((g, i) => k < g.length && order.push([i, g[k]]));
  const sum = (i: number, n: number) => groups[i].slice(0, n).reduce((a, r) => a + r, 0);
  const plan = (vw: number): Plan => {
    const w = rowWidth(vw, wide), h = target(vw) * scale;
    const n = fit(order.map((o) => o[1]), w, gap(vw), h, min ?? groups.length);
    const counts = groups.map(() => 0);
    order.slice(0, n).forEach(([i]) => counts[i]++);
    return { counts, fill: filler(counts.reduce((a, k, i) => a + sum(i, k), 0), w - (n - 1) * gap(vw), h, cap) };
  };
  // la largeur de chaque travail suit la somme de ses formats : toutes les photos ont alors la même hauteur
  const rules = ({ counts, fill }: Plan) => counts.map((n, i) => {
    const box = `#${id}>:nth-child(${i + 1})`;
    return `${box}{flex:${(sum(i, n) * 100).toFixed(1)} 1 calc(${n - 1}*var(--gap))}` + (n < groups[i].length ? `${box} .ph:nth-child(n+${n + 1}){display:none}` : '');
  }).join('') + rest(id, fill);
  const keep = phone ?? (groups.length > 1 ? 3 : 4);
  const over = groups.map((g, i) => (g.length > keep ? `#${id}>:nth-child(${i + 1}) .ph:nth-child(n+${keep + 1}){display:none}` : '')).join('');
  return byWidth(plan, rules) + (over && `@media(max-width:${PHONE}px){${over}}`);
}

/** Rangée simple : une photo après l'autre. */
export function stripCss(id: string, ratios: number[], { scale = 1, wide = false, min = 1, phone = 6, cap }: RowOptions = {}) {
  const plan = (vw: number): Plan => {
    const w = rowWidth(vw, wide), h = target(vw) * scale, n = fit(ratios, w, gap(vw), h, min);
    return { counts: [n], fill: filler(ratios.slice(0, n).reduce((a, r) => a + r, 0), w - (n - 1) * gap(vw), h, cap) };
  };
  const hide = (n: number) => (n < ratios.length ? `#${id}>:nth-child(n+${n + 1}){display:none}` : '');
  return byWidth(plan, ({ counts, fill }) => hide(counts[0]) + rest(id, fill)) + (ratios.length > phone ? `@media(max-width:${PHONE}px){${hide(phone)}}` : '');
}

/** Au-delà de 3 travaux, une bande passe sur deux rangées : chacun garde assez de place. */
export const splitWorks = <T>(works: T[]): T[][] => {
  if (works.length <= 3) return works.length ? [works] : [];
  const lines = Math.ceil(works.length / 3), size = Math.ceil(works.length / lines);
  return Array.from({ length: lines }, (_, i) => works.slice(i * size, (i + 1) * size)).filter((l) => l.length);
};
