// Photos d'ouverture à plusieurs largeurs : un téléphone ne télécharge pas la version ordinateur. Générées à la construction du site.
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { join } from 'node:path';
import { openingSizes } from '../../lib/opening-images';

export const getStaticPaths = () => openingSizes().map(({ name, file, width }) => ({ params: { name }, props: { file, width } }));

export const GET: APIRoute = async ({ props }) => {
  const out = await sharp(join(process.cwd(), 'public', props.file)).resize(props.width, null, { withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  return new Response(new Uint8Array(out), { headers: { 'Content-Type': 'image/webp' } });
};
