// Back-office : connexion, menu, barre du haut, annulation, recherche et publication.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Content } from '../lib/types';
import { verify, loadContent, publish, deployStatus, siteInfo, tokenStore, SITE_URL, LOCAL, type PublishProgress } from './github';
import { StoreCtx, useStore, addFiles, pending, onCompressing, whenIdle, type Store, type ToastAction } from './store';
import { changes, isPro, issues, normalize, pages, photoPaths, plural, validate, videoPaths, videoRefs } from './model';
import { Login, Logo, type User } from './login';
import { busyPhase, Pct, PublishDock, TopProgress, type Job } from './dock';
import { Bureau } from './desk';
import { Accueil, APropos, Clients, Descriptions, Devis, Perso, Prestations, Reglages } from './panels';
import { CreationPage, GalleryPage, ProjectPage, VideoSheet } from './editors';
import { Confirm } from './ui';
import { Icon } from './icons';
import { OAUTH_ENABLED, finishLogin, freshToken, clearOAuth } from './auth';
import './admin.css';

const SCREENS: Record<string, { label: string; icon: string; C?: () => any }> = {
  bureau: { label: 'Bureau', icon: 'desk' },
  prestations: { label: 'Prestations', icon: 'services', C: Prestations },
  perso: { label: 'Projets perso', icon: 'perso', C: Perso },
  accueil: { label: 'Accueil', icon: 'home', C: Accueil },
  clients: { label: 'Logos clients', icon: 'clients', C: Clients },
  apropos: { label: 'À propos', icon: 'about', C: APropos },
  devis: { label: 'Devis et questions', icon: 'devis', C: Devis },
  reglages: { label: 'Réglages', icon: 'general', C: Reglages },
  descriptions: { label: 'Descriptions', icon: 'text', C: Descriptions },
};
const MENU = [['bureau', 'prestations', 'perso'], ['accueil', 'clients', 'apropos', 'devis'], ['reglages']];
const PAGES = MENU[1];
const readRoute = () => decodeURIComponent(location.hash.slice(1)) || 'bureau';

/* ---------- Recherche ---------- */

function Search({ go, openVideo }: { go: (r: string) => void; openVideo: (at: { c: number; v: number }) => void }) {
  const { content: c } = useStore();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); input.current?.focus(); } };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);
  const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const need = flat(q.trim());
  const found = !need ? [] : [
    ...c.galleries.map((g, i) => ({ label: g.title, kind: plural(g.photos.length, 'photo'), run: () => go(`galerie/${i}`) })),
    ...c.projects.map((p, i) => ({ label: p.title, kind: 'Grand projet', run: () => go(`projet/${i}`) })),
    ...c.creations.map((p, i) => ({ label: p.title, kind: 'Campagne', run: () => go(`campagne/${i}`) })),
    ...videoRefs(c, () => true).map((r) => ({ label: r.video.title, kind: 'Vidéo', run: () => openVideo(r) })),
    ...c.services.items.map((s) => ({ label: s.title, kind: 'Prestation', run: () => go('prestations') })),
    ...Object.entries(SCREENS).map(([id, s]) => ({ label: s.label, kind: 'Page', run: () => go(id) })),
  ].filter((x) => flat(x.label).includes(need)).slice(0, 8);
  const pick = (x?: (typeof found)[number]) => { if (!x) return; setQ(''); input.current?.blur(); x.run(); };
  return (
    <div class="search">
      <Icon name="search" size={16} />
      <input
        ref={input} type="search" placeholder="Chercher" aria-label="Chercher une galerie, une vidéo, une page" value={q}
        role="combobox" aria-expanded={found.length > 0} aria-controls="resultats" aria-activedescendant={found.length ? `r-${at}` : undefined}
        onInput={(e) => { setQ(e.currentTarget.value); setAt(0); }} onBlur={() => setTimeout(() => setQ(''), 180)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') pick(found[at]);
          if (e.key === 'Escape') setQ('');
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(found.length - 1, a + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
        }}
      />
      {need && (
        <ul id="resultats" role="listbox">
          {found.map((x, i) => <li id={`r-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onPointerDown={(e) => { e.preventDefault(); pick(x); }}><b>{x.label}</b><small>{x.kind}</small></li>)}
          {!found.length && <li class="none">Rien à ce nom</li>}
        </ul>
      )}
    </div>
  );
}

/* ---------- Application ---------- */

type Toast = { id: number; msg: string; kind: string; action?: ToastAction };

function Editor({ token, user, onLogout }: { token: string; user: User; onLogout: () => void }) {
  const tok = useRef(token); // jeton toujours à jour (renouvelé toutes les 8 h avec la connexion GitHub)
  tok.current = token;
  const [content, setContent] = useState<Content | null>(null);
  const [originalJson, setOriginalJson] = useState('');
  const [sendingJson, setSendingJson] = useState(''); // version en cours d'envoi
  const [error, setError] = useState('');
  const [route, setRoute] = useState(readRoute);
  const [job, setJob] = useState<Job | null>(null);
  const [queued, setQueued] = useState(false);
  const [sheet, setSheet] = useState(false);       // menu « Pages » du téléphone
  const [diff, setDiff] = useState(false);         // liste des changements
  const [reset, setReset] = useState(false);
  const [video, setVideo] = useState<{ c: number; v: number } | null>(null);
  const [compressing, setCompressing] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [info, setInfo] = useState<{ bytes: number; files: number; last: string } | null>(null);
  const [steps, setSteps] = useState(0);           // nombre d'annulations possibles

  // Références toujours à jour (la publication dure longtemps : elle ne doit pas travailler sur des valeurs périmées)
  const contentRef = useRef<Content | null>(null);
  const originalRef = useRef<Content | null>(null);
  const history = useRef<{ content: Content; tag?: string; at: number }[]>([]);
  const shaRef = useRef('');
  const queuedRef = useRef(false);
  queuedRef.current = queued;
  const poll = useRef<number>();

  const busy = busyPhase(job?.phase);
  // pendant un envoi, « modifié » = différent de ce qui est en train de partir
  const dirty = useMemo(() => !!content && JSON.stringify(content) !== (busy && sendingJson ? sendingJson : originalJson), [content, originalJson, sendingJson, busy]);
  /** Nombre de photos ajoutées (encore sur cet appareil). */
  const newPhotos = useMemo(() => {
    let n = 0;
    if (content) for (const p of photoPaths(content)) if (pending.has(`public${p}`)) n++;
    return Math.round(n / 2);
  }, [content, job?.phase]);

  const newVideos = content ? videoPaths(content).filter((p) => pending.has(`public${p}`)).length : 0;

  const put = (c: Content) => { contentRef.current = c; setContent(c); if (LOCAL) (window as any).contenu = c; };
  const forget = () => { history.current = []; setSteps(0); };

  const load = () => {
    setError('');
    loadContent(tok.current)
      .then(({ data, sha }) => {
        const c = normalize(data);
        originalRef.current = structuredClone(c);
        setOriginalJson(JSON.stringify(c));
        shaRef.current = sha;
        forget();
        put(c);
      })
      .catch((e) => setError(`Impossible de charger le contenu : ${e.message}`));
  };
  const about = () => siteInfo(tok.current).then(setInfo);
  useEffect(() => { load(); about(); }, []); // pas de rechargement quand le jeton est renouvelé : on perdrait les changements en cours
  useEffect(() => onCompressing(setCompressing), []);
  useEffect(() => () => clearInterval(poll.current), []);
  useEffect(() => {
    const h = () => { setRoute(readRoute()); setSheet(false); setDiff(false); scrollTo(0, 0); };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
  }, []);

  // Avertit avant de quitter si quelque chose n'est pas fini
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty || busy || compressing) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', h);
    return () => removeEventListener('beforeunload', h);
  }, [dirty, busy, compressing]);

  const actions = useMemo(() => {
    const toast: Store['toast'] = (msg, kind = 'ok', action) => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t.slice(-2), { id, msg, kind, action }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 8000 : 5000);
    };
    const set: Store['set'] = (fn, tag) => {
      const prev = contentRef.current!, next = structuredClone(prev), h = history.current, last = h[h.length - 1], at = Date.now();
      fn(next);
      // une frappe continue, ou un même lot de photos, s'annule d'un coup
      if (last && last.tag === tag && (tag || at - last.at < 900)) last.at = at;
      else { h.push({ content: prev, tag, at }); if (h.length > 50) h.shift(); setSteps(h.length); }
      put(next);
    };
    const undo = () => { const h = history.current.pop(); if (h) { put(h.content); setSteps(history.current.length); setToasts([]); } };
    const go = (r: string) => { if (r === readRoute()) scrollTo(0, 0); else location.hash = r; };
    return {
      toast, set, undo, go,
      published: (path: string) => !!originalRef.current && pages(originalRef.current).some((p) => p.path === path),
      addFiles: (files: File[], onPhoto: any) => addFiles(files, onPhoto, (name) => toast(`Impossible de lire « ${name} ». Essaie en JPG ou en PNG.`, 'err')),
    };
  }, []);
  const { set, undo, go } = actions;

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !typing) { e.preventDefault(); undo(); }
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, []);

  const store = useMemo<Store | null>(() => content && { content, ...actions }, [content]);

  const watchDeploy = (commit: string) => {
    clearInterval(poll.current);
    const started = Date.now();
    poll.current = window.setInterval(async () => {
      const s = await deployStatus(tok.current, commit);
      setJob((j) => (j && j.phase === 'deploy' ? { ...j, deploy: s, phase: s === 'success' ? 'live' : 'deploy' } : j));
      if (s === 'success') about();
      if (s === 'success' || s === 'failure' || s === 'unknown' || Date.now() - started > 6 * 60_000) clearInterval(poll.current);
    }, 4000);
  };

  const run = async (): Promise<void> => {
    clearInterval(poll.current);
    setQueued(false);
    setDiff(false);
    const t0 = Date.now();
    setSendingJson('');
    setJob({ phase: 'wait', started: t0, photos: 0, videos: 0, removed: 0 });
    await whenIdle(); // attend les photos encore en préparation

    const snap = contentRef.current!;
    const errs = validate(snap);
    if (errs.length) { setJob({ phase: 'error', started: t0, photos: 0, videos: 0, removed: 0, errors: errs }); return; }

    const now = new Set([...photoPaths(snap), ...videoPaths(snap)]);
    const before = new Set([...photoPaths(originalRef.current!), ...videoPaths(originalRef.current!)]);
    const uploads = new Map<string, Blob>();
    for (const [path, blob] of pending) if (now.has(path.replace(/^public/, ''))) uploads.set(path, blob);
    const deletes = [...before].filter((p) => !now.has(p)).map((p) => `public${p}`);
    // une photo = 2 fichiers (grande et vignette), une vidéo = 1
    const isVideo = (p: string) => p.endsWith('.mp4');
    const videos = [...uploads.keys()].filter(isVideo).length, added = (uploads.size - videos) / 2;
    const gone = deletes.filter(isVideo).length, removed = (deletes.length - gone) / 2;

    const parts = [];
    if (added) parts.push(plural(added, 'photo ajoutée', 'photos ajoutées'));
    if (removed) parts.push(plural(Math.round(removed), 'photo supprimée', 'photos supprimées'));
    if (videos) parts.push(plural(videos, 'vidéo ajoutée', 'vidéos ajoutées'));
    if (gone) parts.push(plural(gone, 'vidéo supprimée', 'vidéos supprimées'));
    const message = `Back-office : mise à jour du contenu${parts.length ? ` (${parts.join(', ')})` : ''}`;

    setSendingJson(JSON.stringify(snap));
    setJob({ phase: 'check', started: t0, photos: added, videos, removed });
    try {
      const res = await publish(tok.current, {
        json: JSON.stringify(snap, null, 2) + '\n',
        loadedSha: shaRef.current,
        uploads,
        deletes,
        message,
        onProgress: (p: PublishProgress) => setJob((j) => j && (p.step === 'upload'
          ? { ...j, phase: 'upload', ...p, uploadStart: j.uploadStart ?? Date.now() }
          : { ...j, phase: p.step === 'check' ? 'check' : 'commit' })),
      });
      for (const p of uploads.keys()) pending.delete(p);
      shaRef.current = res.contentSha;
      originalRef.current = structuredClone(snap);
      setOriginalJson(JSON.stringify(snap));
      forget(); // revenir plus loin ferait réapparaître des photos effacées de GitHub
      setJob((j) => j && { ...j, phase: 'deploy', deploy: 'pending', deployStart: Date.now() });

      // Des modifications en attente ? On enchaîne.
      if (queuedRef.current && JSON.stringify(contentRef.current) !== JSON.stringify(snap)) return run();
      setQueued(false);
      watchDeploy(res.commit);
    } catch (e: any) {
      setQueued(false);
      setJob((j) => ({ ...(j ?? { started: t0, photos: added, videos, removed }), phase: 'error', error: e.message || String(e) }));
    }
  };
  const onPublish = () => { if (busy) setQueued(true); else run(); };

  if (error) return <div class="center"><p class="error">{error}</p><div class="acts"><button type="button" class="btn" onClick={load}>Réessayer</button><button type="button" class="btn l" onClick={onLogout}>Se déconnecter</button></div></div>;
  if (!content || !store) return <div class="center muted"><span class="spin dark" />Chargement du contenu…</div>;

  // « galerie/3 » : écran et numéro
  const [name, arg] = route.split('/'), i = Number(arg);
  const item = { galerie: content.galleries[i], projet: content.projects[i], campagne: content.creations[i] }[name];
  const active = item ? (isPro(item) ? 'prestations' : 'perso') : SCREENS[name] ? name : 'bureau';
  const Screen = SCREENS[name]?.C;
  const todo = issues(content).length;
  const counts: Record<string, number> = {
    prestations: content.services.items.length,
    perso: content.galleries.filter((g) => !isPro(g)).length + content.projects.filter((p) => !isPro(p)).length + content.creations.filter((p) => !isPro(p)).length,
    clients: content.clients.length,
  };
  const deployFailed = job?.phase === 'deploy' && job.deploy === 'failure';
  const status = busy ? { dot: 'busy', text: job!.phase === 'upload' ? 'Envoi en cours' : 'Publication en cours' }
    : compressing ? { dot: 'busy', text: `Préparation de ${plural(compressing, 'photo')}` }
    : dirty ? { dot: 'warn', text: newPhotos || newVideos ? `Non publié, ${[newPhotos && plural(newPhotos, 'photo'), newVideos && plural(newVideos, 'vidéo')].filter(Boolean).join(' et ')} à envoyer` : 'Changements non publiés' }
    : deployFailed ? { dot: 'err', text: 'Le site ne s’est pas mis à jour' }
    : job?.phase === 'deploy' ? { dot: 'busy', text: 'Mise à jour du site' }
    : job?.phase === 'error' ? { dot: 'err', text: 'La publication a échoué' }
    : { dot: 'ok', text: 'Tout est publié' };
  const last = info && new Date(info.last).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const leave = () => { if (!(dirty || busy) || confirm('Des changements ne sont pas publiés. Se déconnecter quand même ?')) onLogout(); };
  const link = (id: string) => (
    <button type="button" key={id} class={active === id ? 'on' : ''} aria-current={active === id ? 'page' : undefined} onClick={() => { setSheet(false); go(id); }}>
      <Icon name={SCREENS[id].icon} />{SCREENS[id].label}{id === 'bureau' ? todo > 0 && <em>{todo}</em> : counts[id] > 0 && <span>{counts[id]}</span>}
    </button>
  );
  const tab = (id: string, label: string) => <button type="button" class={active === id ? 'on' : ''} onClick={() => { setSheet(false); go(id); }}><Icon name={SCREENS[id].icon} size={20} />{label}</button>;

  return (
    <StoreCtx.Provider value={store}>
      <div class="app">
        <aside class="side">
          <a class="brand" href={SITE_URL} target="_blank" rel="noopener" title="Voir le site"><Logo /><span>{content.settings.name.trim().split(/\s+/).map((w) => <b>{w}</b>)}</span></a>
          {MENU.map((g, k) => <nav key={k} aria-label={['Contenu', 'Pages', 'Réglages'][k]}>{g.map(link)}</nav>)}
          <div class="side-foot">
            {last && <p>Dernière publication<br />{last}</p>}
            <a href={SITE_URL} target="_blank" rel="noopener"><Icon name="globe" />Voir le site</a>
            <button type="button" title={`Compte ${user.login}`} onClick={leave}><Icon name="logout" />Se déconnecter</button>
          </div>
        </aside>

        <div class="main">
          <header class="topbar">
            <Search go={go} openVideo={setVideo} />
            <button type="button" class="status" disabled={!dirty} aria-expanded={diff} title={dirty ? 'Voir ce qui change' : undefined} onClick={() => setDiff(!diff)}><i class={status.dot} /><span>{status.text}</span>{dirty && <Icon name="down" size={14} />}</button>
            <button type="button" class="btn l undo" disabled={!steps} title="Annuler le dernier changement (Ctrl+Z)" aria-label="Annuler le dernier changement" onClick={undo}><Icon name="undo" /></button>
            <button type="button" class="btn" disabled={busy ? !dirty || queued : !dirty} onClick={onPublish}>
              {busy ? (queued ? 'Prévu ensuite' : dirty ? 'Publier ensuite' : <><span class="spin" /><Pct job={job!} /></>) : 'Publier'}
            </button>
            {job && job.phase !== 'live' && job.phase !== 'error' && <TopProgress job={job} />}
            {diff && dirty && (
              <div class="diff">
                <b>Ce qui va changer sur le site</b>
                <ul>{changes(originalRef.current!, content).map((x) => <li>{x}</li>)}</ul>
                <button type="button" class="btn small l red" disabled={busy} onClick={() => setReset(true)}>Tout annuler</button>
              </div>
            )}
          </header>
          <main key={item ? route : active}>
            {name === 'galerie' ? <GalleryPage i={i} /> : name === 'projet' ? <ProjectPage i={i} /> : name === 'campagne' ? <CreationPage i={i} /> : Screen ? <Screen /> : <Bureau info={info} clean={!dirty} />}
          </main>
        </div>

        <nav class="tabs" aria-label="Menu">
          {tab('bureau', 'Bureau')}{tab('prestations', 'Prestations')}{tab('perso', 'Perso')}
          <button type="button" class={sheet || PAGES.includes(active) ? 'on' : ''} aria-expanded={sheet} onClick={() => setSheet(!sheet)}><Icon name="menu" size={20} />Pages</button>
          {tab('reglages', 'Réglages')}
        </nav>
        {sheet && <><div class="scrim" onClick={() => setSheet(false)} /><nav class="sheet-menu">{PAGES.map(link)}<a href={SITE_URL} target="_blank" rel="noopener"><Icon name="globe" />Voir le site</a><button type="button" onClick={leave}><Icon name="logout" />Se déconnecter</button></nav></>}

        {video && <VideoSheet at={video} onClose={() => setVideo(null)} />}
        {reset && <Confirm title="Tout annuler ?" text="Tu reviens à la version en ligne. Les photos ajoutées depuis la dernière publication sont perdues." label="Tout annuler" onClose={() => setReset(false)} onYes={() => { setDiff(false); load(); }} />}
        {job && <PublishDock job={job} dirty={dirty} queued={queued} onClose={() => { clearInterval(poll.current); setJob(null); }} onRetry={run} />}
        <div class="toasts" role="status">{toasts.map((t) => <div key={t.id} class={`toast ${t.kind}`}>{t.msg}{t.action && <button type="button" onClick={() => { t.action!.run(); setToasts((l) => l.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}</div>)}</div>
      </div>
    </StoreCtx.Provider>
  );
}

export default function Admin() {
  const [session, setSession] = useState<{ token: string; user: User } | null>(null);
  const [checking, setChecking] = useState(true);
  const [loginErr, setLoginErr] = useState('');

  useEffect(() => {
    if (LOCAL) { setSession({ token: 'local', user: { login: 'test-local', avatar: '' } }); setChecking(false); return; }
    (async () => {
      // 1. Retour de GitHub après « Se connecter avec GitHub »
      try {
        const t = await finishLogin();
        if (t) { setSession({ token: t, user: await verify(t) }); tokenStore.clear(); return; }
      } catch (e: any) {
        clearOAuth();
        setLoginErr(e.message);
        return;
      }
      // 2. Connexion GitHub déjà enregistrée (renouvelée si besoin), sinon ancien jeton collé à la main
      const oauth = OAUTH_ENABLED ? await freshToken() : null;
      const t = oauth ?? tokenStore.get();
      if (!t) return;
      try {
        setSession({ token: t, user: await verify(t) });
        if (oauth) tokenStore.clear(); // l'ancien jeton collé à la main ne sert plus : il ne traîne pas dans le navigateur
      } catch {
        if (oauth) clearOAuth(); else tokenStore.clear();
      }
    })().finally(() => setChecking(false));
  }, []);

  // Connexion GitHub : le jeton dure 8 h, on le renouvelle en arrière-plan (et au retour sur l'onglet après une veille).
  useEffect(() => {
    if (!session || LOCAL || !OAUTH_ENABLED) return;
    const tick = () => freshToken().then((t) => {
      if (t && t !== session.token) setSession((s) => s && { ...s, token: t });
    });
    const id = setInterval(tick, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [session?.token]);

  if (checking) return <div class="center muted"><span class="spin dark" />Chargement…</div>;
  if (!session) return <Login initialError={loginErr} onLogin={(token, user) => setSession({ token, user })} />;
  return <Editor token={session.token} user={session.user} onLogout={() => { tokenStore.clear(); clearOAuth(); setSession(null); }} />;
}
