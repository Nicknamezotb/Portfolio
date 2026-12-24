// Lecteur vidéo (YouTube, Instagram ou fichier hébergé ici) : le film s'ouvre sur le site. Rien n'est chargé depuis eux avant le clic
// (à part la miniature YouTube). Sans JavaScript, le lien ouvre YouTube ou Instagram normalement.
import { $ } from './dom';

let D: HTMLDialogElement | null = null;

function build() {
  D = document.createElement('dialog');
  D.className = 'fm';
  D.innerHTML = `<div><header><p><b></b><span class="mt"></span></p><a class="lk" target="_blank" rel="noopener">Voir sur YouTube</a>
    <button aria-label="Fermer"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header></div>`;
  document.body.append(D);
  $('button', D)!.addEventListener('click', () => D!.close());
  D.addEventListener('click', (e) => { if (e.target === D!.firstElementChild) D!.close(); });
  D.addEventListener('close', () => { $('iframe, video', D!)?.remove(); document.documentElement.style.overflow = ''; if (history.state?.film) history.back(); });
  addEventListener('popstate', () => { if (D!.open) D!.close(); });
  // Le lecteur d'Instagram annonce sa hauteur : on la suit, pour qu'il ne soit ni coupé ni suivi d'un vide
  addEventListener('message', (e) => {
    const f = D!.querySelector<HTMLIFrameElement>('iframe.ig');
    if (!f || e.source !== f.contentWindow || typeof e.data !== 'string') return;
    try {
      const m = JSON.parse(e.data);
      if (m.type === 'MEASURE' && m.details?.height > 0) f.style.height = `${Math.ceil(m.details.height)}px`;
    } catch {}
  });
}

export function initFilms() {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-yt], a[data-ig], a[data-file]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (!D) build();
    const { yt, ig, file, poster, title = 'Vidéo', info = '' } = a.dataset;
    $('b', D!)!.textContent = title;
    $('.mt', D!)!.textContent = info;
    const out = $<HTMLAnchorElement>('a', D!)!;
    out.href = file && ig ? `https://www.instagram.com/reel/${ig}/` : a.href;
    out.textContent = yt ? 'Voir sur YouTube' : 'Voir sur Instagram';
    out.hidden = !yt && !ig;
    D!.setAttribute('aria-label', title);
    const show = (el: HTMLElement) => {
      D!.firstElementChild!.append(el);
      D!.showModal();
      document.documentElement.style.overflow = 'hidden';
      history.pushState({ film: 1 }, '');
    };
    // une vidéo du site se lit ici, sans passer par Instagram
    if (file) {
      const v = document.createElement('video');
      v.src = file;
      if (poster) v.poster = poster;
      v.controls = v.autoplay = v.playsInline = true;
      show(v);
      v.play().catch(() => {});
      return;
    }
    const f = document.createElement('iframe');
    f.src = yt ? `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0` : `https://www.instagram.com/reel/${ig}/embed/`;
    if (!yt) { f.className = 'ig'; f.scrolling = 'no'; }
    f.title = title;
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    show(f);
  });
}
