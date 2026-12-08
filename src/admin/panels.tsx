import type { Content } from '../lib/types';
import { useStore, slugify } from './store';
import { cropCss } from './ui';
import { GRID, ASPECT } from '../lib/layout';
import { Panel, Card, Field, Area, Toggle, ColorField, SlugField, YouTubeField, ItemList, PhotoManager, SectionsEditor, Cropper } from './ui';
import { Icon } from './icons';
import { useState } from 'preact/hooks';
import type { Gallery } from '../lib/types';

/* ---------- Pro / perso ---------- */

const isPro = (x: { pro?: boolean }) => x.pro !== false;
/** Mention ajoutée au résumé d'un élément perso dans les listes. */
const persoTag = (x: { pro?: boolean }) => (isPro(x) ? '' : 'Perso');
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

/** Interrupteur Pro / Perso d'un élément (galerie, vidéo, création, projet). */
function ProSwitch({ item, up }: { item: { pro?: boolean }; up: (fn: (x: any) => void) => void }) {
  const pro = isPro(item);
  return (
    <div class="field wide">
      <span class="label">Rangement</span>
      <div class="seg">
        <button type="button" class={pro ? 'active' : ''} onClick={() => up((x) => (x.pro = true))}>Prestation pro</button>
        <button type="button" class={!pro ? 'active' : ''} onClick={() => up((x) => (x.pro = false))}>Projet perso</button>
      </div>
      <span class="hint">
        {pro
          ? 'Affiché dans les pages Photo / Vidéo / Créations et sur l’accueil.'
          : 'Affiché seulement dans la page « Projets personnels » (lien en bas des pages et dans le pied de page).'}
      </span>
    </div>
  );
}

const THEMES = {
  Clair: { bg: '#f5f3ee', text: '#17181c', accent: '#3f6a91' },
  Sombre: { bg: '#14151a', text: '#f2efe9', accent: '#6e9fc1' },
  Papier: { bg: '#efeae0', text: '#2a2620', accent: '#9a5b32' },
  Blanc: { bg: '#ffffff', text: '#111111', accent: '#111111' },
};

/* ---------- Général ---------- */

export function General() {
  const { content: c, set } = useStore();
  const s = c.settings;
  return (
    <Panel title="Général" intro="Identité, coordonnées, réseaux et apparence du site.">
      <Card title="Identité">
        <Field label="Nom" value={s.name} onChange={(v) => set((d) => (d.settings.name = v))} />
        <Field label="Métier" value={s.role} onChange={(v) => set((d) => (d.settings.role = v))} placeholder="Photographe · Vidéaste" />
      </Card>

      <Card title="Contact">
        <Field label="E-mail" type="email" value={s.email} onChange={(v) => set((d) => (d.settings.email = v))} />
        <Field
          label="Identifiant Formspree"
          value={s.formspreeId}
          onChange={(v) => set((d) => (d.settings.formspreeId = v.replace(/.*\/f\//, '').trim()))}
          placeholder="ex. xyzabcd"
          hint={<>Optionnel. Crée un formulaire gratuit sur <a href="https://formspree.io" target="_blank">formspree.io</a> et colle son ID. Sans ID, le formulaire ouvre la messagerie du visiteur.</>}
        />
        <Field label="Zone d'intervention" value={s.zone ?? ''} onChange={(v) => set((d) => (d.settings.zone = v))} placeholder="Basé à Paris · déplacements partout en France" wide hint="Affichée sur les pages Services, Contact et À propos." />
      </Card>

      <Card title="Mentions légales">
        <Field label="Nom (éditeur du site)" value={c.legal?.name ?? ''} onChange={(v) => set((d) => (d.legal.name = v))} />
        <Field label="Statut" value={c.legal?.status ?? ''} onChange={(v) => set((d) => (d.legal.status = v))} placeholder="Entrepreneur individuel (micro-entreprise)" />
        <Field label="SIRET" value={c.legal?.siret ?? ''} onChange={(v) => set((d) => (d.legal.siret = v))} />
        <Field label="Adresse" value={c.legal?.address ?? ''} onChange={(v) => set((d) => (d.legal.address = v))} placeholder="5 rue …, 75014 Paris" />
        <Field label="Hébergeur" value={c.legal?.host ?? ''} onChange={(v) => set((d) => (d.legal.host = v))} wide hint="Obligatoires pour un site professionnel. Affichées sur la page « Mentions légales » (lien dans le pied de page)." />
      </Card>

      <Card title="Réseaux sociaux">
        <div class="field wide">
          <ItemList
            items={s.socials}
            onChange={(v) => set((d) => (d.settings.socials = v))}
            title={(x) => x.label || 'Sans nom'}
            meta={(x) => x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}
            create={() => ({ label: 'Nouveau réseau', url: 'https://' })}
            addLabel="Ajouter un réseau"
            render={(x, up) => (
              <div class="grid">
                <Field label="Nom affiché" value={x.label} onChange={(v) => up((y) => (y.label = v))} />
                <Field label="Lien" type="url" value={x.url} onChange={(v) => up((y) => (y.url = v))} />
              </div>
            )}
          />
        </div>
      </Card>

      <Card title="Apparence">
        <div class="field wide">
          <span class="label">Thèmes prêts à l'emploi</span>
          <div class="themes">
            {Object.entries(THEMES).map(([name, t]) => (
              <button
                type="button"
                class={`theme${s.theme.bg === t.bg && s.theme.text === t.text ? ' active' : ''}`}
                style={{ background: t.bg, color: t.text }}
                onClick={() => set((d) => (d.settings.theme = { ...t }))}
              >
                <span style={{ background: t.accent }} />
                {name}
              </button>
            ))}
          </div>
        </div>
        <div class="field wide">
          <span class="label">Police des titres</span>
          <div class="seg">
            <button type="button" class={(s.titleFont ?? 'sans') === 'sans' ? 'active' : ''} onClick={() => set((d) => (d.settings.titleFont = 'sans'))}>
              <span style={{ fontFamily: "'Inter Variable', sans-serif", fontWeight: 640, letterSpacing: '-.03em', fontSize: '15px' }}>Comme ton nom</span>
            </button>
            <button type="button" class={s.titleFont === 'serif' ? 'active' : ''} onClick={() => set((d) => (d.settings.titleFont = 'serif'))}>
              <span style={{ fontFamily: "'Instrument Serif', serif", fontSize: '18px' }}>Élégante</span>
            </button>
            <button type="button" class={s.titleFont === 'bebas' ? 'active' : ''} onClick={() => set((d) => (d.settings.titleFont = 'bebas'))}>
              <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: '18px', letterSpacing: '.03em' }}>MAJUSCULES</span>
            </button>
          </div>
          <span class="hint">« Comme ton nom » : titres dans la même police grasse et resserrée que ton nom. « Élégante » : titres à empattements, avec un mot en italique. « Majuscules » : l'ancien style.</span>
        </div>
        <ColorField label="Fond" value={s.theme.bg} onChange={(v) => set((d) => (d.settings.theme.bg = v))} />
        <ColorField label="Texte" value={s.theme.text} onChange={(v) => set((d) => (d.settings.theme.text = v))} />
        <ColorField label="Accent" value={s.theme.accent} onChange={(v) => set((d) => (d.settings.theme.accent = v))} />
        <div class="field preview" style={{ background: s.theme.bg, color: s.theme.text }}>
          <span class="pv-title">Aperçu</span>
          <span>Texte courant <a style={{ color: s.theme.accent }}>et un lien</a></span>
        </div>
        <Toggle
          label="Photos de démonstration"
          hint="Tant qu'une galerie est vide, afficher des photos d'exemple. À désactiver une fois tes vraies photos ajoutées."
          checked={s.demoPhotos}
          onChange={(v) => set((d) => (d.settings.demoPhotos = v))}
        />
      </Card>
    </Panel>
  );
}

/* ---------- Accueil ---------- */

function HeroPreview() {
  const { content: c, imgUrl } = useStore();
  const h = c.home;
  const [first, ...rest] = c.settings.name.trim().split(/\s+/);
  const t = c.settings.theme;
  const slide = h.heroSlides.find((s) => s.photo);
  const photo = slide?.photo ?? h.heroPhoto;
  const bg = photo ? imgUrl(photo, false) : 'https://picsum.photos/seed/hero-cover/1200/800';
  return (
    <div class={`hero-preview side-${h.heroSide}`} style={{ '--bg': t.bg, '--text': t.text, '--accent': t.accent, '--shade': String((h.heroOpacity ?? 55) / 100) } as any}>
      <img src={bg} alt="" style={cropCss(photo?.crop)} />
      <div class="hp-veil" />
      <div class="hp-text">
        <span class="hp-kicker">{c.settings.role}</span>
        <span class={`hp-name${c.settings.titleFont === 'bebas' ? ' bebas' : ''}`}>{first} {rest.join(' ')}</span>
        <span class="hp-tag">{h.tagline}</span>
        <span class="hp-btn">Demander un devis</span>
      </div>
      {slide?.caption && <span class="hp-cap">{slide.caption}</span>}
    </div>
  );
}

export function Home() {
  const { content: c, set, imgUrl } = useStore();
  const h = c.home;
  // La 1re photo du défilement sert aussi de photo d'accueil de secours (heroPhoto)
  const setSlides = (v: typeof h.heroSlides) =>
    set((d) => {
      d.home.heroSlides = v;
      d.home.heroPhoto = v.find((s) => s.photo)?.photo ?? null;
    });
  return (
    <Panel title="Accueil" intro="La première chose que voient tes visiteurs. Les blocs s'affichent dans l'ordre de cette page.">
      <Card title="Écran d'arrivée">
        <div class="field wide">
          <span class="label">Aperçu</span>
          <HeroPreview />
          <span class="hint">Aperçu indicatif (1re photo). Le rendu exact est visible sur le site après publication.</span>
        </div>
        <div class="field wide">
          <span class="label">Photos qui défilent</span>
          <span class="hint">Elles passent en fondu toutes les 6 secondes. Choisis des photos horizontales dont le sujet est du côté opposé au texte. La légende s'écrit en italique dans le coin.</span>
          <ItemList
            items={h.heroSlides}
            onChange={setSlides}
            title={(s) => s.caption || 'Sans légende'}
            meta={(s) => (s.photo ? '' : 'Pas encore de photo')}
            thumb={(s) => (s.photo ? imgUrl(s.photo) : undefined)}
            create={() => ({ photo: null, caption: '' })}
            addLabel="Ajouter une photo"
            render={(s, up) => (
              <div class="grid">
                <PhotoManager label="Photo" single compact aspect={ASPECT.hero} photos={s.photo ? [s.photo] : []} onChange={(p) => up((x) => (x.photo = p[0] ?? null))} />
                <Field label="Légende (optionnelle)" value={s.caption} onChange={(v) => up((x) => (x.caption = v))} placeholder="ex. un concert à l’ISEP" wide />
              </div>
            )}
          />
        </div>
        <Area label="Phrase d'accroche" rows={2} value={h.tagline} onChange={(v) => set((d) => (d.home.tagline = v))} />
        <label class="field">
          <span class="label">Côté du texte</span>
          <div class="seg">
            {(['left', 'right'] as const).map((s) => (
              <button type="button" class={h.heroSide === s ? 'active' : ''} onClick={() => set((d) => (d.home.heroSide = s))}>
                {s === 'left' ? '← Gauche' : 'Droite →'}
              </button>
            ))}
          </div>
        </label>
        <label class="field">
          <span class="label">Assombrissement derrière le texte : {h.heroOpacity} %</span>
          <input type="range" min="0" max="100" step="5" value={h.heroOpacity} onInput={(e) => set((d) => (d.home.heroOpacity = Number(e.currentTarget.value)))} />
          <span class="hint">Dégradé sombre sous le texte blanc. Monte-le si les photos sont claires et le texte peu lisible.</span>
        </label>
      </Card>

      <Card title="Prestations">
        <p class="hint wide">Les cartes reprennent tes offres de l'onglet « Services » (titre, texte et photo d'exemple). Une offre sans exemple a une carte sans photo.</p>
      </Card>

      <Card title="Photographie">
        <Area label="Texte" rows={3} value={h.showcase.text} onChange={(v) => set((d) => (d.home.showcase.text = v))} />
        <PhotoManager
          label="Mosaïque de photos"
          photos={h.showcase.photos}
          columns={4}
          onChange={(p) => set((d) => (d.home.showcase.photos = p))}
          hint="Tes meilleures photos pro, 8 à 12 idéalement. Glisse-les pour changer l'ordre. « Choisir parmi les photos du site » pour reprendre celles des galeries. "
        />
      </Card>

      <Card title="Vidéo mise en avant (showreel)">
        <YouTubeField label="Vidéo YouTube" value={h.showreel.youtube} onChange={(v) => set((d) => (d.home.showreel.youtube = v))} />
        <Field label="Titre" value={h.showreel.title} onChange={(v) => set((d) => (d.home.showreel.title = v))} placeholder="Showreel 2026" wide />
        <Area label="Texte (optionnel)" rows={2} value={h.showreel.text} onChange={(v) => set((d) => (d.home.showreel.text = v))} />
        <p class="hint wide">Sans vidéo, le bloc n'apparaît pas.</p>
      </Card>

      <Card title="Avis clients">
        <div class="field wide">
          <span class="hint">Le bloc « Ce qu'ils en disent » n'apparaît que quand il y a au moins un avis. Recopie les avis mot pour mot, avec l'accord du client.</span>
          <ItemList
            items={h.reviews}
            onChange={(v) => set((d) => (d.home.reviews = v))}
            title={(r) => r.name || 'Avis sans nom'}
            meta={(r) => join(r.role, r.service)}
            create={() => ({ name: '', role: '', service: '', text: '' })}
            addLabel="Ajouter un avis"
            render={(r, up) => (
              <div class="grid">
                <Field label="Nom" value={r.name} onChange={(v) => up((x) => (x.name = v))} placeholder="ex. Marie Dupont" />
                <Field label="Fonction (optionnelle)" value={r.role} onChange={(v) => up((x) => (x.role = v))} placeholder="ex. Responsable com, ISEP" />
                <Field label="Prestation" value={r.service} onChange={(v) => up((x) => (x.service = v))} placeholder="ex. Aftermovie" wide />
                <Area label="Avis" rows={4} value={r.text} onChange={(v) => up((x) => (x.text = v))} />
              </div>
            )}
          />
        </div>
      </Card>

      <Card title="À la une">
        <label class="field wide">
          <span class="label">Projet mis en avant</span>
          <select value={c.home.featured} onChange={(e) => set((d) => (d.home.featured = e.currentTarget.value))}>
            {c.projects.map((p) => <option value={p.slug}>{p.title}</option>)}
          </select>
          <span class="hint">Grand panneau sous les logos clients. Titré « À la une » pour un projet pro, « Projet personnel » sinon. Les projets se gèrent dans l'onglet « Projets ».</span>
        </label>
      </Card>

      <Card title="À propos : chiffres">
        <div class="field wide">
          <span class="hint">Sous ta présentation (titre, photo et 2 premiers paragraphes de l'onglet « À propos »). Un chiffre vide n'est pas affiché : mets seulement des chiffres vrais.</span>
          <ItemList
            items={h.stats}
            onChange={(v) => set((d) => (d.home.stats = v))}
            title={(s) => (s.value ? `${s.value} ${s.label}` : `(vide) ${s.label}`)}
            create={() => ({ value: '', label: '' })}
            addLabel="Ajouter un chiffre"
            render={(s, up) => (
              <div class="grid">
                <Field label="Chiffre" value={s.value} onChange={(v) => up((x) => (x.value = v))} placeholder="ex. 50+" />
                <Field label="Légende" value={s.label} onChange={(v) => up((x) => (x.label = v))} placeholder="ex. événements couverts" />
              </div>
            )}
          />
        </div>
      </Card>

      <Card title="Questions fréquentes">
        <div class="field wide">
          <span class="hint">Elles s'ouvrent au clic en bas de l'accueil, et Google peut les afficher dans ses résultats.</span>
          <ItemList
            items={h.faq}
            onChange={(v) => set((d) => (d.home.faq = v))}
            title={(f) => f.q || 'Question vide'}
            create={() => ({ q: '', a: '' })}
            addLabel="Ajouter une question"
            render={(f, up) => (
              <div class="grid">
                <Field label="Question" value={f.q} onChange={(v) => up((x) => (x.q = v))} wide />
                <Area label="Réponse" rows={3} value={f.a} onChange={(v) => up((x) => (x.a = v))} />
              </div>
            )}
          />
        </div>
      </Card>
    </Panel>
  );
}

/* (Les photos floutées en fond de page et derrière « Réalisations » ont été retirées le 2026-11-26 :
   rendu plus net. Les anciennes valeurs pageBgs / home.worksBg restent dans content.json mais ne s'affichent plus.) */

/* ---------- Vidéos ---------- */

export function Videos() {
  const { content: c, set } = useStore();
  return (
    <Panel title="Vidéos" intro="Tes vidéos YouTube, rangées par catégorie. L'ordre ici est l'ordre sur le site.">
      <ItemList
        items={c.videos}
        onChange={(v) => set((d) => (d.videos = v))}
        title={(cat) => cat.category || 'Catégorie sans nom'}
        meta={(cat) => join(`${cat.items.length} vidéo${cat.items.length > 1 ? 's' : ''}`, cat.items.length && cat.items.every((v) => !isPro(v)) ? 'Perso' : '')}
        create={() => ({ category: 'Nouvelle catégorie', items: [] })}
        addLabel="Ajouter une catégorie"
        confirmDelete={(cat) => `Supprimer la catégorie « ${cat.category} » et ses ${cat.items.length} vidéos ?`}
        startOpen={0}
        render={(cat, up) => (
          <div class="grid">
            <Field label="Nom de la catégorie" value={cat.category} onChange={(v) => up((x) => (x.category = v))} wide />
            <div class="field wide">
              <span class="label">Vidéos</span>
              <ItemList
                items={cat.items}
                onChange={(items) => up((x) => (x.items = items))}
                title={(v) => v.title || 'Vidéo sans titre'}
                meta={(v) => join(v.year, persoTag(v))}
                thumb={(v) => (v.youtube ? `https://i.ytimg.com/vi/${v.youtube}/default.jpg` : undefined)}
                create={() => ({ title: 'Nouvelle vidéo', subtitle: '', credit: '', year: String(new Date().getFullYear()), youtube: '', link: '', pro: true })}
                addLabel="Ajouter une vidéo"
                render={(v, upv) => (
                  <div class="grid">
                    <ProSwitch item={v} up={upv} />
                    <YouTubeField value={v.youtube} onChange={(val) => upv((x) => (x.youtube = val))} />
                    <Field label="Titre" value={v.title} onChange={(val) => upv((x) => (x.title = val))} wide />
                    <Field label="Sous-titre" value={v.subtitle} onChange={(val) => upv((x) => (x.subtitle = val))} placeholder="Client, lieu, contexte…" wide />
                    <Field label="Ton rôle" value={v.credit} onChange={(val) => upv((x) => (x.credit = val))} placeholder="Tournage & montage" />
                    <Field label="Année" value={v.year} onChange={(val) => upv((x) => (x.year = val))} />
                    <Field label="Lien vers une page (optionnel)" value={v.link} onChange={(val) => upv((x) => (x.link = val))} placeholder="/projets/machu-picchu" wide />
                  </div>
                )}
              />
            </div>
          </div>
        )}
      />
    </Panel>
  );
}

/* ---------- Galeries ---------- */

/** Carte de la galerie (page « Photo ») : aperçu fidèle + choix de la couverture parmi les photos de la galerie. */
function CoverChooser({ g, up }: { g: Gallery; up: (fn: (x: Gallery) => void) => void }) {
  const { imgUrl } = useStore();
  const [crop, setCrop] = useState(false);
  const idx = Math.max(0, g.photos.findIndex((p) => p.src === g.cover));
  const cur = g.photos[idx];
  const meta = [g.place, g.year, `${g.photos.length} photos`].filter(Boolean).join(' · ');
  return (
    <div class="field wide cover-chooser">
      <span class="label">Carte de la galerie</span>
      <div class="cover-row">
        <div class="cover-card" style={{ aspectRatio: String(ASPECT.card) }}>
          {cur && <img src={imgUrl(cur)} alt="" style={cropCss(cur.crop)} />}
          <div class="cover-cap"><small>{meta}</small><b>{g.title}</b></div>
          {cur && <button type="button" class="tool cover-crop" title="Recadrer" onClick={() => setCrop(true)}><Icon name="crop" size={14} /></button>}
        </div>
        <div class="cover-pick">
          <span class="hint">{g.photos.length ? 'Clique sur une photo de la galerie pour en faire la couverture :' : 'Ajoute des photos à la galerie (plus bas) pour choisir la couverture.'}</span>
          <div class="cover-grid">
            {g.photos.map((p, i) => (
              <button type="button" key={p.src} class={`pick${i === idx ? ' on' : ''}`} onClick={() => up((x) => (x.cover = p.src))} title="Choisir comme couverture">
                <img src={imgUrl(p)} alt="" loading="lazy" />
                {i === idx && <span class="check"><Icon name="check" size={12} /></span>}
              </button>
            ))}
          </div>
        </div>
      </div>
      {crop && cur && (
        <Cropper
          photo={cur}
          aspect={ASPECT.card}
          onClose={() => setCrop(false)}
          onSave={(c) => { up((x) => { const p = x.photos[idx]; if (c) p.crop = c; else delete p.crop; }); setCrop(false); }}
        />
      )}
    </div>
  );
}

export function Galleries() {
  const { content: c, set, imgUrl } = useStore();
  return (
    <Panel title="Galeries photo" intro="Chaque galerie a sa propre page. La première photo sert de couverture.">
      <ItemList
        items={c.galleries}
        onChange={(v) => set((d) => (d.galleries = v))}
        title={(g) => g.title || 'Galerie sans titre'}
        meta={(g) => join(`${g.photos.length} photo${g.photos.length > 1 ? 's' : ''}`, g.year, persoTag(g))}
        thumb={(g) => { const c = g.photos.find((p) => p.src === g.cover) ?? g.photos[0]; return c ? imgUrl(c) : undefined; }}
        create={() => ({ slug: `galerie-${Date.now().toString(36).slice(-4)}`, title: 'Nouvelle galerie', context: '', place: '', year: String(new Date().getFullYear()), description: '', related: '', photos: [], pro: true })}
        addLabel="Ajouter une galerie"
        confirmDelete={(g) => `Supprimer la galerie « ${g.title} » et ses ${g.photos.length} photos ? (définitif après publication)`}
        render={(g, up) => (
          <div class="grid">
            <ProSwitch item={g} up={up} />
            <Field label="Titre" value={g.title} onChange={(v) => up((x) => { if (x.slug.startsWith('galerie-')) x.slug = slugify(v); x.title = v; })} />
            <SlugField value={g.slug} prefix="/photo/" onChange={(v) => up((x) => (x.slug = v))} />
            <Field label="Contexte" value={g.context} onChange={(v) => up((x) => (x.context = v))} placeholder="ex. 26 jours de voyage" />
            <Field label="Lieu" value={g.place} onChange={(v) => up((x) => (x.place = v))} />
            <Field label="Année" value={g.year} onChange={(v) => up((x) => (x.year = v))} />
            <Field label="Lien vers un projet (optionnel)" value={g.related} onChange={(v) => up((x) => (x.related = v))} placeholder="/projets/machu-picchu" />
            <Area label="Description" rows={3} value={g.description} onChange={(v) => up((x) => (x.description = v))} placeholder="Quelques lignes affichées en haut de la galerie" />
            <CoverChooser g={g} up={up} />
            <PhotoManager photos={g.photos} columns={GRID.gallery} aspect={ASPECT.card} coverSrc={g.cover} onCover={(src) => up((x) => (x.cover = src))} onChange={(p) => up((x) => (x.photos = p))} />
          </div>
        )}
      />
    </Panel>
  );
}

/* ---------- Créations ---------- */

export function Creations() {
  const { content: c, set, imgUrl } = useStore();
  return (
    <Panel title="Créations visuelles" intro="Logos, chartes graphiques, visuels… Une page par projet.">
      <ItemList
        items={c.creations}
        onChange={(v) => set((d) => (d.creations = v))}
        title={(x) => x.title || 'Sans titre'}
        meta={(x) => join(x.org, x.year, persoTag(x))}
        thumb={(x) => { const p = x.sections.flatMap((s) => s.photos)[0]; return p ? imgUrl(p) : undefined; }}
        create={() => ({
          slug: `creation-${Date.now().toString(36).slice(-4)}`, title: 'Nouvelle création', org: '', year: String(new Date().getFullYear()),
          work: '', text: '', sections: [{ title: 'Visuels', caption: '', photos: [] }], video: { title: '', credit: '', youtube: '' }, pro: true,
        })}
        addLabel="Ajouter une création"
        confirmDelete={(x) => `Supprimer « ${x.title} » et toutes ses photos ?`}
        render={(x, up) => (
          <div class="grid">
            <ProSwitch item={x} up={up} />
            <Field label="Titre" value={x.title} onChange={(v) => up((y) => { if (y.slug.startsWith('creation-')) y.slug = slugify(v); y.title = v; })} />
            <SlugField value={x.slug} prefix="/creations/" onChange={(v) => up((y) => (y.slug = v))} />
            <Field label="Structure / client" value={x.org} onChange={(v) => up((y) => (y.org = v))} />
            <Field label="Année" value={x.year} onChange={(v) => up((y) => (y.year = v))} />
            <Field label="Réalisations" value={x.work} onChange={(v) => up((y) => (y.work = v))} placeholder="Logo, charte graphique, …" wide />
            <Area label="Description" value={x.text} onChange={(v) => up((y) => (y.text = v))} />
            <SectionsEditor sections={x.sections} columns={GRID.creation} coverAspect={ASPECT.card} onChange={(s) => up((y) => (y.sections = s))} />
            <div class="field wide sub-card">
              <span class="label">Vidéo (optionnelle)</span>
              <div class="grid">
                <YouTubeField value={x.video.youtube} onChange={(v) => up((y) => (y.video.youtube = v))} />
                <Field label="Titre de la vidéo" value={x.video.title} onChange={(v) => up((y) => (y.video.title = v))} />
                <Field label="Ton rôle" value={x.video.credit} onChange={(v) => up((y) => (y.video.credit = v))} />
              </div>
            </div>
          </div>
        )}
      />
    </Panel>
  );
}

/* ---------- Projets ---------- */

export function Projects() {
  const { content: c, set, imgUrl } = useStore();
  return (
    <Panel title="Projets" intro="Pages longues pour tes gros projets (documentaire, voyage…). Un projet peut être mis à la une sur l'accueil.">
      <ItemList
        items={c.projects}
        onChange={(v) => set((d) => (d.projects = v))}
        title={(p) => p.title || 'Sans titre'}
        meta={(p) => join(p.place, p.date, persoTag(p))}
        thumb={(p) => (p.cover ? imgUrl(p.cover) : p.youtube ? `https://i.ytimg.com/vi/${p.youtube}/default.jpg` : undefined)}
        create={() => ({
          slug: `projet-${Date.now().toString(36).slice(-4)}`, title: 'Nouveau projet', kicker: '', date: '', place: '', intro: '',
          youtube: '', cover: null, sections: [], moreLabel: '', moreLink: '', pro: true,
        })}
        addLabel="Ajouter un projet"
        confirmDelete={(p) => `Supprimer le projet « ${p.title} » et toutes ses photos ?`}
        render={(p, up) => (
          <div class="grid">
            <ProSwitch item={p} up={up} />
            <Field label="Titre" value={p.title} onChange={(v) => up((y) => { if (y.slug.startsWith('projet-')) y.slug = slugify(v); y.title = v; })} />
            <SlugField value={p.slug} prefix="/projets/" onChange={(v) => up((y) => (y.slug = v))} />
            <Field label="Type" value={p.kicker} onChange={(v) => up((y) => (y.kicker = v))} placeholder="Documentaire, Reportage…" />
            <Field label="Lieu" value={p.place} onChange={(v) => up((y) => (y.place = v))} />
            <Field label="Date" value={p.date} onChange={(v) => up((y) => (y.date = v))} placeholder="Juillet 2025" />
            <Area label="Texte de présentation" rows={7} value={p.intro} onChange={(v) => up((y) => (y.intro = v))} hint="Laisse une ligne vide entre deux paragraphes. Entoure un mot de **deux étoiles** pour le mettre en gras." />
            <YouTubeField label="Vidéo principale (optionnelle)" value={p.youtube} onChange={(v) => up((y) => (y.youtube = v))} />
            <PhotoManager
              label="Image de couverture (pour l'accueil)"
              single
              aspect={ASPECT.projectCover}
              photos={p.cover ? [p.cover] : []}
              onChange={(ph) => up((y) => (y.cover = ph[0] ?? null))}
              hint="Optionnelle : sinon la miniature de la vidéo est utilisée. "
            />
            <SectionsEditor sections={p.sections} columns={GRID.project} coverAspect={ASPECT.projectCover} onChange={(s) => up((y) => (y.sections = s))} />
            <Field label="Bouton de fin : texte" value={p.moreLabel} onChange={(v) => up((y) => (y.moreLabel = v))} placeholder="Plus de photos" />
            <Field label="Bouton de fin : lien" value={p.moreLink} onChange={(v) => up((y) => (y.moreLink = v))} placeholder="/photo/perou" />
          </div>
        )}
      />
    </Panel>
  );
}

/* ---------- Services ---------- */

export function Services() {
  const { content: c, set, imgUrl } = useStore();
  const sv = c.services;
  return (
    <Panel title="Services" intro="Tes offres, présentées sur la page « Services » et résumées sur l'accueil. Vouvoie le visiteur.">
      <Card title="Présentation">
        <Area label="Phrase d'introduction" rows={2} value={sv.intro} onChange={(v) => set((d) => (d.services.intro = v))} />
        <Field label="Mention tarifs" value={sv.note} onChange={(v) => set((d) => (d.services.note = v))} placeholder="Tarifs sur devis, déplacements compris." wide />
      </Card>
      <Card title="Offres">
        <div class="field wide">
          <ItemList
            items={sv.items}
            onChange={(v) => set((d) => (d.services.items = v))}
            title={(s) => s.title || 'Offre sans titre'}
            meta={(s) => (s.photo || s.youtube || s.link ? 'Avec exemple' : 'Sans exemple')}
            thumb={(s) => (s.photo ? imgUrl(s.photo) : s.youtube ? `https://i.ytimg.com/vi/${s.youtube}/default.jpg` : undefined)}
            create={() => ({ title: 'Nouvelle offre', text: '', photo: null, youtube: '', link: '' })}
            addLabel="Ajouter une offre"
            render={(s, up) => (
              <div class="grid">
                <Field label="Titre" value={s.title} onChange={(v) => up((x) => (x.title = v))} wide />
                <Area label="Description" rows={3} value={s.text} onChange={(v) => up((x) => (x.text = v))} placeholder="Une ou deux phrases : ce que vous livrez, pour qui." />
                <div class="field wide sub-card">
                  <span class="label">Exemple (optionnel)</span>
                  <span class="hint">Seulement si tu as déjà réalisé ce type de prestation. Sans exemple, la carte affiche juste le texte et « Demander un devis ».</span>
                  <div class="grid">
                    <Field label="Lien vers l'exemple" value={s.link} onChange={(v) => up((x) => (x.link = v))} placeholder="/photo/afterworks ou /video#interviews" wide />
                    <PhotoManager label="Aperçu : une photo…" single compact aspect={ASPECT.service} photos={s.photo ? [s.photo] : []} onChange={(p) => up((x) => (x.photo = p[0] ?? null))} />
                    <YouTubeField label="… ou une vidéo YouTube" value={s.youtube ?? ''} onChange={(v) => up((x) => (x.youtube = v))} />
                  </div>
                </div>
              </div>
            )}
          />
        </div>
      </Card>
      <Card title="Comment ça se passe">
        <div class="field wide">
          <ItemList
            items={sv.steps}
            onChange={(v) => set((d) => (d.services.steps = v))}
            title={(s) => s.title || 'Étape sans titre'}
            create={() => ({ title: 'Nouvelle étape', text: '' })}
            addLabel="Ajouter une étape"
            render={(s, up) => (
              <div class="grid">
                <Field label="Titre" value={s.title} onChange={(v) => up((x) => (x.title = v))} wide />
                <Area label="Texte" rows={2} value={s.text} onChange={(v) => up((x) => (x.text = v))} />
              </div>
            )}
          />
        </div>
      </Card>
    </Panel>
  );
}

/* ---------- Clients ---------- */

export function Clients() {
  const { content: c, set, imgUrl } = useStore();
  return (
    <Panel title="Clients" intro="Logos affichés dans « Ils m'ont fait confiance » (accueil, Services, À propos). L'ordre ici est l'ordre sur le site.">
      <ItemList
        items={c.clients}
        onChange={(v) => set((d) => (d.clients = v))}
        title={(x) => x.name || 'Client sans nom'}
        meta={(x) => join(x.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), x.mono ? 'Teinte unie' : '')}
        thumb={(x) => (x.logo ? imgUrl(x.logo) : undefined)}
        create={() => ({ name: 'Nouveau client', url: '', logo: null, mono: false })}
        addLabel="Ajouter un client"
        render={(x, up) => (
          <div class="grid">
            <Field label="Nom" value={x.name} onChange={(v) => up((y) => (y.name = v))} />
            <Field label="Site web (optionnel)" type="url" value={x.url} onChange={(v) => up((y) => (y.url = v))} placeholder="https://" />
            <div class={`field wide logo-pick${x.mono ? ' mono' : ''}`}>
              <PhotoManager label="Logo" single compact photos={x.logo ? [x.logo] : []} onChange={(p) => up((y) => (y.logo = p[0] ?? null))} hint="PNG à fond transparent de préférence (pas de JPG : le fond blanc resterait visible). Sans logo, le nom s'affiche à la place. " />
            </div>
            <Toggle label="Teinte unie" checked={!!x.mono} onChange={(v) => up((y) => (y.mono = v))} hint="Pour un logo blanc (invisible sur fond clair) : il est affiché de la couleur du texte." />
          </div>
        )}
      />
    </Panel>
  );
}

/* ---------- À propos ---------- */

export function About() {
  const { content: c, set } = useStore();
  const a = c.about;
  return (
    <Panel title="À propos" intro="Ta page de présentation : une photo de toi, quelques paragraphes. Vouvoie le visiteur.">
      <Card title="Présentation">
        <Field label="Titre" value={a.title} onChange={(v) => set((d) => (d.about.title = v))} placeholder="Bonjour, je suis Quentin" wide />
        <Area label="Texte" rows={10} value={a.text} onChange={(v) => set((d) => (d.about.text = v))} hint="Laisse une ligne vide entre deux paragraphes. Entoure un mot de **deux étoiles** pour le mettre en gras." />
        <PhotoManager label="Ta photo" single aspect={ASPECT.about} photos={a.photo ? [a.photo] : []} onChange={(p) => set((d) => (d.about.photo = p[0] ?? null))} hint="Portrait vertical, idéalement où l'on voit ton visage. Recadre-la avec l'outil de recadrage. " />
      </Card>
    </Panel>
  );
}

export const PANELS: { id: string; label: string; icon: string; C: () => any }[] = [
  { id: 'general', label: 'Général', icon: '◎', C: General },
  { id: 'home', label: 'Accueil', icon: '⌂', C: Home },
  { id: 'services', label: 'Services', icon: '◇', C: Services },
  { id: 'clients', label: 'Clients', icon: '◉', C: Clients },
  { id: 'about', label: 'À propos', icon: '☺', C: About },
  { id: 'videos', label: 'Vidéos', icon: '▶', C: Videos },
  { id: 'galleries', label: 'Galeries photo', icon: '▦', C: Galleries },
  { id: 'creations', label: 'Créations', icon: '◆', C: Creations },
  { id: 'projects', label: 'Projets', icon: '★', C: Projects },
];

export type { Content };
