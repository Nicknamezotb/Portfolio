// Passage continu d'une taille de galerie à sa voisine (modèle : IsepLife, façon Google Photos). Que du calcul, rien de la page.
// Une case garde sa place : même rangée (comptée depuis celle du point fixe), même rang dans la rangée. Elle change de taille et
// de format, et sa photo laisse place en fondu à celle de l'autre taille. Une case en trop sort par la droite de l'écran ; avant
// le début ou après la fin de la galerie, ou dans le vide de la dernière rangée, elle s'efface sur place.
import type { Row } from './grid-layout';

/** Une taille posée autour du point fixe. y : haut de la rangée repère ; top, bottom : haut et bas de toute la galerie */
export type Level = { rows: Row[]; gap: number; w: number; heights: number[]; anchor: number; y: number; top: number; bottom: number };
export type Box = { x: number; y: number; w: number; h: number };
/** a, b : la case à la grande et à la petite taille ; pa, pb : la photo qu'elle y montre (-1 : la case n'existe pas de ce côté) */
export type Slot = { a: Box; b: Box; pa: number; pb: number; slides: boolean };

/** Pose une taille : la rangée de la photo repère passe par le point fixe « at », à « part » de sa hauteur (0 : haut, 1 : bas). */
export function place(rows: Row[], w: number, gap: number, ratios: number[], width: number, photo: number, part: number, at: number): Level {
  const heights = rows.map((r) => Math.max(0, width - gap * (r.list.length - (r.rest ? 0 : 1))) / (r.list.reduce((s, i) => s + ratios[i], 0) + r.rest));
  const anchor = Math.max(0, rows.findIndex((r) => r.list.includes(photo)));
  const y = at - heights[anchor] * part;
  let top = y, bottom = y - gap;
  for (let k = 0; k < anchor; k++) top -= heights[k] + gap;
  for (let k = anchor; k < rows.length; k++) bottom += heights[k] + gap;
  return { rows, gap, w, heights, anchor, y, top, bottom };
}

/** Rangée posée. ghost : absente de cette taille, recopiée de l'autre pour donner une place à ses cases */
type Line = { y: number; h: number; list: number[]; ghost: boolean };

/**
 * Les cases entre deux tailles voisines (A la plus grande), pour la bande visible de « from » à « to ».
 * width : largeur de la galerie ; edge : marge jusqu'au bord de l'écran, à droite.
 */
export function passage(A: Level, B: Level, ratios: number[], width: number, edge: number, from: number, to: number): Slot[] {
  // Rangées qui touchent la bande, comptées depuis la rangée repère
  const span = ({ rows, heights, anchor, y, gap }: Level) => {
    let first = anchor, last = anchor;
    for (let t = y; first > 0 && t - gap > from; ) t -= heights[--first] + gap;
    for (let t = y + heights[anchor] + gap; last + 1 < rows.length && t < to; ) t += heights[++last] + gap;
    return [first - anchor, last - anchor];
  };
  const [a0, a1] = span(A), [b0, b1] = span(B), first = Math.min(a0, b0), count = Math.max(a1, b1) - first + 1;

  const lines = ({ rows, heights, anchor, y, gap }: Level) => {
    const out: (Line | undefined)[] = new Array(count).fill(undefined);
    const put = (k: number, t: number) => { out[k - first] = { y: t, h: heights[anchor + k], list: rows[anchor + k].list, ghost: false }; };
    for (let k = 0, t = y; k - first < count && anchor + k < rows.length; k++) { put(k, t); t += heights[anchor + k] + gap; }
    for (let k = -1, t = y; k >= first && anchor + k >= 0; k--) { t -= heights[anchor + k] + gap; put(k, t); }
    return out;
  };
  const fill = (own: (Line | undefined)[], other: (Line | undefined)[], scale: number, gap: number) => {
    const out = [...own];
    for (let i = 1; i < count; i++) {
      const p = out[i - 1], o = other[i];
      if (!out[i] && p && o) out[i] = { ...o, y: p.y + p.h + gap, h: o.h * scale, ghost: true };
    }
    for (let i = count - 2; i >= 0; i--) {
      const p = out[i + 1], o = other[i];
      if (!out[i] && p && o) out[i] = { ...o, y: p.y - gap - o.h * scale, h: o.h * scale, ghost: true };
    }
    return out;
  };
  const la = lines(A), lb = lines(B), fa = fill(la, lb, B.w / A.w, A.gap), fb = fill(lb, la, A.w / B.w, B.gap);

  const slots: Slot[] = [];
  for (let i = 0; i < count; i++) {
    const s = fa[i], e = fb[i];
    if (!s || !e) continue;
    let xa = 0, xb = 0;
    for (let c = 0; c < Math.max(s.list.length, e.list.length); c++) {
      // Case absente d'un côté : à la suite de sa rangée, au format de la photo de l'autre côté
      const ra = ratios[s.list[c] ?? e.list[c]], rb = ratios[e.list[c] ?? s.list[c]];
      const a = { x: xa, y: s.y, w: ra * s.h, h: s.h }, b = { x: xb, y: e.y, w: rb * e.h, h: e.h };
      xa += a.w + A.gap; xb += b.w + B.gap;
      const pa = s.ghost ? -1 : s.list[c] ?? -1, pb = e.ghost ? -1 : e.list[c] ?? -1;
      if (pa < 0 && pb < 0) continue;
      // Rangée pleine de l'autre côté : la case sort par la droite, jusqu'au-delà du bord de l'écran
      const out = pa < 0 ? !s.ghost && a.x > width - 1 : pb < 0 && !e.ghost && b.x > width - 1;
      if (out) (pa < 0 ? a : b).x += edge;
      slots.push({ a, b, pa, pb, slides: out });
    }
  }
  return slots;
}
