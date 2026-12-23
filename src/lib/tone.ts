// Teintes calculées à la construction du site.
import sharp from 'sharp';
import { join } from 'node:path';
import type { Photo } from './types';
import { hex } from './color';

type Look = { color: string; /** logo entièrement blanc sur fond transparent */ white: boolean };
const NONE: Look = { color: '#55585e', white: false };
const cache = new Map<string, Promise<Look>>();

async function read(file: string): Promise<Look> {
  const { data, info } = await sharp(file).resize(24, 24, { fit: 'fill' }).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, sum = 0, clear = 0, seen = 0, colored = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const a = data[i + 3] / 255;
    r += data[i] * a; g += data[i + 1] * a; b += data[i + 2] * a; sum += a;
    if (a < 0.9) clear++;
    if (a > 0.5) { seen++; if (Math.min(data[i], data[i + 1], data[i + 2]) < 225) colored++; }
  }
  return { color: clear > 12 || !sum ? 'transparent' : hex(r / sum, g / sum, b / sum), white: clear > 12 && colored < seen * 0.2 };
}
const look = (p: Pick<Photo, 'thumb'>) => {
  if (!p.thumb.startsWith('/')) return Promise.resolve(NONE);
  if (!cache.has(p.thumb)) cache.set(p.thumb, read(join(process.cwd(), 'public', decodeURIComponent(p.thumb))).catch(() => NONE));
  return cache.get(p.thumb)!;
};

/** Teinte moyenne : elle remplit la case en attendant l'image. « transparent » pour un logo détouré. thumb : fichier dans public/. */
export const tone = async (p: Pick<Photo, 'thumb'>) => (await look(p)).color;
export const isWhiteLogo = async (p: Pick<Photo, 'thumb'>) => (await look(p)).white;
