// Télécharge, décode et réduit les photos du zoom à côté de la page : les doigts ne sont jamais retenus (voir grid-bitmaps.ts).
type Job = { url: string; w: number; h: number };
type Side = { onmessage: (e: MessageEvent<Job>) => void; postMessage: (m: { url: string; im?: ImageBitmap }, t?: Transferable[]) => void };
const side = self as unknown as Side;

side.onmessage = async ({ data: { url, w, h } }) => {
  try {
    const full = await createImageBitmap(await (await fetch(url)).blob());
    const small = h < full.height * 0.9, canvas = new OffscreenCanvas(small ? w : full.width, small ? h : full.height), ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
    full.close();
    const im = canvas.transferToImageBitmap();
    side.postMessage({ url, im }, [im]);
  } catch { side.postMessage({ url }); }
};
