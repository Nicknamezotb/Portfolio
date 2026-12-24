// Barrière de sécurité (CSP) : chaque page déclare d'où elle a le droit de charger des choses, le navigateur bloque le reste.
// Elle protège surtout la connexion au back-office : un script étranger ne peut ni s'exécuter, ni envoyer le jeton ailleurs.
// Posée à la construction (`npm run build`), absente de `npm run dev`.
// Nouveau service extérieur (lecteur, images, envoi…) : l'ajouter ici, sinon le navigateur le bloque en ligne.
import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMON = {
  'default-src': "'self'",
  'style-src': "'self' 'unsafe-inline'",
  'object-src': "'none'",
  'base-uri': "'none'",
};
const SITE = {
  ...COMMON,
  'img-src': "'self' data: https://i.ytimg.com",
  'connect-src': "'self' https://formspree.io",
  'frame-src': 'https://www.youtube-nocookie.com https://www.instagram.com',
  'form-action': "'self' https://formspree.io",
};
const ADMIN = {
  ...COMMON,
  'img-src': "'self' data: blob: https://quentingirard.fr https://raw.githubusercontent.com https://i.ytimg.com",
  'media-src': "'self' blob: https://quentingirard.fr",
  'connect-src': "'self' https://api.github.com https://portfolio-auth.qg-girard.workers.dev",
  'frame-src': "'self' https://quentingirard.fr", // aperçu du site
  'form-action': "'self'",
};

/** Ajoute la barrière à une page. Les petits scripts écrits dans la page sont autorisés un par un, par leur empreinte. */
export function withCsp(html, rules) {
  const hashes = new Set();
  for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(attrs) || /application\/ld\+json/.test(attrs)) continue;
    // le navigateur lit les fins de ligne Windows comme de simples retours : l'empreinte aussi
    hashes.add(`'sha256-${createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64')}'`);
  }
  const policy = Object.entries({ ...rules, 'script-src': ["'self'", ...hashes].join(' ') }).map(([k, v]) => `${k} ${v}`).join('; ');
  const out = html.replace(/<meta charset="utf-8"\s*\/?>/i, (m) => `${m}<meta http-equiv="Content-Security-Policy" content="${policy}">`);
  if (out === html) throw new Error('Barrière de sécurité : <meta charset="utf-8"> introuvable dans la page.');
  return out;
}

export const csp = () => ({
  name: 'csp',
  hooks: {
    'astro:build:done': async ({ dir, logger }) => {
      const root = fileURLToPath(dir);
      let n = 0;
      for await (const file of glob('**/*.html', { cwd: root })) {
        const path = join(root, file), html = await readFile(path, 'utf8');
        if (!/<head[\s>]/i.test(html)) continue; // redirections et preuve Google : aucun script
        await writeFile(path, withCsp(html, /^admin[\\/]/.test(file) ? ADMIN : SITE));
        n++;
      }
      logger.info(`barrière de sécurité posée sur ${n} pages`);
    },
  },
});
