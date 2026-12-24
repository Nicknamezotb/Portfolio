// Écrans d'une galerie, d'un grand projet, d'une campagne et d'une vidéo.
import { useState } from 'preact/hooks';
import type { Content, Creation, Gallery, Photo, Project, Section, Video } from '../lib/types';
import { useStore, imgUrl, type Edit } from './store';
import { freeSlug, isPro, placeVideo, plural, setWhere, whereOf, type VideoRef } from './model';
import { Area, Card, ColorField, Confirm, Field, Head, ItemList, LinkField, Modal, rename, Select, SlugField, VideoFileField, VideoLinkField, YouTubeField, type Option } from './ui';
import { BandOrder, OnePhoto, Photos } from './photos';
import { Icon } from './icons';
import { SITE_URL } from './github';

/** Choix de l'endroit où l'élément est montré : une prestation, ou les projets perso. */
export const whereOptions = (c: Content): Option[] => [
  { value: 'perso', label: 'Projets perso' },
  ...c.services.items.map((s) => ({ value: `s:${s.id}`, label: s.title, group: 'Prestations' })),
  { value: 's:', label: 'Autres travaux', group: 'Prestations' },
];
const parentOf = (x: { pro?: boolean }) => (isPro(x) ? { to: 'prestations', label: 'Prestations' } : { to: 'perso', label: 'Projets perso' });

/** Accès à un élément d'une liste par sa place. Si l'ordre change pendant un ajout de photos, l'adresse le retrouve. */
function useItem<T extends { slug: string }>(pick: (d: Content) => T[], i: number): [T | undefined, Edit<T>] {
  const { content, set } = useStore();
  const x = pick(content)[i], slug = x?.slug;
  return [x, (fn, tag) => set((d) => { const l = pick(d), y = l[i]?.slug === slug ? l[i] : l.find((z) => z.slug === slug); if (y) fn(y); }, tag)];
}

function PageActions({ path, remove, name, count }: { path: string; remove: () => void; name: string; count: number }) {
  const { published } = useStore();
  const [ask, setAsk] = useState(false);
  return (
    <>
      {published(path) && <a class="btn l" href={SITE_URL + path} target="_blank" rel="noopener">Voir la page<Icon name="external" size={15} /></a>}
      <button type="button" class="btn l red" onClick={() => setAsk(true)}><Icon name="trash" size={16} />Supprimer</button>
      {ask && <Confirm title={`Supprimer « ${name} » ?`} text={count ? `${plural(count, 'photo part', 'photos partent')} avec, sauf celles qui servent ailleurs sur le site. C'est définitif après la prochaine publication.` : 'Sa page disparaît du site à la prochaine publication.'} label="Supprimer" onYes={remove} onClose={() => setAsk(false)} />}
    </>
  );
}

const Missing = ({ what }: { what: string }) => <Head title={`${what} introuvable`} back={{ to: 'bureau', label: 'Bureau' }} />;

/* ---------- Galerie ---------- */

const MAX = 12;
/** Même choix que le site quand la bande est automatique (previewOf, lib/media.ts). */
const autoBand = (g: Gallery): Photo[] => { const n = Math.min(MAX, g.photos.length), step = g.photos.length / n; return Array.from({ length: n }, (_, i) => g.photos[Math.floor(i * step)]); };

export const newGallery = (c: Content, where: string): Gallery => {
  const g: Gallery = { slug: freeSlug(c.galleries.map((x) => x.slug), 'Nouvelle galerie'), title: 'Nouvelle galerie', context: '', place: '', year: String(new Date().getFullYear()), description: '', related: '', photos: [] };
  setWhere(g, where);
  return g;
};

export function GalleryPage({ i }: { i: number }) {
  const { content: c, set, go, toast, published } = useStore();
  const [g, up] = useItem((d) => d.galleries, i);
  if (!g) return <Missing what="Galerie" />;
  const auto = !g.preview?.length, list = auto ? autoBand(g) : g.preview!;
  const service = c.services.items.find((s) => isPro(g) && s.id === g.service);
  const band = {
    list, auto,
    add: (ps: Photo[]) => {
      const fresh = ps.filter((p) => auto || !list.some((x) => x.src === p.src));
      const all = auto ? [...fresh, ...list.filter((p) => !fresh.some((x) => x.src === p.src))] : [...list, ...fresh];
      if (!auto && all.length > MAX) toast(`La bande montre ${MAX} photos au plus. Retires-en une d'abord.`, 'err');
      up((x) => { x.preview = structuredClone(all.slice(0, MAX)); });
    },
    remove: (srcs: string[]) => up((x) => { x.preview = list.filter((p) => !srcs.includes(p.src)); }),
  };
  const others = c.galleries.map((x, j) => ({ x, j })).filter(({ j }) => j !== i);
  return (
    <section>
      <Head title={g.title || 'Galerie sans titre'} back={parentOf(g)} actions={
        <PageActions path={`/photo/${g.slug}`} name={g.title} count={g.photos.length} remove={() => { set((d) => { d.galleries.splice(i, 1); }); go(parentOf(g).to); toast(`« ${g.title} » supprimée`); }} />
      } />
      <div class="cols">
        <aside>
          <Card title="Infos">
            <Select label="Où la montrer" value={whereOf(g)} options={whereOptions(c)} onChange={(v) => up((x) => setWhere(x, v))} wide />
            <Field label="Titre" value={g.title} onChange={(v) => up((x) => rename(x, v, others.map((o) => o.x.slug), published(`/photo/${g.slug}`)))} wide max={40} />
            <SlugField value={g.slug} prefix="/photo/" onChange={(v) => up((x) => { x.slug = v; }, 'slug')} />
            <Field label="Année" value={g.year} onChange={(v) => up((x) => { x.year = v; })} />
            <Area label="Texte" rows={3} value={g.description || g.context} placeholder="Une phrase ou deux, en haut de la page" onChange={(v) => up((x) => { x.description = v; x.context = ''; })} max={260} />
            {!isPro(g) && c.projects.length > 0 && (
              <Select label="Grand projet lié" value={g.related} onChange={(v) => up((x) => { x.related = v; })} options={[{ value: '', label: 'Aucun' }, ...c.projects.map((p) => ({ value: `/projets/${p.slug}`, label: p.title }))]} wide hint="La bande de ce voyage ouvre alors la page du projet, avec son film." />
            )}
            {service
              ? <div class="field wide"><span class="label">Couleur</span><span class="sample" style={{ background: service.color }} /><span class="hint">Celle de la prestation « {service.title} ».</span></div>
              : !isPro(g) && <ColorField label="Couleur de la bande" value={g.color ?? '#d9b88c'} onChange={(v) => up((x) => { x.color = v; })} sample={g.title} />}
          </Card>
        </aside>
        <div class="stack">
          {g.photos.length > 0 && (
            <Card title={isPro(g) ? 'Dans la bande de l’accueil' : 'Dans la bande de « Projets perso »'} side={auto
              ? <button type="button" class="btn small l" onClick={() => up((x) => { x.preview = structuredClone(list); })}>Choisir moi-même</button>
              : <button type="button" class="btn small l" onClick={() => up((x) => { delete x.preview; })}>Choix automatique</button>}
              hint={auto ? 'Photos prises un peu partout dans la galerie. Pour choisir, touche l’étoile sur les photos plus bas.' : 'La plus forte en premier : un petit écran n’en montre que trois ou quatre. Fais-les glisser pour changer l’ordre.'}>
              <BandOrder list={list} auto={auto} change={(fn) => up((x) => { x.preview = fn(x.preview ?? []); })} />
            </Card>
          )}
          <div class="card">
            <Photos
              photos={g.photos} band={band} handed
              change={(fn, tag) => up((x) => { x.photos = fn(x.photos); if (x.preview) { const keep = new Set(x.photos.map((p) => p.src)); x.preview = x.preview.filter((p) => keep.has(p.src)); } }, tag)}
              moveTo={others.map(({ x, j }) => ({ label: x.title, run: (ps) => set((d) => {
                const srcs = ps.map((p) => p.src), a = d.galleries[i], b = d.galleries[j];
                a.photos = a.photos.filter((p) => !srcs.includes(p.src));
                a.preview = a.preview?.filter((p) => !srcs.includes(p.src));
                b.photos.push(...structuredClone(ps).filter((p) => !b.photos.some((y) => y.src === p.src)));
              }) }))}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Séries de photos (projets, campagnes) ---------- */

const Sections = ({ sections, edit }: { sections: Section[]; edit: Edit<Section[]> }) => (
  <Card title="Séries de photos">
    <div class="field wide">
      <ItemList
        items={sections} edit={edit} name="Série" addLabel="Ajouter une série"
        title={(s) => s.title || 'Série sans titre'} meta={(s) => plural(s.photos.length, 'photo')}
        thumb={(s) => (s.photos[0] ? imgUrl(s.photos[0]) : undefined)} contain
        create={() => ({ title: '', caption: '', photos: [] })}
        render={(s, up) => (
          <div class="grid">
            <Field label="Titre" value={s.title} onChange={(v) => up((x) => { x.title = v; })} />
            <Field label="Légende" value={s.caption} onChange={(v) => up((x) => { x.caption = v; })} />
            <Photos photos={s.photos} change={(fn, tag) => up((x) => { x.photos = fn(x.photos); }, tag)} />
          </div>
        )}
      />
    </div>
  </Card>
);
const RICH = 'Une ligne vide sépare deux paragraphes. **Deux étoiles** autour d’un mot le mettent en gras.';

/* ---------- Grand projet ---------- */

export const newProject = (c: Content): Project => ({ slug: freeSlug(c.projects.map((x) => x.slug), 'Nouveau projet'), title: 'Nouveau projet', kicker: '', date: '', place: '', intro: '', youtube: '', cover: null, sections: [], moreLabel: '', moreLink: '', pro: false });

export function ProjectPage({ i }: { i: number }) {
  const { content: c, set, go, toast, published } = useStore();
  const [p, up] = useItem((d) => d.projects, i);
  if (!p) return <Missing what="Projet" />;
  const linked = c.galleries.find((g) => g.related === `/projets/${p.slug}`);
  return (
    <section>
      <Head title={p.title || 'Projet sans titre'} back={parentOf(p)} actions={
        <PageActions path={`/projets/${p.slug}`} name={p.title} count={p.sections.flatMap((s) => s.photos).length} remove={() => { set((d) => { d.projects.splice(i, 1); }); go(parentOf(p).to); toast(`« ${p.title} » supprimé`); }} />
      } />
      <div class="cols">
        <aside>
          <Card title="Infos">
            <Select label="Où le montrer" value={whereOf(p)} options={whereOptions(c)} onChange={(v) => up((x) => setWhere(x, v))} wide hint={linked ? `Il partage la bande de la galerie « ${linked.title} ».` : undefined} />
            <Field label="Titre" value={p.title} onChange={(v) => up((x) => rename(x, v, c.projects.filter((_, j) => j !== i).map((x) => x.slug), published(`/projets/${p.slug}`)))} wide max={40} />
            <SlugField value={p.slug} prefix="/projets/" onChange={(v) => up((x) => { x.slug = v; }, 'slug')} />
            <Field label="Type" value={p.kicker} onChange={(v) => up((x) => { x.kicker = v; })} placeholder="Documentaire" />
            <Field label="Date" value={p.date} onChange={(v) => up((x) => { x.date = v; })} placeholder="Juillet 2025" />
            <Field label="Lieu" value={p.place} onChange={(v) => up((x) => { x.place = v; })} />
            <LinkField label="Bouton de fin" value={p.moreLink} onChange={(v) => up((x) => { x.moreLink = v; })} />
            {!isPro(p) && !linked && <ColorField label="Couleur de la bande" value={p.color ?? '#d9b88c'} onChange={(v) => up((x) => { x.color = v; })} sample={p.title} />}
          </Card>
        </aside>
        <div class="stack">
          <Card title="Présentation">
            <Area label="Texte" rows={9} value={p.intro} onChange={(v) => up((x) => { x.intro = v; })} hint={RICH} />
            <YouTubeField label="Le film" value={p.youtube} onChange={(v) => up((x) => { x.youtube = v; })} />
            <OnePhoto label="Photo d’ouverture" photo={p.cover} set={(fn, tag) => up((x) => { const y = { photo: x.cover }; fn(y); x.cover = y.photo; }, tag)} hint="À côté du titre. Sans photo, la première de la bande est prise." />
          </Card>
          <Sections sections={p.sections} edit={(fn, tag) => up((x) => fn(x.sections), tag)} />
        </div>
      </div>
    </section>
  );
}

/* ---------- Campagne ---------- */

export const newCreation = (c: Content): Creation => ({ slug: freeSlug(c.creations.map((x) => x.slug), 'Nouvelle campagne'), title: 'Nouvelle campagne', org: '', year: String(new Date().getFullYear()), work: '', text: '', sections: [{ title: 'Logo', caption: '', photos: [] }], video: { title: '', credit: '', youtube: '' }, pro: false });

export function CreationPage({ i }: { i: number }) {
  const { content: c, set, go, toast, published } = useStore();
  const [p, up] = useItem((d) => d.creations, i);
  if (!p) return <Missing what="Campagne" />;
  return (
    <section>
      <Head title={p.title || 'Campagne sans titre'} back={parentOf(p)} actions={
        <PageActions path={`/creations/${p.slug}`} name={p.title} count={p.sections.flatMap((s) => s.photos).length} remove={() => { set((d) => { d.creations.splice(i, 1); }); go(parentOf(p).to); toast(`« ${p.title} » supprimée`); }} />
      } />
      <div class="cols">
        <aside>
          <Card title="Infos">
            <Select label="Où la montrer" value={isPro(p) ? 's:' : 'perso'} options={[{ value: 'perso', label: 'Projets perso, campagnes' }, { value: 's:', label: 'Accueil, autres travaux' }]} onChange={(v) => up((x) => { x.pro = v !== 'perso'; })} wide />
            <Field label="Titre" value={p.title} onChange={(v) => up((x) => rename(x, v, c.creations.filter((_, j) => j !== i).map((x) => x.slug), published(`/creations/${p.slug}`)))} wide max={40} />
            <SlugField value={p.slug} prefix="/creations/" onChange={(v) => up((x) => { x.slug = v; }, 'slug')} />
            <Field label="Année" value={p.year} onChange={(v) => up((x) => { x.year = v; })} />
            <Field label="Structure" value={p.org} onChange={(v) => up((x) => { x.org = v; })} wide />
            <Field label="Réalisations" value={p.work} onChange={(v) => up((x) => { x.work = v; })} placeholder="Logo, chanson, clip" wide />
          </Card>
        </aside>
        <div class="stack">
          <Card title="Présentation">
            <Area label="Texte" rows={4} value={p.text} onChange={(v) => up((x) => { x.text = v; })} hint={RICH} />
          </Card>
          <Card title="Clip">
            <YouTubeField value={p.video.youtube} onChange={(v) => up((x) => { x.video.youtube = v; })} />
            <Field label="Titre" value={p.video.title} onChange={(v) => up((x) => { x.video.title = v; })} />
            <Field label="Ton rôle" value={p.video.credit} onChange={(v) => up((x) => { x.video.credit = v; })} />
          </Card>
          <Sections sections={p.sections} edit={(fn, tag) => up((x) => fn(x.sections), tag)} />
        </div>
      </div>
    </section>
  );
}

/* ---------- Vidéo ---------- */

export const newVideo = (where: { service?: string; pro: boolean }): Video => ({ title: '', subtitle: '', credit: '', year: String(new Date().getFullYear()), youtube: '', link: '', pro: where.pro, ...(where.service ? { service: where.service } : {}) });

/** Fenêtre d'une vidéo. at : rubrique et place dans la rubrique. */
export function VideoSheet({ at, onClose }: { at: Pick<VideoRef, 'c' | 'v'>; onClose: () => void }) {
  const { content: c, set, toast, undo } = useStore();
  const v = c.videos[at.c]?.items[at.v];
  const [picked, setPicked] = useState<{ path: string; file: File } | null>(null);
  if (!v) return null;
  const up: Edit<Video> = (fn, tag) => set((d) => { const x = d.videos[at.c]?.items[at.v]; if (x) fn(x); }, tag);
  const owner = !isPro(v) && c.creations.find((x) => x.video.youtube && x.video.youtube === v.youtube);
  const options: Option[] = [
    ...c.services.items.map((s) => ({ value: `s:${s.id}`, label: s.title, group: 'Prestations' })), { value: 's:', label: 'Autres travaux', group: 'Prestations' },
    ...c.videos.map((x, i) => ({ value: `c:${i}`, label: x.category || 'Sans nom', group: 'Projets perso' })),
  ];
  return (
    <Modal title={v.title || 'Nouvelle vidéo'} onClose={onClose} footer={
      <>
        <button type="button" class="btn l red start" onClick={() => { set((d) => { d.videos[at.c].items.splice(at.v, 1); }, `suppr-${Date.now()}`); onClose(); toast('Vidéo : supprimée', 'ok', { label: 'Annuler', run: undo }); }}><Icon name="trash" size={16} />Supprimer</button>
        <button type="button" class="btn" onClick={onClose}>Terminé</button>
      </>
    }>
      <div class="grid">
        <VideoLinkField youtube={v.youtube} instagram={v.instagram ?? ''} onChange={(yt, ig) => up((y) => { y.youtube = yt; if (ig) y.instagram = ig; else delete y.instagram; if (yt) delete y.file; })} />
        {!v.youtube && <VideoFileField value={v.file ?? ''} onChange={(path, file) => { up((y) => { if (path) y.file = path; else delete y.file; }); setPicked(file ? { path, file } : null); }} />}
        {(v.instagram || v.file) && (
          <div class="wide">
            <OnePhoto label="Image de couverture" none="Ajoute une image" video source={picked && picked.path === v.file ? picked.file : null} photo={v.cover ?? null}
              set={(fn, tag) => up((y) => { const box = { photo: y.cover ?? null }; fn(box); if (box.photo) y.cover = box.photo; else delete y.cover; }, tag)}
              hint="C'est la vignette sur le site. « Prendre dans la vidéo » lit un fichier sur ton ordinateur." />
          </div>
        )}
        <Select label="Où la montrer" wide value={isPro(v) ? `s:${v.service ?? ''}` : `c:${at.c}`} options={options} hint={owner ? `Elle est montrée sur la page de la campagne « ${owner.title} », pas une deuxième fois ici.` : undefined}
          onChange={(w) => { const moves = w.startsWith('c:') && Number(w.slice(2)) !== at.c; set((d) => placeVideo(d, at, w)); if (moves) { toast('Vidéo rangée'); onClose(); } }} />
        <Field label="Titre" value={v.title} onChange={(x) => up((y) => { y.title = x; })} wide max={44} />
        <Field label="Précision" value={v.subtitle} onChange={(x) => up((y) => { y.subtitle = x; })} placeholder="Client, lieu, contexte" wide />
        <Field label="Ton rôle" value={v.credit} onChange={(x) => up((y) => { y.credit = x; })} placeholder="Tournage et montage" />
        <Field label="Année" value={v.year} onChange={(x) => up((y) => { y.year = x; })} />
      </div>
    </Modal>
  );
}
