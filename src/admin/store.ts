import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Content, Photo } from '../lib/types';
import { processImage } from './images';
import { OWNER, REPO, BRANCH, SITE_URL, LOCAL } from './github';

/** Modifie un élément du contenu sur place. tag : plusieurs modifications de même nom s'annulent d'un coup. */
export type Edit<T> = (fn: (x: T) => void, tag?: string) => void;
export type ToastAction = { label: string; run: () => void };

export type Store = {
  content: Content;
  /** La fonction reçoit une copie modifiable du contenu. */
  set: Edit<Content>;
  undo: () => void;
  /** Compresse des fichiers ; chaque photo prête est transmise à `onPhoto` dans l'ordre (en attente de publication). */
  addFiles: (files: File[], onPhoto: (p: Photo) => void) => Promise<void>;
  /** Cette page existe-t-elle déjà sur le site en ligne ? */
  published: (path: string) => boolean;
  /** Message court en bas de l'écran. */
  toast: (msg: string, kind?: 'ok' | 'err', action?: ToastAction) => void;
  /** Ouvre un écran : 'bureau', 'prestations', 'galerie/3'… */
  go: (route: string) => void;
};

export const StoreCtx = createContext<Store>(null as any);
export const useStore = () => useContext(StoreCtx);

/** Fichiers en attente : chemin dans le repo -> blob, et chemin public -> URL d'aperçu. */
export const pending = new Map<string, Blob>();
const previews = new Map<string, string>();

/** La photo n'est pas encore sur GitHub (ajoutée depuis la dernière publication). */
export const isPending = (p: Photo) => pending.has(`public${p.src}`);

/** Photos déposées sur le bureau, à ajouter dès que la galerie choisie s'ouvre. */
let handed: File[] = [];
export const handFiles = (f: File[]) => { handed = f; };
export const takeFiles = () => { const f = handed; handed = []; return f; };

/* Compressions en cours, tous écrans confondus : la publication attend qu'elles soient finies. */
let compressing = 0;
const listeners = new Set<(n: number) => void>();
const emit = () => listeners.forEach((f) => f(compressing));
export const onCompressing = (f: (n: number) => void) => { listeners.add(f); f(compressing); return () => { listeners.delete(f); }; };
export const whenIdle = () => new Promise<void>((ok) => {
  if (!compressing) return ok();
  const off = onCompressing((n) => { if (!n) { off(); setTimeout(ok, 60); } });
});

/** Vidéo à héberger sur le site : elle part telle quelle à la publication. Rend son adresse. */
export function addVideoFile(file: File) {
  const path = `/media/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.mp4`;
  pending.set(`public${path}`, file);
  previews.set(path, URL.createObjectURL(file));
  return path;
}
export const videoUrl = (path: string) => previews.get(path) ?? (LOCAL ? path : `${SITE_URL}${path}`);

export const isImage = (f: File) => f.type.startsWith('image/') || /\.(heic|heif|avif|webp|jpe?g|png|gif|tiff?)$/i.test(f.name);

export async function addFiles(files: File[], onPhoto: (p: Photo) => void, onError?: (name: string) => void) {
  const list = files.filter(isImage);
  compressing += list.length; emit();
  // 3 compressions en parallèle, mais les photos sont livrées dans l'ordre choisi
  const results: (Photo | null | undefined)[] = new Array(list.length);
  let next = 0, out = 0;
  const flush = () => {
    while (out < list.length && results[out] !== undefined) {
      const p = results[out++];
      if (p) onPhoto(p);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      try {
        const { photo, files: blobs } = await processImage(list[i]);
        for (const [path, blob] of blobs) {
          pending.set(path, blob);
          previews.set(path.replace(/^public/, ''), URL.createObjectURL(blob));
        }
        results[i] = photo;
      } catch (e) {
        console.error(e);
        results[i] = null;
        onError?.(list[i].name);
      }
      flush();
      compressing--; emit();
    }
  }));
}

const RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/public`;

/** Adresse affichable dans le back-office : l'aperçu local si la photo n'est pas encore publiée, sinon GitHub (toujours à jour). */
export function imgUrl(p: Photo, thumb = true) {
  const path = thumb ? p.thumb : p.src;
  if (/^https?:/.test(path)) return path;
  if (previews.has(path)) return previews.get(path)!;
  if (LOCAL) return path;
  // GitHub sert les SVG comme du texte : un <img> ne les affiche pas. Les logos SVG viennent donc du site en ligne.
  return /\.svg$/i.test(path) ? `${SITE_URL}${path}` : `${RAW}${path}`;
}
export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
