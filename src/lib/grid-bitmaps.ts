// Photos de galerie décodées d'avance, à la taille où elles seront dessinées pendant le zoom (grid-worker.ts fait le travail).
type Wish = { url: string; h: number; r: number };

const ready = new Map<string, { im: ImageBitmap; h: number }>(), waiting = new Map<string, Wish>(), busy = new Set<string>();
const listeners = new Set<() => void>();
let pixels = 0, keep = new Set<string>();
const room = () => (innerWidth < 760 ? 14e6 : 36e6); // pixels gardés en mémoire (4 octets chacun)
const tallest = (r: number) => (r >= 1 ? 720 / r : 720); // hauteur d'une vignette : 720 px de grand côté

const free = (url: string) => {
  const old = ready.get(url);
  if (!old) return;
  pixels -= old.im.width * old.im.height;
  old.im.close();
  ready.delete(url);
};

// Un ouvrier à part fait le travail ; sans lui (vieux navigateur), la page le fait elle-même
let worker: Worker | null | undefined;
const replies = new Map<string, (im?: ImageBitmap) => void>();
const answer = (url: string, im?: ImageBitmap) => { const ok = replies.get(url); replies.delete(url); ok?.(im); };
const crew = () => {
  if (worker !== undefined) return worker;
  worker = null;
  if (typeof OffscreenCanvas === 'undefined') return null;
  try {
    worker = new Worker(new URL('./grid-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => answer(data.url, data.im);
    worker.onerror = () => { worker = null; [...replies.keys()].forEach((url) => answer(url)); };
  } catch { worker = null; }
  return worker;
};

const load = async ({ url, h, r }: Wish) => {
  const height = Math.round(Math.min(tallest(r), h * 1.1)), width = Math.max(1, Math.round(height * r)), team = crew();
  let im = team ? await new Promise<ImageBitmap | undefined>((ok) => { replies.set(url, ok); team.postMessage({ url, w: width, h: height }); }) : undefined;
  im ??= await createImageBitmap(await (await fetch(url)).blob());
  free(url);
  ready.set(url, { im, h: Math.max(height, im.height) });
  pixels += im.width * im.height;
  for (const old of ready.keys()) { if (pixels <= room()) break; if (!keep.has(old) && old !== url) free(old); }
  listeners.forEach((fn) => fn());
};
const next = () => {
  for (const [url, wish] of waiting) {
    if (busy.size >= 6) return;
    if (busy.has(url)) continue;
    waiting.delete(url);
    busy.add(url);
    load(wish).catch(() => {}).finally(() => { busy.delete(url); next(); });
  }
};

/** Demande des photos, à la hauteur voulue (pixels de l'écran). « now » : pour un geste en cours, avant toutes les autres. */
export function want(list: Wish[], now = false) {
  const fresh = list.filter(({ url, h, r }) => {
    const got = ready.get(url);
    if (got) { ready.delete(url); ready.set(url, got); } // les plus anciennes sont libérées en premier
    return !got || got.h < Math.min(h, tallest(r)) * 0.9;
  });
  const old = [...waiting.values()], order = now ? [...fresh, ...old] : [...old, ...fresh];
  waiting.clear();
  for (const w of order) { const had = waiting.get(w.url); if (!had) waiting.set(w.url, w); else if (w.h > had.h) had.h = w.h; }
  next();
}
export const bitmap = (url: string) => ready.get(url)?.im;
/** Photos du geste en cours : jamais libérées avant la fin. */
export const hold = (urls: Iterable<string>) => { keep = new Set(urls); };
export const onBitmap = (fn: () => void) => { listeners.add(fn); };
