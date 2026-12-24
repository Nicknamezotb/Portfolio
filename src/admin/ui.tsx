// Briques communes du back-office : champs, fenêtres, listes, tuiles.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Photo } from '../lib/types';
import { inkOn, isHex, PALETTE } from '../lib/color';
import { useStore, imgUrl, ytThumb, addVideoFile, videoUrl, pending, type Edit } from './store';
import { freeSlug, instagramId, moveLinks, pages, slugify, videoProblem, youtubeId } from './model';
import { photoColor } from './images';
import { SITE_URL } from './github';
import { Icon } from './icons';

/* ---------- Champs ---------- */

type FieldProps = {
  label: string; value: string | undefined; onChange: (v: string) => void;
  hint?: ComponentChildren; placeholder?: string; type?: string; wide?: boolean; max?: number;
};

const Hint = ({ children }: { children?: ComponentChildren }) => (children ? <span class="hint">{children}</span> : null);
/** Rappel de longueur, seulement quand on dépasse. */
const Long = ({ value, max }: { value?: string; max?: number }) => (max && (value?.length ?? 0) > max ? <span class="hint warn">{value!.length} caractères : au-delà de {max}, le texte sera coupé ou trop long à lire.</span> : null);

export function Field({ label, value, onChange, hint, placeholder, type = 'text', wide, max }: FieldProps) {
  return (
    <label class={`field${wide ? ' wide' : ''}`}>
      <span class="label">{label}</span>
      <input type={type} value={value ?? ''} placeholder={placeholder} onInput={(e) => onChange(e.currentTarget.value)} />
      <Hint>{hint}</Hint><Long value={value} max={max} />
    </label>
  );
}

export function Area({ label, value, onChange, hint, placeholder, rows = 4, max }: FieldProps & { rows?: number }) {
  return (
    <label class="field wide">
      <span class="label">{label}</span>
      <textarea rows={rows} value={value ?? ''} placeholder={placeholder} onInput={(e) => onChange(e.currentTarget.value)} />
      <Hint>{hint}</Hint><Long value={value} max={max} />
    </label>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label class="toggle wide">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="switch" />
      <span><span class="label">{label}</span><Hint>{hint}</Hint></span>
    </label>
  );
}

export type Option = { value: string; label: string; group?: string };
export function Select({ label, value, onChange, options, hint, wide }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; hint?: ComponentChildren; wide?: boolean }) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  const known = options.some((o) => o.value === value);
  const list = (g: string) => options.filter((o) => (o.group ?? '') === g).map((o) => <option value={o.value} selected={o.value === value}>{o.label}</option>);
  return (
    <label class={`field${wide ? ' wide' : ''}`}>
      <span class="label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {!known && <option value={value} selected>{value || 'À choisir'}</option>}
        {groups.map((g) => (g ? <optgroup label={g}>{list(g)}</optgroup> : list(g)))}
      </select>
      <Hint>{hint}</Hint>
    </label>
  );
}

/** Choix d'une page du site. */
export function LinkField({ label, value, onChange, hint, none = 'Aucun' }: { label: string; value: string; onChange: (v: string) => void; hint?: string; none?: string }) {
  const { content } = useStore();
  return <Select label={label} value={value} onChange={onChange} hint={hint} options={[{ value: '', label: none }, ...pages(content).map((p) => ({ value: p.path, label: p.label, group: p.group }))]} />;
}

/** Couleur d'une bande : les teintes du site, une couleur libre, ou celle d'une photo. */
export function ColorField({ label, value, onChange, hint, sample, from, plain }: { label: string; value: string | undefined; onChange: (v: string) => void; hint?: string; sample?: string; from?: Photo | null; plain?: boolean }) {
  const { toast } = useStore();
  const v = value && isHex(value) ? value : '#d8dadc';
  const pick = async () => {
    try { onChange(await photoColor(imgUrl(from!))); } catch { toast('Impossible de lire la couleur de cette photo.', 'err'); }
  };
  return (
    <div class={`field${plain && !from ? '' : ' wide'}`}>
      <span class="label">{label}</span>
      <div class="colors">
        {!plain && PALETTE.map((c) => <button type="button" class={c === v ? 'on' : ''} style={{ background: c, color: inkOn(c) }} onClick={() => onChange(c)} aria-label={`Couleur ${c}`} aria-pressed={c === v}>{c === v && <Icon name="check" size={15} />}</button>)}
        <label class="free" title="Une autre couleur"><input type="color" value={v} onInput={(e) => onChange(e.currentTarget.value)} aria-label={`${label}, une autre couleur`} /><span>{v}</span></label>
        {from && <button type="button" class="btn small l" onClick={pick}>Prendre celle de la photo</button>}
      </div>
      {sample && <span class="sample" style={{ background: v, color: inkOn(v) }}>{sample}</span>}
      <Hint>{hint}</Hint>
    </div>
  );
}

/** Adresse d'une page. Les liens du site vers cette page suivent le changement. */
export function SlugField({ value, onChange, prefix }: { value: string; onChange: (v: string) => void; prefix: string }) {
  const { content, set, published } = useStore();
  const first = useRef(value);
  return (
    <Field
      wide label="Adresse de la page"
      value={value}
      onChange={(v) => { const to = v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]/g, '-'); if (pages(content).filter((p) => p.path === prefix + value).length === 1) set((d) => moveLinks(d, prefix + value, prefix + to), 'slug'); onChange(to); }}
      hint={value !== first.current && published(prefix + first.current)
        ? <b class="warn">Les liens déjà partagés vers l'ancienne adresse ne marcheront plus.</b>
        : <>{SITE_URL.replace(/^https?:\/\//, '')}{prefix}<b>{value || '…'}</b></>}
    />
  );
}

export function YouTubeField({ label = 'Vidéo YouTube', value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) {
  return (
    <div class="field wide yt-field">
      <Field label={label} value={value} placeholder="Colle le lien YouTube" onChange={(v) => onChange(youtubeId(v))}
        hint={value && value.length !== 11 ? <b class="warn">Ce lien n'a pas l'air d'une vidéo YouTube.</b> : undefined} />
      {value.length === 11 && <img src={ytThumb(value)} alt="Miniature de la vidéo" />}
    </div>
  );
}

/** Lien d'une vidéo, YouTube ou Instagram : le back-office reconnaît lequel. */
export function VideoLinkField({ youtube, instagram, onChange }: { youtube: string; instagram: string; onChange: (youtube: string, instagram: string) => void }) {
  return (
    <div class="field wide yt-field">
      <Field label="Lien de la vidéo" value={instagram ? `https://www.instagram.com/reel/${instagram}/` : youtube} placeholder="Colle un lien YouTube ou Instagram"
        onChange={(v) => { const ig = instagramId(v); onChange(ig ? '' : youtubeId(v), ig); }}
        hint={youtube && youtube.length !== 11 ? <b class="warn">Ce lien n'a pas l'air d'une vidéo YouTube ou Instagram.</b> : instagram ? 'Vidéo Instagram' : undefined} />
      {youtube.length === 11 && <img src={ytThumb(youtube)} alt="Miniature de la vidéo" />}
    </div>
  );
}

/** Vidéo hébergée sur le site, pour celles qu'Instagram ne laisse pas lire ailleurs. */
export function VideoFileField({ value, onChange }: { value: string; onChange: (path: string, file: File | null) => void }) {
  const { toast } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const blob = pending.get(`public${value}`);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    const problem = await videoProblem(f);
    if (problem) toast(problem, 'err');
    else onChange(addVideoFile(f), f);
  };
  return (
    <div class="field wide vfile">
      <span class="label">Fichier de la vidéo (facultatif)</span>
      {value && <video src={videoUrl(value)} controls preload="metadata" playsInline />}
      <div class="acts">
        <button type="button" class="btn small l" onClick={() => input.current?.click()}>{value ? 'Changer' : 'Envoyer la vidéo'}</button>
        {value && <button type="button" class="btn small l red" onClick={() => onChange('', null)}>Retirer</button>}
      </div>
      <span class="hint">{blob ? `Non publiée, ${(blob.size / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo.` : 'Pour une vidéo qu’Instagram bloque : elle se lit alors sur ton site. MP4 (H.264), 50 Mo au maximum.'}</span>
      <input ref={input} type="file" accept="video/mp4" hidden onChange={(e) => { pick(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
    </div>
  );
}

/* ---------- Mise en page ---------- */

export function Head({ title, back, actions, children }: { title: ComponentChildren; back?: { to: string; label: string }; actions?: ComponentChildren; children?: ComponentChildren }) {
  const { go } = useStore();
  return (
    <header class="head">
      <div>
        {back && <button type="button" class="back" onClick={() => go(back.to)}><Icon name="left" size={16} />{back.label}</button>}
        <h1>{title}</h1>
        {children && <p class="intro">{children}</p>}
      </div>
      {actions && <div class="acts">{actions}</div>}
    </header>
  );
}

export function Card({ title, hint, side, children, id }: { title?: string; hint?: ComponentChildren; side?: ComponentChildren; children: ComponentChildren; id?: string }) {
  return (
    <section class="card" id={id}>
      {(title || side) && <div class="card-head"><h2>{title}</h2>{side}</div>}
      {hint && <p class="hint">{hint}</p>}
      <div class="grid">{children}</div>
    </section>
  );
}

/** Fenêtre par-dessus la page (Échap ou un clic à côté la ferme). */
export function Modal({ title, hint, onClose, footer, size = '', children }: { title: string; hint?: ComponentChildren; onClose: () => void; footer?: ComponentChildren; size?: '' | 'big' | 'small'; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  useEffect(() => {
    const d = ref.current!, from = document.activeElement as HTMLElement | null;
    d.showModal();
    return () => { d.close(); from?.focus?.(); };
  }, []);
  return (
    <dialog
      ref={ref} class={`modal ${size}`} aria-label={title}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onPointerDown={(e) => { outside.current = e.target === ref.current; }}
      onClick={(e) => { if (outside.current && e.target === ref.current) onClose(); }}
    >
      <div class="modal-in" tabIndex={-1} autofocus>
        <header><div><h2>{title}</h2>{hint && <p class="hint">{hint}</p>}</div><button type="button" class="icon" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></header>
        <div class="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Demande de confirmation. */
export function Confirm({ title, text, label, onYes, onClose }: { title: string; text: ComponentChildren; label: string; onYes: () => void; onClose: () => void }) {
  return (
    <Modal title={title} size="small" onClose={onClose} footer={<><button type="button" class="btn l" onClick={onClose}>Garder</button><button type="button" class="btn red" onClick={() => { onClose(); onYes(); }}>{label}</button></>}>
      <p>{text}</p>
    </Modal>
  );
}

/* ---------- Listes ---------- */

type ListProps<T> = {
  items: T[];
  edit: Edit<T[]>;
  title: (item: T, i: number) => ComponentChildren;
  meta?: (item: T, i: number) => ComponentChildren;
  thumb?: (item: T) => string | undefined;
  contain?: boolean;
  render: (item: T, up: Edit<T>, i: number) => ComponentChildren;
  create: () => T;
  addLabel: string;
  /** nom de l'élément dans les messages : « Avis supprimé » */ name: string;
  empty?: string;
};

/** Liste d'éléments repliables, à réordonner avec les flèches. Une suppression s'annule. */
export function ItemList<T>({ items, edit, title, meta, thumb, contain, render, create, addLabel, name, empty }: ListProps<T>) {
  const { toast, undo } = useStore();
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, d: number) => {
    const j = i + d;
    edit((l) => { [l[i], l[j]] = [l[j], l[i]]; });
    if (open === i) setOpen(j); else if (open === j) setOpen(i);
  };
  const remove = (i: number) => {
    edit((l) => { l.splice(i, 1); }, `suppr-${Date.now()}`);
    setOpen(null);
    toast(`${name} : supprimé`, 'ok', { label: 'Annuler', run: undo });
  };
  return (
    <div class="list">
      {!items.length && empty && <p class="hint none">{empty}</p>}
      {items.map((item, i) => {
        const t = thumb?.(item), on = open === i;
        return (
          <div class={`item${on ? ' open' : ''}`} key={i}>
            <div class="item-row">
              <button type="button" class="item-toggle" onClick={() => setOpen(on ? null : i)} aria-expanded={on}>
                <span class="chev"><Icon name="chevron" size={16} /></span>
                {thumb && <span class={`item-thumb${contain ? ' contain' : ''}`}>{t && <img src={t} alt="" loading="lazy" />}</span>}
                <span class="item-title">{title(item, i)}</span>
                {meta && <span class="item-meta">{meta(item, i)}</span>}
              </button>
              <Moves i={i} n={items.length} move={(d) => move(i, d)} />
              <button type="button" class="icon danger" title="Supprimer" aria-label="Supprimer" onClick={() => remove(i)}><Icon name="trash" size={16} /></button>
            </div>
            {on && <div class="item-body">{render(item, (fn, tag) => edit((l) => { if (l[i]) fn(l[i]); }, tag), i)}</div>}
          </div>
        );
      })}
      <button type="button" class="btn add" onClick={() => { edit((l) => { l.push(create()); }); setOpen(items.length); }}><Icon name="plus" size={16} />{addLabel}</button>
    </div>
  );
}

export const Moves = ({ i, n, move, side }: { i: number; n: number; move: (d: number) => void; side?: boolean }) => (
  <span class="moves">
    <button type="button" class="icon" title={side ? 'Avancer' : 'Monter'} aria-label={side ? 'Avancer' : 'Monter'} disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(-1); }}><Icon name={side ? 'left' : 'up'} size={16} /></button>
    <button type="button" class="icon" title={side ? 'Reculer' : 'Descendre'} aria-label={side ? 'Reculer' : 'Descendre'} disabled={i === n - 1} onClick={(e) => { e.stopPropagation(); move(1); }}><Icon name={side ? 'chevron' : 'down'} size={16} /></button>
  </span>
);

/** Vignette cliquable d'une galerie, d'une vidéo, d'un projet. La photo est montrée en entier. */
export function Tile({ img, title, meta, badge, onOpen, i = 0, n = 1, move, film }: { img?: string; title: string; meta?: ComponentChildren; badge?: string; onOpen: () => void; i?: number; n?: number; move?: (d: number) => void; film?: boolean }) {
  return (
    <div class="tile">
      <button type="button" class="tile-open" onClick={onOpen}>
        <span class={`tile-img${film ? ' film' : ''}`}>{img ? <img src={img} alt="" loading="lazy" /> : <Icon name={film ? 'videos' : 'galleries'} size={22} />}{badge && <em>{badge}</em>}</span>
        <b>{title}</b>
        {meta && <small>{meta}</small>}
      </button>
      {move && n > 1 && <Moves side i={i} n={n} move={move} />}
    </div>
  );
}
export const AddTile = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <div class="tile new"><button type="button" class="tile-open" onClick={onClick}><span class="tile-img"><Icon name="plus" size={22} /></span><b>{label}</b></button></div>
);

/** Titre d'une page. Tant qu'elle n'est pas en ligne, son adresse suit le titre. */
export function rename(x: { title: string; slug: string }, title: string, others: string[], published: boolean) {
  if (!published && (x.slug.startsWith('nouve') || x.slug.replace(/-\d+$/, '') === slugify(x.title).replace(/-\d+$/, ''))) x.slug = freeSlug(others, title, 'nouvelle-page');
  x.title = title;
}
