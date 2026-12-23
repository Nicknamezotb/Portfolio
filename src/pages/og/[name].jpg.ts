import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { join } from 'node:path';
import { shareImages } from '../../lib/share';

export const getStaticPaths = () => Object.entries(shareImages()).map(([name, photo]) => ({ params: { name }, props: { photo } }));

export const GET: APIRoute = async ({ props }) => {
  const out = await sharp(join(process.cwd(), 'public', props.photo.src)).resize(1200, 630, { fit: 'cover', position: 'attention' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(out), { headers: { 'Content-Type': 'image/jpeg' } });
};
