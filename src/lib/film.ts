// Lecteur vidéo : le film s'ouvre sur le site, sans partir sur YouTube. Rien n'est chargé depuis YouTube avant le clic
// (à part la miniature). Sans JavaScript, le lien ouvre YouTube normalement.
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
  D.addEventListener('close', () => { $('iframe', D!)?.remove(); document.documentElement.style.overflow = ''; if (history.state?.film) history.back(); });
  addEventListener('popstate', () => { if (D!.open) D!.close(); });
}

export function initFilms() {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-yt]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (!D) build();
    const { yt, title = 'Vidéo', info = '' } = a.dataset;
    $('b', D!)!.textContent = title;
    $('.mt', D!)!.textContent = info;
    $<HTMLAnchorElement>('a', D!)!.href = a.href;
    D!.setAttribute('aria-label', title);
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`;
    f.title = title;
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    D!.firstElementChild!.append(f);
    D!.showModal();
    document.documentElement.style.overflow = 'hidden';
    history.pushState({ film: 1 }, '');
  });
}
