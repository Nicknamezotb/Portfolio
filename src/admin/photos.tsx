// Photos du back-office : grille à réordonner, choix de la bande, description, choix parmi les photos du site, recadrage.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Crop, Photo } from '../lib/types';
import { useStore, imgUrl, isImage, isPending, takeFiles, type Edit } from './store';
import { photoLibrary, plural, setAlt } from './model';
import { FramePicker } from './frame';
import { Modal } from './ui';
import { Icon } from './icons';

const ratio = (p: Photo) => (p.w && p.h ? p.w / p.h : 1.5);
type Change = (fn: (list: Photo[]) => Photo[], tag?: string) => void;

/* ---------- Ajout ---------- */

/** Ajoute des fichiers un par un, même si on change d'écran entre-temps. waiting : photos en préparation. */
function useUpload(add: (p: Photo, tag: string) => void) {
  const { addFiles, toast } = useStore();
  const [waiting, setWaiting] = useState(0);
  const cb = useRef(add);
  cb.current = add;
  const upload = async (files: FileList | File[] | null | undefined, max?: number) => {
    const all = Array.from(files ?? []), list = all.filter(isImage).slice(0, max);
    if (all.length && !list.length) toast('Ce ne sont pas des images.', 'err');
    if (!list.length) return;
    const tag = `ajout-${Date.now()}`;
    let got = 0;
    setWaiting((n) => n + list.length);
    await addFiles(list, (p) => { got++; setWaiting((n) => Math.max(0, n - 1)); cb.current(p, tag); });
    setWaiting((n) => Math.max(0, n - (list.length - got)));
  };
  return { waiting, upload };
}

export function DropZone({ onFiles, waiting = 0, multiple = true, children }: { onFiles: (f: FileList | null | undefined) => void; waiting?: number; multiple?: boolean; children: ComponentChildren }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  return (
    <>
    <button
      type="button" class={`drop${over ? ' over' : ''}`} onClick={() => input.current?.click()}
      onDragOver={(e) => { if (files(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (files(e)) { e.preventDefault(); setOver(false); onFiles(e.dataTransfer?.files); } }}
    >
      {waiting > 0 ? <><span class="spin" />{`Préparation de ${plural(waiting, 'photo')}…`}</> : children}
    </button>
    <input ref={input} type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => { onFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
    </>
  );
}

/* ---------- Ordre par glisser ---------- */

/** Glisser une vignette : l'ordre change à l'écran, et n'est enregistré qu'au lâcher. */
function useSort(list: Photo[], change: Change) {
  const [order, setOrder] = useState<Photo[] | null>(null);
  const from = useRef<string | null>(null);
  const shown = order ?? list;
  const drag = (p: Photo) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => { from.current = p.src; e.dataTransfer!.effectAllowed = 'move'; e.dataTransfer!.setData('text/plain', p.src); setTimeout(() => setOrder(list.slice()), 0); },
    onDragEnter: () => {
      if (!from.current || from.current === p.src) return;
      setOrder((o) => {
        const l = (o ?? list).slice(), a = l.findIndex((x) => x.src === from.current), b = l.findIndex((x) => x.src === p.src);
        if (a < 0 || b < 0) return o;
        l.splice(b, 0, l.splice(a, 1)[0]);
        return l;
      });
    },
    onDragOver: (e: DragEvent) => { if (from.current) e.preventDefault(); },
    onDragEnd: () => {
      const keys = order?.map((x) => x.src);
      from.current = null; setOrder(null);
      if (keys && keys.join() !== list.map((x) => x.src).join()) change((l) => [...l].sort((a, b) => keys.indexOf(a.src) - keys.indexOf(b.src)));
    },
  });
  return { shown, drag, moving: (p: Photo) => !!order && from.current === p.src };
}

/* ---------- Grille ---------- */

type GridProps = {
  label?: string;
  photos: Photo[];
  change: Change;
  /** photos montrées dans la bande de couleur, dans l'ordre */ band?: { list: Photo[]; auto: boolean; add: (p: Photo[]) => void; remove: (srcs: string[]) => void };
  /** déplacer vers une autre galerie */ moveTo?: { label: string; run: (list: Photo[]) => void }[];
  /** ajoute les photos déposées sur le bureau */ handed?: boolean;
  hint?: ComponentChildren;
};

export function Photos({ label = 'Photos', photos, change, band, moveTo, handed, hint }: GridProps) {
  const { toast, undo } = useStore();
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const last = useRef(-1);
  const { waiting, upload } = useUpload((p, tag) => change((l) => (l.some((x) => x.src === p.src) ? l : [...l, p]), tag));
  const { shown, drag, moving } = useSort(photos, change);
  useEffect(() => { if (handed) upload(takeFiles()); }, []);

  const rank = new Map(band?.list.map((p, i) => [p.src, i + 1]));
  const chosen = photos.filter((p) => sel.includes(p.src));
  const choosing = mode || chosen.length > 0;
  const stop = () => { setSel([]); setMode(false); };
  const toggle = (i: number, range: boolean) => {
    const src = photos[i].src, a = last.current;
    if (range && a >= 0) setSel((s) => [...new Set([...s, ...photos.slice(Math.min(a, i), Math.max(a, i) + 1).map((p) => p.src)])]);
    else setSel((s) => (s.includes(src) ? s.filter((x) => x !== src) : [...s, src]));
    last.current = i;
  };
  const remove = (srcs: string[]) => {
    change((l) => l.filter((p) => !srcs.includes(p.src)), `retrait-${Date.now()}`);
    toast(`${plural(srcs.length, 'photo retirée', 'photos retirées')}`, 'ok', { label: 'Annuler', run: undo });
    setSel((s) => s.filter((x) => !srcs.includes(x)));
  };
  const first = (srcs: string[]) => change((l) => [...l.filter((p) => srcs.includes(p.src)), ...l.filter((p) => !srcs.includes(p.src))]);
  const inBand = (srcs: string[], on: boolean) => (on ? band?.add(photos.filter((p) => srcs.includes(p.src))) : band?.remove(srcs));

  return (
    <div class="field wide photos">
      <div class="photos-head">
        <h2>{label} <small>{photos.length || ''}</small></h2>
        {photos.length > 1 && !choosing && <button type="button" class="btn small l" onClick={() => setMode(true)}>Sélectionner</button>}
        <button type="button" class="btn small l" onClick={() => setPicking(true)}><Icon name="library" size={15} />Photos du site</button>
      </div>
      {choosing && (
        <div class="selbar">
          <b>{chosen.length ? plural(chosen.length, 'photo choisie', 'photos choisies') : 'Touche les photos à choisir'}</b>
          {chosen.length > 0 && (
            <>
              {band && <button type="button" class="btn small" onClick={() => { inBand(sel, true); stop(); }}><Icon name="star" size={15} />Mettre dans la bande</button>}
              <button type="button" class="btn small" onClick={() => { first(sel); stop(); }}><Icon name="first" size={15} />Au début</button>
              {!!moveTo?.length && (
                <select class="mini" value="" aria-label="Déplacer vers une autre galerie" onChange={(e) => { const m = moveTo[Number(e.currentTarget.value)]; if (!e.currentTarget.value || !m) return; m.run(chosen); toast(`${plural(chosen.length, 'photo déplacée', 'photos déplacées')} vers « ${m.label} »`, 'ok', { label: 'Annuler', run: undo }); stop(); }}>
                  <option value="">Déplacer vers…</option>
                  {moveTo.map((m, i) => <option value={i}>{m.label}</option>)}
                </select>
              )}
              <button type="button" class="btn small" onClick={() => { remove(sel); stop(); }}><Icon name="trash" size={15} />Retirer</button>
            </>
          )}
          <button type="button" class="btn small end" onClick={stop}>Terminé</button>
        </div>
      )}
      {(photos.length > 0 || waiting > 0) && (
        <div class={`pgrid${choosing ? ' choosing' : ''}`}>
          {shown.map((p, i) => {
            const on = sel.includes(p.src), n = rank.get(p.src);
            return (
              <figure key={p.src} class={`ptile${on ? ' on' : ''}${moving(p) ? ' moving' : ''}`} style={{ '--r': ratio(p).toFixed(4) } as any} {...(choosing ? {} : drag(p))}>
                <button type="button" class="ptile-open" aria-label={choosing ? `Choisir la photo ${i + 1}` : `Ouvrir la photo ${i + 1}`} aria-pressed={choosing ? on : undefined} onClick={(e) => (choosing || e.shiftKey ? toggle(i, e.shiftKey) : setOpen(p.src))}>
                  <img src={imgUrl(p)} alt={p.alt ?? ''} loading="lazy" draggable={false} />
                </button>
                {isPending(p) && <span class="pend">Non publiée</span>}
                {n && !band?.auto && <span class="rank" title={`${n}e photo de la bande`}>{n}</span>}
                {choosing ? <span class="box">{on && <Icon name="check" size={14} />}</span> : (
                  <span class="tools">
                    <button type="button" class="tool" title="Choisir" aria-label="Choisir" onClick={() => toggle(i, false)}><Icon name="check" size={15} /></button>
                    {band && <button type="button" class={`tool${n && !band.auto ? ' lit' : ''}`} title={n && !band.auto ? 'Retirer de la bande' : 'Mettre dans la bande'} aria-label="Dans la bande" onClick={() => inBand([p.src], !(n && !band.auto))}><Icon name="star" size={15} /></button>}
                    <button type="button" class="tool" title="Retirer" aria-label="Retirer" onClick={() => remove([p.src])}><Icon name="trash" size={15} /></button>
                  </span>
                )}
              </figure>
            );
          })}
          {Array.from({ length: waiting }, (_, i) => <figure key={`w${i}`} class="ptile loading" style={{ '--r': 1.5 } as any} />)}
        </div>
      )}
      <DropZone onFiles={upload} waiting={waiting}><Icon name="upload" /><span>{photos.length ? 'Ajouter des photos' : 'Dépose tes photos ici'}</span></DropZone>
      <span class="hint">{hint ?? 'Fais glisser une photo pour changer sa place. Clique dessus pour la décrire. Elles sont allégées et leur position GPS est effacée.'}</span>

      {picking && <PhotoPicker exclude={photos} onClose={() => setPicking(false)} onPick={(list) => { change((l) => [...l, ...list.filter((p) => !l.some((x) => x.src === p.src)).map((p) => structuredClone(p))]); setPicking(false); }} />}
      {open && (
        <PhotoSheet
          photos={photos} src={open} go={setOpen} onClose={() => setOpen(null)}
          band={band && { has: (s) => !band.auto && rank.has(s), toggle: (s) => inBand([s], band.auto || !rank.has(s)) }}
          onFirst={(s) => first([s])}
          onRemove={(s) => { const i = photos.findIndex((p) => p.src === s); setOpen((photos[i + 1] ?? photos[i - 1])?.src ?? null); remove([s]); }}
        />
      )}
    </div>
  );
}

/** Photos montrées dans la bande de couleur (accueil ou projets perso), de la plus importante à la moins importante. */
export function BandOrder({ list, change, auto }: { list: Photo[]; change: Change; auto: boolean }) {
  const { shown, drag, moving } = useSort(list, change);
  return (
    <div class={`strip${auto ? ' auto' : ''}`}>
      {shown.map((p, i) => (
        <figure key={p.src} class={moving(p) ? 'moving' : ''} style={{ '--r': ratio(p).toFixed(4) } as any} {...(auto ? {} : drag(p))}>
          <img src={imgUrl(p)} alt="" draggable={false} />
          {!auto && <span class="rank">{i + 1}</span>}
          {!auto && <button type="button" class="tool" title="Retirer de la bande" aria-label="Retirer de la bande" onClick={() => change((l) => l.filter((x) => x.src !== p.src))}><Icon name="close" size={14} /></button>}
        </figure>
      ))}
    </div>
  );
}

/* ---------- Une photo en grand : sa description et ses actions ---------- */

export function PhotoSheet({ photos, src, go, onClose, band, onFirst, onRemove, title }: {
  photos: Photo[]; src: string; go: (src: string) => void; onClose: () => void; title?: string;
  band?: { has: (src: string) => boolean; toggle: (src: string) => void }; onFirst?: (src: string) => void; onRemove?: (src: string) => void;
}) {
  const { set } = useStore();
  const i = photos.findIndex((p) => p.src === src), p = photos[i];
  const field = useRef<HTMLTextAreaElement>(null);
  const step = (d: number) => { const n = photos[i + d]; if (n) go(n.src); };
  useEffect(() => { if (matchMedia('(hover: hover)').matches) field.current?.focus(); }, [src]);
  if (!p) return null;
  return (
    <Modal size="big" title={title ?? `Photo ${i + 1} sur ${photos.length}`} onClose={onClose}>
      <div class="sheet" onKeyDown={(e) => { if ((e.target as HTMLElement).tagName !== 'TEXTAREA') { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); } }}>
        <div class="sheet-img">
          <img key={p.src} src={imgUrl(p, false)} alt={p.alt ?? ''} style={{ aspectRatio: String(ratio(p)), backgroundImage: `url("${imgUrl(p)}")` }} />
        </div>
        <div class="sheet-side">
          <label class="field">
            <span class="label">Description</span>
            <textarea ref={field} rows={3} value={p.alt ?? ''} placeholder="Ex. Un pianiste sur scène, sous une lumière violette" onInput={(e) => { const v = e.currentTarget.value; set((d) => setAlt(d, p.src, v), `alt-${p.src}`); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); step(1); } }} />
            <span class="hint">Ce qu'on voit, en une phrase. Google et les lecteurs d'écran la lisent ; elle ne s'affiche pas. Entrée passe à la photo suivante.</span>
          </label>
          <div class="acts">
            <button type="button" class="btn l" disabled={!i} onClick={() => step(-1)}><Icon name="left" size={16} />Précédente</button>
            <button type="button" class="btn l" disabled={i === photos.length - 1} onClick={() => step(1)}>Suivante<Icon name="chevron" size={16} /></button>
          </div>
          <div class="sheet-acts">
            {band && <button type="button" class="btn l" onClick={() => band.toggle(p.src)}><Icon name="star" size={16} />{band.has(p.src) ? 'Retirer de la bande' : 'Mettre dans la bande'}</button>}
            {onFirst && <button type="button" class="btn l" disabled={!i} onClick={() => onFirst(p.src)}><Icon name="first" size={16} />Mettre en premier</button>}
            {onRemove && <button type="button" class="btn l red" onClick={() => onRemove(p.src)}><Icon name="trash" size={16} />Retirer</button>}
          </div>
          <span class="hint">{p.w} × {p.h} pixels{isPending(p) ? ', pas encore publiée' : ''}</span>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Photo seule ---------- */

type OneProps = {
  label: string; photo: Photo | null; set: Edit<{ photo: Photo | null }>;
  /** format du cadre sur le site, si la photo y est recadrée */ aspect?: number;
  /** ce qui se pose sur la photo (aperçu de l'ouverture) */ children?: ComponentChildren;
  hint?: ComponentChildren; logo?: boolean; none?: string;
  /** propose aussi de prendre l'image dans un fichier vidéo de l'ordinateur */ video?: boolean;
  /** vidéo déjà choisie : inutile de la redemander, et sans image on la propose tout de suite */ source?: File | null;
};

export function OnePhoto({ label, photo, set, aspect, children, hint, logo, none = 'Aucune photo', video, source }: OneProps) {
  const { waiting, upload } = useUpload((p, tag) => set((x) => { x.photo = p; }, tag));
  const input = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [crop, setCrop] = useState(false);
  const [over, setOver] = useState(false);
  const videoInput = useRef<HTMLInputElement>(null);
  const [film, setFilm] = useState<File | null>(null);
  useEffect(() => { if (source && !photo) setFilm(source); }, [source]);
  return (
    <div class="field one">
      <span class="label">{label}</span>
      <div
        class={`frame${logo ? ' logo-frame' : ''}${over ? ' over' : ''}${photo && !waiting ? '' : ' empty'}`}
        style={{ '--r': String(aspect ?? (photo ? ratio(photo) : 1.5)) } as any}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer?.files, 1); }}
      >
        {waiting ? <span class="spin dark" /> : photo ? <img src={imgUrl(photo, !!aspect && aspect < 1 || logo)} alt="" style={aspect ? cropCss(photo.crop) : undefined} /> : <span>{none}</span>}
        {photo && !waiting && children}
        {photo && isPending(photo) && <span class="pend">Non publiée</span>}
      </div>
      <div class="acts">
        <button type="button" class="btn small l" onClick={() => setPicking(true)}>{photo ? 'Changer' : 'Choisir'}</button>
        <button type="button" class="btn small l" onClick={() => input.current?.click()}>Importer</button>
        {video && <button type="button" class="btn small l" onClick={() => (source ? setFilm(source) : videoInput.current?.click())}>Prendre dans la vidéo</button>}
        {photo && aspect && <button type="button" class="btn small l" onClick={() => setCrop(true)}>Recadrer</button>}
        {photo && <button type="button" class="btn small l red" onClick={() => set((x) => { x.photo = null; })}>Retirer</button>}
      </div>
      {hint && <span class="hint">{hint}</span>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { upload(e.currentTarget.files, 1); e.currentTarget.value = ''; }} />
      {video && <input ref={videoInput} type="file" accept="video/*" hidden onChange={(e) => { setFilm(e.currentTarget.files?.[0] ?? null); e.currentTarget.value = ''; }} />}
      {film && <FramePicker file={film} onClose={() => setFilm(null)} onPick={(image) => upload([image], 1)} />}
      {picking && <PhotoPicker single exclude={photo ? [photo] : []} onClose={() => setPicking(false)} onPick={([p]) => { set((x) => { x.photo = structuredClone(p); delete x.photo.crop; }); setPicking(false); }} />}
      {crop && photo && aspect && <Cropper photo={photo} aspect={aspect} onClose={() => setCrop(false)} onSave={(c) => { set((x) => { if (!x.photo) return; if (c) x.photo.crop = c; else delete x.photo.crop; }); setCrop(false); }} />}
    </div>
  );
}

/* ---------- Choisir parmi les photos du site ---------- */

function PhotoPicker({ single, exclude, onPick, onClose }: { single?: boolean; exclude: Photo[]; onPick: (p: Photo[]) => void; onClose: () => void }) {
  const { content } = useStore();
  const groups = photoLibrary(content);
  const [group, setGroup] = useState('');
  const [sel, setSel] = useState<Photo[]>([]);
  const taken = new Set(exclude.map((p) => p.src));
  const isSel = (p: Photo) => sel.some((x) => x.src === p.src);
  return (
    <Modal
      size="big" title={single ? 'Choisir une photo' : 'Ajouter des photos du site'} onClose={onClose}
      footer={!single && <><button type="button" class="btn l" onClick={onClose}>Annuler</button><button type="button" class="btn" disabled={!sel.length} onClick={() => onPick(sel)}>{sel.length ? `Ajouter ${plural(sel.length, 'photo')}` : 'Ajouter'}</button></>}
    >
      <select class="mini wide" value={group} aria-label="Provenance" onChange={(e) => setGroup(e.currentTarget.value)}>
        <option value="">Toutes les photos</option>
        {groups.map((g) => <option value={g.label}>{g.label} ({g.photos.length})</option>)}
      </select>
      {groups.filter((g) => !group || g.label === group).map((g) => (
        <section class="pick-group" key={g.label}>
          <h3>{g.label} <small>{g.photos.length}</small></h3>
          <div class="pgrid small">
            {g.photos.map((p) => (
              <button type="button" key={p.src} class={`ptile pick${isSel(p) ? ' on' : ''}${taken.has(p.src) ? ' taken' : ''}`} style={{ '--r': ratio(p).toFixed(4) } as any} title={taken.has(p.src) ? 'Déjà ici' : undefined} aria-pressed={isSel(p)}
                onClick={() => (single ? onPick([p]) : setSel(isSel(p) ? sel.filter((x) => x.src !== p.src) : [...sel, p]))}>
                <img src={imgUrl(p)} alt={p.alt ?? ''} loading="lazy" />
                {isSel(p) && <span class="box"><Icon name="check" size={14} /></span>}
              </button>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}

/* ---------- Recadrage ---------- */

/** Même rendu que l'ouverture du site (pages/index.astro). */
export const cropCss = (c?: Crop) => (c ? { objectPosition: `${c.x}% ${c.y}%`, transformOrigin: `${c.x}% ${c.y}%`, scale: String(c.zoom) } : undefined);

/** Recadrage sans toucher à l'original : on choisit la partie visible (glisser, ou flèches du clavier) et le zoom. */
function Cropper({ photo, aspect, onSave, onClose }: { photo: Photo; aspect: number; onSave: (c: Crop | undefined) => void; onClose: () => void }) {
  const [c, setC] = useState<Crop>(photo.crop ?? { x: 50, y: 50, zoom: 1 });
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const f = (e.currentTarget as HTMLElement).getBoundingClientRect(), r = ratio(photo);
    // course réelle de la photo dans son cadre : elle suit le doigt
    const w = Math.max(f.width, f.height * r) * c.zoom - f.width, h = Math.max(f.height, f.width / r) * c.zoom - f.height;
    setC({ ...c, x: w > 1 ? clamp(d.x - ((e.clientX - d.px) / w) * 100) : c.x, y: h > 1 ? clamp(d.y - ((e.clientY - d.py) / h) * 100) : c.y });
  };
  const keys = (e: KeyboardEvent) => {
    const s = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (s) { e.preventDefault(); setC({ ...c, x: clamp(c.x + s[0]), y: clamp(c.y + s[1]) }); }
  };
  const round = (v: number, k: number) => Math.round(v * k) / k;
  return (
    <Modal
      title="Recadrer" hint="Fais glisser la photo pour choisir ce qu'on voit. L'original n'est pas modifié." onClose={onClose}
      footer={<><button type="button" class="btn l start" onClick={() => setC({ x: 50, y: 50, zoom: 1 })}>Recentrer</button><button type="button" class="btn l" onClick={onClose}>Annuler</button><button type="button" class="btn" onClick={() => onSave(c.x === 50 && c.y === 50 && c.zoom === 1 ? undefined : { x: round(c.x, 10), y: round(c.y, 10), zoom: round(c.zoom, 100) })}>Valider</button></>}
    >
      <div
        class="crop" tabIndex={0} role="application" aria-label="Partie visible de la photo, à déplacer avec les flèches" style={{ '--r': String(aspect) } as any} onKeyDown={keys}
        onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} drag.current = { px: e.clientX, py: e.clientY, x: c.x, y: c.y }; }}
        onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      >
        <img src={imgUrl(photo, false)} alt="" draggable={false} style={cropCss(c)} />
      </div>
      <label class="zoom"><span>Zoom</span><input type="range" min="1" max="3" step="0.01" value={c.zoom} onInput={(e) => setC({ ...c, zoom: Number(e.currentTarget.value) })} /><b>{Math.round(c.zoom * 100)} %</b></label>
    </Modal>
  );
}
