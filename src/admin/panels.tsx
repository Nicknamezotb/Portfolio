// Écrans du back-office : prestations, projets perso, accueil, clients, à propos, devis, réglages.
import { useState } from 'preact/hooks';
import type { Content, Opening } from '../lib/types';
import { TEXTS } from '../lib/texts';
import { useStore, imgUrl, ytThumb, type Edit } from './store';
import { freeSlug, hasLink, isPro, plural, shelfFor, shownPhotos, swapNear, videoRefs, type VideoRef } from './model';
import { AddTile, Area, Card, ColorField, Confirm, Field, Head, ItemList, LinkField, Moves, Select, Tile, Toggle } from './ui';
import { BandOrder, OnePhoto, PhotoSheet } from './photos';
import { newCreation, newGallery, newProject, newVideo, VideoSheet } from './editors';
import { Icon } from './icons';

const galleryThumb = (g: { photos: any[]; preview?: any[] }) => { const p = g.preview?.[0] ?? g.photos[0]; return p ? imgUrl(p) : undefined; };

/** Petite phrase d'une page. Vide : la phrase d'origine revient. */
function Text({ id, label, hint }: { id: keyof typeof TEXTS; label: string; hint?: string }) {
  const { content, set } = useStore();
  return <Field wide label={label} hint={hint} value={content.texts?.[id] ?? TEXTS[id]} placeholder={TEXTS[id]} onChange={(v) => set((d) => { d.texts = { ...d.texts, [id]: v }; if (v === TEXTS[id]) delete d.texts[id]; })} />;
}

/* ---------- Galeries et vidéos d'une bande ---------- */

function useVideoSheet() {
  const [at, setAt] = useState<Pick<VideoRef, 'c' | 'v'> | null>(null);
  return { openVideo: setAt, sheet: at && <VideoSheet at={at} onClose={() => setAt(null)} /> };
}

function GalleryTiles({ test, badge }: { test: (g: Content['galleries'][number]) => boolean; badge?: (slug: string) => string | undefined }) {
  const { content: c, set, go } = useStore();
  const list = c.galleries.map((g, i) => ({ g, i })).filter(({ g }) => test(g));
  return <>{list.map(({ g, i }, k) => (
    <Tile key={g.slug} img={galleryThumb(g)} title={g.title} meta={g.photos.length ? plural(g.photos.length, 'photo') : 'Vide, pas affichée'} badge={badge?.(g.slug)} onOpen={() => go(`galerie/${i}`)}
      i={k} n={list.length} move={(d) => set((x) => swapNear(x.galleries, i, d, test))} />
  ))}</>;
}

function VideoTiles({ refs, open }: { refs: VideoRef[]; open: (at: VideoRef) => void }) {
  const { set } = useStore();
  const swap = (k: number, d: number) => set((x) => {
    const a = refs[k], b = refs[k + d], v = x.videos[a.c].items[a.v];
    x.videos[a.c].items[a.v] = x.videos[b.c].items[b.v];
    x.videos[b.c].items[b.v] = v;
  });
  return <>{refs.map((r, k) => <Tile film key={`${r.c}-${r.v}`} img={r.video.youtube ? ytThumb(r.video.youtube) : r.video.cover ? imgUrl(r.video.cover) : undefined} title={r.video.title || 'Vidéo sans titre'} meta={hasLink(r.video) ? r.video.subtitle || (r.video.instagram && !r.video.file ? 'Instagram' : 'Vidéo') : 'Lien manquant'} onOpen={() => open(r)} i={k} n={refs.length} move={(d) => swap(k, d)} />)}</>;
}

/* ---------- Prestations ---------- */

export function Prestations() {
  const { content: c, set, go, toast, undo } = useStore();
  const { openVideo, sheet } = useVideoSheet();
  const [edit, setEdit] = useState<number | null>(null);
  const [ask, setAsk] = useState<number | null>(null);
  const items = c.services.items, ids = new Set(items.map((s) => s.id));
  const loose = (x: { pro?: boolean; service?: string }) => isPro(x) && !ids.has(x.service ?? '');
  const looseVideos = videoRefs(c, loose), looseGalleries = c.galleries.filter(loose), looseCreations = c.creations.map((x, i) => ({ x, i })).filter(({ x }) => isPro(x));

  const addVideo = (service: string) => {
    let at = { c: 0, v: 0 };
    set((d) => { const k = shelfFor(d, service); at = { c: k, v: d.videos[k].items.push(newVideo({ service, pro: true })) - 1 }; });
    openVideo(at);
  };
  const addGallery = (service: string) => { const i = c.galleries.length; set((d) => { d.galleries.push(newGallery(d, `s:${service}`)); }); go(`galerie/${i}`); };
  const addService = () => { set((d) => { d.services.items.push({ id: freeSlug([...d.services.items.map((s) => s.id), 'accueil', 'moi', 'perso', 'autres', 'avis', 'ouverture', 'prestations', 'page'], 'nouvelle-prestation'), title: 'Nouvelle prestation', short: '', text: '', color: '#d8dadc' }); }); setEdit(items.length); };
  const projects = (test: (x: Content['projects'][number]) => boolean) => c.projects.map((p, i) => ({ p, i })).filter(({ p }) => isPro(p) && test(p)).map(({ p, i }) => <Tile key={p.slug} img={p.cover ? imgUrl(p.cover) : undefined} title={p.title} meta="Grand projet" onOpen={() => go(`projet/${i}`)} />);

  return (
    <section>
      <Head title="Prestations">Une bande de couleur par prestation sur l'accueil, dans cet ordre. Range dedans les galeries et les vidéos qui la montrent le mieux.</Head>
      <div class="stack">
        {items.map((s, i) => {
          const up: Edit<typeof s> = (fn, tag) => set((d) => fn(d.services.items[i]), tag), on = edit === i;
          const videos = videoRefs(c, (v) => isPro(v) && v.service === s.id), mine = (g: { pro?: boolean; service?: string }) => isPro(g) && g.service === s.id;
          return (
            <section class="card band" key={s.id} style={{ '--c': s.color } as any}>
              <div class="card-head">
                <h2>{s.title || 'Prestation sans titre'}</h2>
                <Moves i={i} n={items.length} move={(d) => { set((x) => { const l = x.services.items; [l[i], l[i + d]] = [l[i + d], l[i]]; }); setEdit(null); }} />
                <button type="button" class="btn small l" aria-expanded={on} onClick={() => setEdit(on ? null : i)}>{on ? 'Fermer' : 'Modifier'}</button>
              </div>
              {on ? (
                <div class="grid edit">
                  <Field label="Titre" value={s.title} onChange={(v) => up((x) => { x.title = v; })} max={44} />
                  <Field label="Nom court" value={s.short} placeholder={s.title} onChange={(v) => up((x) => { x.short = v; })} hint="Dans le sommaire et le formulaire, si le titre est long." />
                  <Area label="Description" rows={2} value={s.text} onChange={(v) => up((x) => { x.text = v; })} placeholder="Une phrase : ce que vous livrez, pour qui." max={130} />
                  <ColorField label="Couleur de la bande" value={s.color} onChange={(v) => up((x) => { x.color = v; })} sample={s.title} hint="Le texte passe tout seul en noir ou en blanc pour rester lisible." />
                  <div class="wide"><button type="button" class="btn small l red" onClick={() => setAsk(i)}><Icon name="trash" size={15} />Supprimer cette prestation</button></div>
                </div>
              ) : s.text && <p class="hint">{s.text}</p>}
              <div class="tiles">
                <GalleryTiles test={mine} />
                {projects((p) => p.service === s.id)}
                <VideoTiles refs={videos} open={openVideo} />
                <AddTile label="Galerie" onClick={() => addGallery(s.id)} />
                <AddTile label="Vidéo" onClick={() => addVideo(s.id)} />
              </div>
            </section>
          );
        })}
        {looseVideos.length + looseGalleries.length + looseCreations.length + c.projects.filter(loose).length > 0 && (
          <Card title="Autres travaux" hint="Rangés dans aucune prestation : ils forment une bande grise à la fin de l’accueil.">
            <div class="tiles wide">
              <GalleryTiles test={loose} />
              {projects(loose)}
              {looseCreations.map(({ x, i }) => <Tile key={x.slug} img={x.sections[0]?.photos[0] && imgUrl(x.sections[0].photos[0])} title={x.title} meta="Campagne" onOpen={() => go(`campagne/${i}`)} />)}
              <VideoTiles refs={looseVideos} open={openVideo} />
            </div>
          </Card>
        )}
        <button type="button" class="btn add" onClick={addService}><Icon name="plus" size={16} />Ajouter une prestation</button>
      </div>
      {sheet}
      {ask !== null && items[ask] && (
        <Confirm title={`Supprimer « ${items[ask].title} » ?`} text="Ses galeries et ses vidéos restent sur le site, dans « Autres travaux », en attendant que tu les ranges ailleurs." label="Supprimer" onClose={() => setAsk(null)}
          onYes={() => { set((d) => { d.services.items.splice(ask, 1); }); setEdit(null); toast('Prestation supprimée', 'ok', { label: 'Annuler', run: undo }); }} />
      )}
    </section>
  );
}

/* ---------- Projets perso ---------- */

export function Perso() {
  const { content: c, set, go, toast, undo } = useStore();
  const { openVideo, sheet } = useVideoSheet();
  const [edit, setEdit] = useState<number | null>(null);
  const perso = (x: { pro?: boolean }) => !isPro(x);
  const trips = c.galleries.filter((g) => perso(g) && g.photos.length);
  const inCreation = new Set(c.creations.map((x) => x.video.youtube).filter(Boolean));
  const add = (kind: 'galleries' | 'projects' | 'creations', route: string, make: (d: Content) => any) => { const i = c[kind].length; set((d) => { (d[kind] as any[]).push(make(d)); }); go(`${route}/${i}`); };
  const addVideo = (k: number) => { set((d) => { d.videos[k].items.push(newVideo({ pro: false })); }); openVideo({ c: k, v: c.videos[k].items.length }); };
  // rubriques vides : montrées aussi, pour pouvoir les remplir ou les supprimer
  const shelves = c.videos.map((cat, k) => ({ cat, k })).filter(({ cat }) => !cat.items.length || cat.items.some(perso));

  return (
    <section>
      <Head title="Projets perso">Tes voyages, tes films et tes campagnes. Une bande de couleur par voyage, dans cet ordre.</Head>
      <div class="stack">
        <Card title="Voyages">
          <div class="tiles wide">
            <GalleryTiles test={perso} badge={(s) => (s === (c.home.featured || trips[0]?.slug) ? 'En premier' : undefined)} />
            <AddTile label="Voyage" onClick={() => add('galleries', 'galerie', (d) => newGallery(d, 'perso'))} />
          </div>
          {trips.length > 1 && <Select label="Montrer en premier, en plus grand" value={c.home.featured} onChange={(v) => set((d) => { d.home.featured = v; })} options={trips.map((g) => ({ value: g.slug, label: g.title }))} />}
          <Text id="perso" label="Phrase en haut de la page" />
        </Card>
        <Card title="Grands projets" hint="Une page à part, avec un texte, un film et des photos.">
          <div class="tiles wide">
            {c.projects.map((p, i) => ({ p, i })).filter(({ p }) => perso(p)).map(({ p, i }) => <Tile key={p.slug} img={p.cover ? imgUrl(p.cover) : p.sections[0]?.photos[0] ? imgUrl(p.sections[0].photos[0]) : undefined} title={p.title} meta={p.date} onOpen={() => go(`projet/${i}`)} />)}
            <AddTile label="Projet" onClick={() => add('projects', 'projet', newProject)} />
          </div>
        </Card>
        {shelves.map(({ cat, k }) => {
          const refs = videoRefs(c, (v, i) => i === k && perso(v)), on = edit === k, hidden = refs.length > 0 && refs.every((r) => inCreation.has(r.video.youtube));
          return (
            <section class="card band" key={k} style={{ '--c': hidden ? 'transparent' : cat.color || '#16201d' } as any}>
              <div class="card-head"><h2>{cat.category || 'Films'}</h2><button type="button" class="btn small l" onClick={() => setEdit(on ? null : k)}>{on ? 'Fermer' : 'Modifier'}</button></div>
              {hidden && <p class="hint">Ces clips sont déjà sur la page de leur campagne : ils n'ont pas de bande à eux.</p>}
              {on && (
                <div class="grid edit">
                  <Field label="Titre de la bande" value={cat.category} onChange={(v) => set((d) => { d.videos[k].category = v; })} />
                  <Field label="Précision" value={cat.text} onChange={(v) => set((d) => { d.videos[k].text = v; })} placeholder="Dolomites, Bavière, Pérou" />
                  <ColorField label="Couleur de la bande" value={cat.color ?? '#16201d'} onChange={(v) => set((d) => { d.videos[k].color = v; })} sample={cat.category} />
                  {!cat.items.length && <div class="wide"><button type="button" class="btn small l red" onClick={() => { set((d) => { d.videos.splice(k, 1); }); setEdit(null); toast('Bande supprimée', 'ok', { label: 'Annuler', run: undo }); }}><Icon name="trash" size={15} />Supprimer cette bande</button></div>}
                </div>
              )}
              <div class="tiles"><VideoTiles refs={refs} open={openVideo} /><AddTile label="Film" onClick={() => addVideo(k)} /></div>
            </section>
          );
        })}
        <button type="button" class="btn add" onClick={() => { set((d) => { d.videos.push({ category: 'Nouveaux films', text: '', color: '#16201d', items: [] }); }); setEdit(c.videos.length); }}><Icon name="plus" size={16} />Ajouter une bande de films</button>
        <Card title="Campagnes étudiantes">
          <div class="tiles wide">
            {c.creations.map((x, i) => ({ x, i })).filter(({ x }) => perso(x)).map(({ x, i }) => { const p = x.sections.flatMap((s) => s.photos)[0]; return <Tile key={x.slug} img={p && imgUrl(p)} title={x.title} meta={x.year} onOpen={() => go(`campagne/${i}`)} />; })}
            <AddTile label="Campagne" onClick={() => add('creations', 'campagne', newCreation)} />
          </div>
          <Text id="campaigns" label="Phrase sous le titre" />
        </Card>
      </div>
      {sheet}
    </section>
  );
}

/* ---------- Accueil ---------- */

const NamePreview = ({ tall }: { tall?: boolean }) => {
  const { content: c } = useStore();
  const [first, ...rest] = c.settings.name.trim().split(/\s+/);
  return <span class={`over-name${tall ? ' tall' : ''}`}><b>{first} {tall && <br />}{rest.join(' ')}</b></span>;
};

export function Accueil() {
  const { content: c, set, go } = useStore();
  const h = c.home;
  const slide = (up: Edit<Opening>, key: 'wide' | 'tall'): Edit<{ photo: Opening['wide'] }> => (fn, tag) => up((x) => { const y = { photo: x[key] }; fn(y); x[key] = y.photo; }, tag);
  return (
    <section>
      <Head title="Accueil">De haut en bas, comme sur le site.</Head>
      <div class="stack">
        <Card title="Ouverture" hint="Les photos plein écran, qui se succèdent toutes les 6,5 secondes. Quatre suffisent.">
          <div class="field wide">
            <ItemList
              items={h.opening} edit={(fn, tag) => set((d) => fn(d.home.opening), tag)} name="Photo d’ouverture" addLabel="Ajouter une photo"
              title={(o) => o.title || 'Sans titre'} meta={(o, i) => (!o.wide && !o.tall ? 'Photo manquante' : i ? '' : 'La première qu’on voit')} thumb={(o) => { const p = o.wide ?? o.tall; return p ? imgUrl(p) : undefined; }}
              create={(): Opening => ({ title: '', link: '', color: '#1b1c1f', wide: null, tall: null })}
              render={(o, up) => (
                <div class="grid">
                  <div class="wide pair">
                    <OnePhoto label="Sur ordinateur" photo={o.wide} aspect={16 / 9} set={slide(up, 'wide')} hint={o.wide && o.wide.w < 1600 ? <b class="warn">Photo un peu petite : elle peut paraître floue sur un grand écran.</b> : 'Une photo horizontale, sombre en bas à gauche de préférence.'}><NamePreview /></OnePhoto>
                    <OnePhoto label="Sur téléphone" photo={o.tall} aspect={9 / 19.5} set={slide(up, 'tall')} hint="Une photo verticale."><NamePreview tall /></OnePhoto>
                  </div>
                  <Field label="Légende" value={o.title} onChange={(v) => up((x) => { x.title = v; })} placeholder="Concert IsepBand" max={32} />
                  <LinkField label="Ouvre la page" value={o.link} onChange={(v) => up((x) => { x.link = v; })} none="À choisir" />
                  <ColorField plain label="Couleur en attendant la photo" value={o.color} from={o.wide ?? o.tall} onChange={(v) => up((x) => { x.color = v; })} hint="Sombre, pour que le nom blanc se lise tout de suite." />
                </div>
              )}
            />
          </div>
          <Field label="Au-dessus du nom" value={h.kicker} onChange={(v) => set((d) => { d.home.kicker = v; })} wide max={48} />
        </Card>
        <Card title="Qui je suis" hint="Avec le portrait de la page « À propos ».">
          <Area label="Texte" rows={3} value={h.intro} onChange={(v) => set((d) => { d.home.intro = v; })} max={300} />
          <div class="field wide">
            <span class="label">Chiffres</span>
            <ItemList items={h.stats} edit={(fn, tag) => set((d) => fn(d.home.stats), tag)} name="Chiffre" addLabel="Ajouter un chiffre" title={(s) => (s.value ? `${s.value} ${s.label}` : s.label || 'Vide, pas affiché')} create={() => ({ value: '', label: '' })}
              render={(s, up) => <div class="grid"><Field label="Chiffre" value={s.value} onChange={(v) => up((x) => { x.value = v; })} placeholder="50+" /><Field label="Légende" value={s.label} onChange={(v) => up((x) => { x.label = v; })} placeholder="événements" /></div>} />
          </div>
        </Card>
        <Card title="Prestations"><p class="hint wide">Les bandes de couleur se règlent dans <button type="button" class="lien" onClick={() => go('prestations')}>Prestations</button>, les logos dans <button type="button" class="lien" onClick={() => go('clients')}>Logos clients</button>.</p></Card>
        <Card title="Avis clients" hint="Chaque avis s’affiche sur l’accueil, dans la bande de sa prestation. Recopie-les mot pour mot, avec l’accord du client.">
          <div class="field wide">
            <ItemList items={h.reviews} edit={(fn, tag) => set((d) => fn(d.home.reviews), tag)} name="Avis" addLabel="Ajouter un avis" empty="Aucun avis pour l’instant." title={(r) => r.name || 'Avis sans nom'} meta={(r) => [r.role, c.services.items.find((s) => s.id === r.service)?.title].filter(Boolean).join(', ')} create={() => ({ name: '', role: '', service: '', text: '' })}
              render={(r, up) => (
                <div class="grid">
                  <Area label="Avis" rows={4} value={r.text} onChange={(v) => up((x) => { x.text = v; })} />
                  <Field label="Nom" value={r.name} onChange={(v) => up((x) => { x.name = v; })} />
                  <Field label="Fonction" value={r.role} onChange={(v) => up((x) => { x.role = v; })} placeholder="Responsable communication, ISEP" />
                  <Select label="Prestation" value={r.service} onChange={(v) => up((x) => { x.service = v; })} options={[{ value: '', label: 'Aucune (sous ta présentation)' }, ...c.services.items.map((s) => ({ value: s.id, label: s.title }))]} />
                </div>
              )} />
          </div>
        </Card>
        <Card title="Fin de page"><Text id="persoHome" label="Sous « Et mes projets perso »" /></Card>
        <Card title="Google et partages">
          <Area label="Description du site" rows={2} value={h.tagline} onChange={(v) => set((d) => { d.home.tagline = v; })} hint="Sous le nom du site dans Google, et quand on partage l’adresse." max={165} />
        </Card>
      </div>
    </section>
  );
}

/* ---------- Clients ---------- */

export function Clients() {
  const { content: c, set } = useStore();
  return (
    <Page title="Logos clients" text="« Ils m’ont fait confiance », sur l’accueil et sur « À propos ». L’ordre ici est celui du site.">
      <Card>
        <div class="field wide">
          <ItemList items={c.clients} edit={(fn, tag) => set((d) => fn(d.clients), tag)} name="Client" addLabel="Ajouter un client" contain title={(x) => x.name || 'Client sans nom'} meta={(x) => (x.logo ? x.url.replace(/^https?:\/\/(www\.)?|\/$/g, '') : 'Logo manquant, pas affiché')} thumb={(x) => (x.logo ? imgUrl(x.logo) : undefined)}
            create={() => ({ name: '', url: '', logo: null, mono: false })}
            render={(x, up) => (
              <div class={`grid${x.mono ? ' mono' : ''}`}>
                <OnePhoto logo label="Logo" photo={x.logo} set={(fn, tag) => up((y) => { const z = { photo: y.logo }; fn(z); y.logo = z.photo; }, tag)} none="PNG transparent" hint="PNG à fond transparent. Un JPG garderait son fond blanc." />
                <div class="grid one-col">
                  <Field label="Nom" value={x.name} onChange={(v) => up((y) => { y.name = v; })} />
                  <Field label="Site web" type="url" value={x.url} onChange={(v) => up((y) => { y.url = v; })} placeholder="https://" />
                  <Toggle label="Passer le logo en noir" checked={!!x.mono} onChange={(v) => up((y) => { y.mono = v; })} hint="Pour un logo blanc, invisible sur fond clair." />
                </div>
              </div>
            )} />
        </div>
      </Card>
    </Page>
  );
}

const Page = ({ title, text, children }: { title: string; text?: string; children: any }) => <section><Head title={title}>{text}</Head><div class="stack">{children}</div></section>;

/* ---------- À propos ---------- */

export function APropos() {
  const { content: c, set } = useStore(), a = c.about;
  return (
    <Page title="À propos" text="Ta page de présentation. Vouvoie le visiteur.">
      <Card>
        <OnePhoto label="Ta photo" photo={a.photo} set={(fn, tag) => set((d) => { const y = { photo: d.about.photo }; fn(y); d.about.photo = y.photo; }, tag)} hint="Montrée en entier, ici et sur l’accueil. Une photo verticale où on voit ton visage." />
        <div class="grid one-col">
          <Field label="Titre" value={a.title} onChange={(v) => set((d) => { d.about.title = v; })} max={44} />
          <Area label="Texte" rows={13} value={a.text} onChange={(v) => set((d) => { d.about.text = v; })} hint="Une ligne vide sépare deux paragraphes. **Deux étoiles** autour d’un mot le mettent en gras." />
        </div>
      </Card>
      <Card title="Les deux bandes du bas">
        <Text id="aboutPro" label="Sous « Pour vous »" />
        <Text id="aboutPerso" label="Sous « Pour moi »" />
      </Card>
    </Page>
  );
}

/* ---------- Devis ---------- */

export function Devis() {
  const { content: c, set } = useStore(), sv = c.services;
  return (
    <Page title="Devis et questions" text="La page où on te demande un devis.">
      <Card title="Formulaire">
        <Text id="devis" label="Sous le titre" />
        <Field label="Mention sur les tarifs" value={sv.note} onChange={(v) => set((d) => { d.services.note = v; })} wide />
      </Card>
      <Card title="Comment ça se passe">
        <div class="field wide">
          <ItemList items={sv.steps} edit={(fn, tag) => set((d) => fn(d.services.steps), tag)} name="Étape" addLabel="Ajouter une étape" title={(s, i) => `${i + 1}. ${s.title || 'Étape sans titre'}`} create={() => ({ title: '', text: '' })}
            render={(s, up) => <div class="grid"><Field wide label="Titre" value={s.title} onChange={(v) => up((x) => { x.title = v; })} /><Area label="Texte" rows={2} value={s.text} onChange={(v) => up((x) => { x.text = v; })} max={130} /></div>} />
        </div>
      </Card>
      <Card title="Questions fréquentes" hint="Google peut aussi les montrer dans ses résultats.">
        <div class="field wide">
          <ItemList items={c.home.faq} edit={(fn, tag) => set((d) => fn(d.home.faq), tag)} name="Question" addLabel="Ajouter une question" title={(f) => f.q || 'Question vide'} create={() => ({ q: '', a: '' })}
            render={(f, up) => <div class="grid"><Field wide label="Question" value={f.q} onChange={(v) => up((x) => { x.q = v; })} /><Area label="Réponse" rows={4} value={f.a} onChange={(v) => up((x) => { x.a = v; })} /></div>} />
        </div>
      </Card>
    </Page>
  );
}

/* ---------- Réglages ---------- */

const THEMES = {
  'Gris clair': { bg: '#f2f2f0', text: '#131417', accent: '#2b5bd0' },
  Blanc: { bg: '#ffffff', text: '#111214', accent: '#2b5bd0' },
  Sable: { bg: '#f3efe6', text: '#1c1914', accent: '#8a4b22' },
  Nuit: { bg: '#15161a', text: '#f2f2f0', accent: '#7ea2ff' },
};
const FONTS = [['sans', 'Nette', "'Archivo Variable'", 600], ['serif', 'Élégante', "'Instrument Serif'", 400], ['bebas', 'Majuscules', "'Bebas Neue'", 400]] as const;

export function Reglages() {
  const { content: c, set } = useStore(), s = c.settings, l = c.legal;
  const legal = (k: keyof typeof l) => (v: string) => set((d) => { d.legal[k] = v; });
  return (
    <Page title="Réglages">
      <Card title="Identité et contact">
        <Field label="Nom" value={s.name} onChange={(v) => set((d) => { d.settings.name = v; })} />
        <Field label="E-mail" type="email" value={s.email} onChange={(v) => set((d) => { d.settings.email = v.trim(); })} hint="Jamais écrit en clair sur le site : un bouton le copie." />
        <Field wide label="Formulaire (identifiant Formspree)" value={s.formspreeId} onChange={(v) => set((d) => { d.settings.formspreeId = v.replace(/.*\/f\//, '').trim(); })} hint="C’est lui qui t’envoie les demandes de devis. Vide, le bouton ouvre la messagerie du visiteur." />
      </Card>
      <Card title="Bas de page">
        <Text id="footerAsk" label="Invitation" />
        <Text id="footerLine" label="Sous le logo" />
        <div class="field wide">
          <span class="label">Réseaux</span>
          <ItemList items={s.socials} edit={(fn, tag) => set((d) => fn(d.settings.socials), tag)} name="Réseau" addLabel="Ajouter un réseau" title={(x) => x.label || 'Sans nom'} meta={(x) => x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)} create={() => ({ label: '', url: 'https://' })}
            render={(x, up) => <div class="grid"><Field label="Nom" value={x.label} onChange={(v) => up((y) => { y.label = v; })} /><Field label="Lien" type="url" value={x.url} onChange={(v) => up((y) => { y.url = v; })} /></div>} />
        </div>
      </Card>
      <Card title="Mentions légales" hint="Obligatoires pour un site professionnel.">
        <Field label="Nom" value={l.name} onChange={legal('name')} />
        <Field label="Statut" value={l.status} onChange={legal('status')} />
        <Field label="SIRET" value={l.siret} onChange={legal('siret')} />
        <Field label="Adresse" value={l.address} onChange={legal('address')} />
        <Field wide label="Hébergeur" value={l.host} onChange={legal('host')} />
      </Card>
      <Card title="Apparence">
        <div class="field wide">
          <span class="label">Thème</span>
          <div class="themes">{Object.entries(THEMES).map(([name, t]) => <button type="button" class={s.theme.bg === t.bg ? 'on' : ''} style={{ background: t.bg, color: t.text }} aria-pressed={s.theme.bg === t.bg} onClick={() => set((d) => { d.settings.theme = { ...t }; })}><i style={{ background: t.accent }} />{name}</button>)}</div>
        </div>
        <div class="field wide">
          <span class="label">Police des titres</span>
          <div class="themes">{FONTS.map(([id, name, family, w]) => <button type="button" class={(s.titleFont ?? 'sans') === id ? 'on' : ''} aria-pressed={(s.titleFont ?? 'sans') === id} style={{ fontFamily: family, fontWeight: w, fontSize: '19px' }} onClick={() => set((d) => { d.settings.titleFont = id; })}>{name}</button>)}</div>
        </div>
        <div class="trio wide">
        <ColorField plain label="Fond" value={s.theme.bg} onChange={(v) => set((d) => { d.settings.theme.bg = v; })} />
        <ColorField plain label="Texte" value={s.theme.text} onChange={(v) => set((d) => { d.settings.theme.text = v; })} />
        <ColorField plain label="Boutons et liens" value={s.theme.accent} onChange={(v) => set((d) => { d.settings.theme.accent = v; })} />
        </div>
      </Card>
      {!!c.archive?.length && (
        <Card title="Photos mises de côté" hint="Elles ne s’affichent nulle part, mais restent dans « Photos du site ». Retire-les pour les supprimer pour de bon.">
          <div class="field wide"><BandOrder list={c.archive} auto={false} change={(fn) => set((d) => { d.archive = fn(d.archive ?? []); })} /></div>
        </Card>
      )}
    </Page>
  );
}

/* ---------- Descriptions ---------- */

/** Les photos les plus visibles encore sans description, l'une après l'autre. */
export function Descriptions() {
  const { content, go } = useStore();
  // la liste ne bouge pas pendant qu'on écrit
  const [srcs] = useState(() => shownPhotos(content).filter((p) => !p.alt?.trim()).map((p) => p.src));
  const [src, setSrc] = useState(srcs[0]);
  const all = new Map(shownPhotos(content).map((p) => [p.src, p]));
  const list = srcs.map((s) => all.get(s)!).filter(Boolean), left = list.filter((p) => !p.alt?.trim()).length;
  return (
    <Page title="Décrire les photos" text={left ? `${plural(left, 'photo des bandes attend', 'photos des bandes attendent')} une description. Une phrase suffit, dans l’ordre que tu veux.` : 'Toutes les photos des bandes ont une description.'}>
      {list.length > 0 && (
        <div class="card">
          <div class="pgrid">{list.map((p, i) => <button type="button" key={p.src} class="ptile" style={{ '--r': (p.w / p.h).toFixed(4) } as any} onClick={() => setSrc(p.src)} aria-label={`Décrire la photo ${i + 1}`}><img src={imgUrl(p)} alt="" loading="lazy" />{p.alt?.trim() && <span class="rank"><Icon name="check" size={13} /></span>}</button>)}</div>
        </div>
      )}
      {src && list.length > 0 && <PhotoSheet photos={list} src={src} go={setSrc} onClose={() => (left ? setSrc('') : go('bureau'))} title={`${list.findIndex((p) => p.src === src) + 1} sur ${list.length}`} />}
    </Page>
  );
}
