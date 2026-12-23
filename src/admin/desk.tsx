// Bureau : dépôt rapide de photos, galeries, choses à regarder, aperçu de l'accueil en ligne.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, handFiles, imgUrl, isImage } from './store';
import { isPro, issues, plural } from './model';
import { AddTile, Modal, Tile } from './ui';
import { DropZone } from './photos';
import { newGallery } from './editors';
import { LOCAL } from './github';
import { Icon } from './icons';

const WORDS = ['', 'une chose mérite', 'deux choses méritent', 'trois choses méritent', 'quatre choses méritent', 'cinq choses méritent', 'six choses méritent'];

/** Aperçu du site en ligne, à la taille d'un téléphone. */
function Phone() {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(() => setK(box.current!.clientWidth / 390));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  return <div class="phone" ref={box}>{k > 0 && <iframe src="/" title="Aperçu de l'accueil sur téléphone" tabIndex={-1} style={{ transform: `scale(${k})` }} loading="lazy" />}</div>;
}

export function Bureau({ info, clean }: { info: { bytes: number; files: number } | null; clean: boolean }) {
  const { content: c, set, go, toast } = useStore();
  const [filter, setFilter] = useState<'' | 'pro' | 'perso'>('');
  const [files, setFiles] = useState<File[]>([]);
  const todo = issues(c), n = todo.length;
  const list = c.galleries.map((g, i) => ({ g, i })).filter(({ g }) => !filter || (filter === 'pro') === isPro(g));
  const service = (id?: string) => { const s = c.services.items.find((x) => x.id === id); return s ? s.short || s.title : 'Pas rangée'; };
  const add = (where: string) => { const i = c.galleries.length; set((d) => { d.galleries.push(newGallery(d, where)); }); go(`galerie/${i}`); };
  const drop = (f: FileList | null | undefined) => { const l = Array.from(f ?? []).filter(isImage); if (l.length) setFiles(l); else if (f?.length) toast('Ce ne sont pas des images.', 'err'); };
  const into = (i: number | null) => { handFiles(files); setFiles([]); if (i === null) add('s:'); else go(`galerie/${i}`); };
  const mb = info ? Math.round(info.bytes / 1048576) : 0;

  return (
    <section>
      <header class="head"><h1>Bonjour {c.settings.name.trim().split(/\s+/)[0]}. {clean ? 'Ton site est à jour' : 'Tu as des changements à publier'}{n ? `, ${WORDS[n] ?? `${n} choses méritent`} un coup d'œil.` : '.'}</h1></header>
      <div class="cols desk">
        <div class="stack">
          <div class="big-drop"><DropZone onFiles={drop}><Icon name="upload" size={26} /><span><b>Dépose tes photos ici</b>Tu choisis la galerie ensuite. Elles sont allégées et leur position GPS est effacée.</span></DropZone></div>
          <section>
            <div class="card-head"><h2>Galeries</h2>
              <div class="seg" role="group" aria-label="Trier">{([['', 'Toutes'], ['pro', 'Prestations'], ['perso', 'Perso']] as const).map(([k, l]) => <button type="button" class={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}</div>
            </div>
            <div class="tiles big">
              {list.map(({ g, i }) => { const p = g.preview?.[0] ?? g.photos[0]; return <Tile key={g.slug} img={p && imgUrl(p)} title={g.title} meta={`${g.photos.length ? plural(g.photos.length, 'photo') : 'Vide'}, ${isPro(g) ? service(g.service) : 'perso'}`} onOpen={() => go(`galerie/${i}`)} />; })}
              <AddTile label="Nouvelle galerie" onClick={() => add(filter === 'perso' ? 'perso' : 's:')} />
            </div>
          </section>
        </div>
        <aside class="stack">
          <section class="card">
            <h2>À regarder</h2>
            {n ? <ul class="todo">{todo.map((t) => <li key={t.id}><button type="button" onClick={() => go(t.to)}><b>{t.title}</b><small>{t.text}</small><Icon name="chevron" size={16} /></button></li>)}</ul> : <p class="hint">Rien. Tout est rempli.</p>}
          </section>
          <section class="card">
            <h2>Ton accueil en ligne</h2>
            <Phone />
          </section>
          {info && (
            <section class="card">
              <h2>Place utilisée</h2>
              <div class="gauge" role="img" aria-label={`${mb} Mo sur 1 Go`}><i style={{ width: `${Math.max(1, Math.min(100, mb / 10.24))}%` }} /></div>
              <p class="hint">{mb} Mo sur 1 Go, {plural(Math.round(info.files / 2), 'photo')}{LOCAL ? ' (exemple)' : ''}</p>
            </section>
          )}
        </aside>
      </div>
      {files.length > 0 && (
        <Modal title={`Où ranger ${files.length > 1 ? `ces ${files.length} photos` : 'cette photo'} ?`} size="big" onClose={() => setFiles([])}>
          <div class="tiles big">
            <AddTile label="Nouvelle galerie" onClick={() => into(null)} />
            {c.galleries.map((g, i) => { const p = g.preview?.[0] ?? g.photos[0]; return <Tile key={g.slug} img={p && imgUrl(p)} title={g.title} meta={isPro(g) ? service(g.service) : 'perso'} onOpen={() => into(i)} />; })}
          </div>
        </Modal>
      )}
    </section>
  );
}
