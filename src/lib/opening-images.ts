import { content, url } from './media';
import type { Photo } from './types';

const WIDTHS = { wide: [960, 1440], tall: [640, 960] };
const id = (p: Photo) => p.src.split('/').pop()!.replace(/\.\w+$/, '');
const widths = (p: Photo, side: 'wide' | 'tall') => WIDTHS[side].filter((w) => w < p.w);

export const openings = (content.home.opening ?? []).filter((o) => o.wide || o.tall);

/** Toutes les tailles à produire (pages/i/[name].webp.ts). */
export const openingSizes = () => {
  const all = openings.flatMap((o) => (['wide', 'tall'] as const).flatMap((side) => { const p = o[side] ?? o.wide ?? o.tall!; return widths(p, side).map((width) => ({ name: `${id(p)}-${width}`, file: p.src, width })); }));
  return [...new Map(all.map((x) => [x.name, x])).values()];
};
export const openingSet = (p: Photo, side: 'wide' | 'tall') =>
  [...widths(p, side).map((w) => `${url(`/i/${id(p)}-${w}.webp`)} ${w}w`), `${url(p.src)} ${p.w}w`].join(', ');

/** Endroit de la photo à garder quand l'écran n'a pas le même format. */
export const focus = (p: Photo) => `${p.crop?.x ?? 50}% ${p.crop?.y ?? 50}%`;
