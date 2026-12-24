// Suivi d'une publication : panneau en bas de l'écran et barre de progression.
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { DeployState } from './github';
import { SITE_URL } from './github';
import { Icon } from './icons';

export type Phase = 'wait' | 'check' | 'upload' | 'commit' | 'deploy' | 'live' | 'error';
export type Job = {
  phase: Phase;
  started: number;
  photos: number;         // nombre de photos envoyées dans cette publication
  videos: number;
  removed: number;
  done?: number; total?: number; bytesDone?: number; bytesTotal?: number; uploadStart?: number;
  deploy?: DeployState;
  deployStart?: number;
  error?: string;
  errors?: string[];      // problèmes à corriger avant de publier
};

const STEPS: { id: Phase; label: string }[] = [
  { id: 'upload', label: 'Envoi des fichiers' },
  { id: 'commit', label: 'Enregistrement' },
  { id: 'deploy', label: 'Mise à jour du site' },
  { id: 'live', label: 'En ligne' },
];
const ORDER: Phase[] = ['wait', 'check', 'upload', 'commit', 'deploy', 'live'];
export const busyPhase = (p?: Phase) => !!p && ['wait', 'check', 'upload', 'commit'].includes(p);

const mo = (b: number) => (b / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: b < 10485760 ? 1 : 0 });
const dur = (s: number) => (s < 50 ? `${Math.max(5, Math.round(s / 5) * 5)} s` : `${Math.round(s / 60)} min`);

/** Avancement global estimé (0 à 100). */
function percent(j: Job, now: number) {
  switch (j.phase) {
    case 'wait': case 'check': return 2;
    case 'upload': return 3 + 72 * (j.bytesTotal ? j.bytesDone! / j.bytesTotal : 1);
    case 'commit': return 78;
    case 'deploy': {
      // le site met environ 1 min à se reconstruire
      const t = (now - (j.deployStart ?? now)) / 1000;
      return Math.min(98, 82 + 16 * (1 - Math.exp(-t / 35)));
    }
    case 'live': return 100;
    default: return 0;
  }
}

function timeLeft(j: Job, now: number) {
  if (j.phase === 'upload' && j.bytesDone && j.uploadStart && now - j.uploadStart > 2500) {
    const rate = j.bytesDone / (now - j.uploadStart);
    return (j.bytesTotal! - j.bytesDone) / rate / 1000 + 70;
  }
  if (j.phase === 'commit') return 70;
  if (j.phase === 'deploy') return Math.max(10, 70 - (now - (j.deployStart ?? now)) / 1000);
  return null;
}

/** Heure courante rafraîchie toutes les 0,5 s, pour faire avancer les barres sans redessiner toute la page. */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return now;
}
export const Pct = ({ job }: { job: Job }) => <>{Math.round(percent(job, useNow()))} %</>;
export const TopProgress = ({ job }: { job: Job }) => <div class="top-progress"><span style={{ width: `${percent(job, useNow())}%` }} /></div>;

export function PublishDock({ job, dirty, queued, onClose, onRetry }: { job: Job; dirty: boolean; queued: boolean; onClose: () => void; onRetry: () => void }) {
  const now = useNow();
  const [small, setSmall] = useState(false);
  // une fois en ligne, le panneau se range tout seul
  useEffect(() => {
    if (job.phase !== 'live' || queued) return;
    const t = setTimeout(onClose, 9000);
    return () => clearTimeout(t);
  }, [job.phase, queued]);

  if (job.errors) {
    return (
      <div class="dock error">
        <div class="dock-head">
          <span class="dock-ico err"><Icon name="alert" /></span>
          <b>À corriger avant de publier</b>
          <button type="button" class="icon" onClick={onClose} title="Fermer"><Icon name="close" size={16} /></button>
        </div>
        <ul class="dock-list">{job.errors.map((e) => <li>{e}</li>)}</ul>
      </div>
    );
  }

  const pct = percent(job, now);
  const left = timeLeft(job, now);
  const idx = ORDER.indexOf(job.phase === 'error' ? 'upload' : job.phase);
  const title =
    job.phase === 'error' ? 'La publication a échoué'
    : job.phase === 'live' ? 'En ligne'
    : job.phase === 'deploy' ? (job.deploy === 'failure' ? 'La mise à jour du site a échoué' : 'Mise à jour du site…')
    : job.phase === 'wait' ? 'Préparation des photos…'
    : 'Publication en cours…';

  return (
    <div class={`dock ${job.phase}${small ? ' small' : ''}`} role="status" aria-live="polite">
      <div class="dock-head">
        <span class={`dock-ico ${job.phase === 'live' ? 'ok' : job.phase === 'error' || job.deploy === 'failure' ? 'err' : 'busy'}`}>
          {job.phase === 'live' ? <Icon name="check" /> : job.phase === 'error' || job.deploy === 'failure' ? <Icon name="alert" /> : <span class="spin" />}
        </span>
        <span class="dock-title">
          <b>{title}</b>
          {job.phase !== 'error' && job.phase !== 'live' && <small>{Math.round(pct)} %{left != null && ` · encore ≈ ${dur(left)}`}</small>}
          {job.phase === 'live' && <small>Tes modifications sont visibles sur le site.</small>}
        </span>
        {job.phase !== 'live' && job.phase !== 'error' && (
          <button type="button" class="icon" onClick={() => setSmall(!small)} title={small ? 'Agrandir' : 'Réduire'}>
            <Icon name={small ? 'up' : 'down'} size={16} />
          </button>
        )}
        {!busyPhase(job.phase) && <button type="button" class="icon" onClick={onClose} title="Fermer"><Icon name="close" size={16} /></button>}
      </div>

      <div class="bar"><span style={{ width: `${pct}%` }} /></div>

      {!small && (
        <>
          {job.phase === 'error' ? (
            <div class="dock-body">
              <p class="dock-err">{job.error}</p>
              <p class="hint">Rien n'est perdu : tes modifications sont toujours là. Les photos déjà envoyées ne repartiront pas.</p>
              <button type="button" class="btn small" onClick={onRetry}>Réessayer</button>
            </div>
          ) : (
            <div class="dock-body">
              {job.phase === 'upload' && job.total! > 0 && (
                <p class="dock-meta">
                  {job.videos ? <Fragment><b>{job.done}</b>sur {job.total} fichier{job.total! > 1 ? 's' : ''}</Fragment> : <Fragment><b>{Math.floor(job.done! / 2)}</b>sur {job.total! / 2} photo{job.total! > 2 ? 's' : ''}</Fragment>}
                  <span>{mo(job.bytesDone!)} / {mo(job.bytesTotal!)} Mo</span>
                </p>
              )}
              <ol class="steps">
                {STEPS.map((s) => {
                  const i = ORDER.indexOf(s.id);
                  const state = job.phase === 'live' || i < idx ? 'done' : i === idx ? 'now' : 'todo';
                  const skip = s.id === 'upload' && job.photos === 0 && job.videos === 0;
                  return (
                    <li class={`${state}${skip ? ' skip' : ''}`}>
                      <span class="st-dot">{state === 'done' ? <Icon name="check" size={12} /> : null}</span>
                      {skip ? 'Aucun fichier à envoyer' : s.label}
                    </li>
                  );
                })}
              </ol>
              {job.phase === 'deploy' && job.deploy === 'unknown' && <p class="hint">Suivi impossible (permission « Actions » absente du jeton) : le site sera à jour d'ici 1 à 2 minutes.</p>}
              {job.phase === 'deploy' && job.deploy === 'failure' && <p class="hint">GitHub n'a pas réussi à reconstruire le site. Tes données sont bien enregistrées : republie plus tard ou relance le déploiement depuis GitHub.</p>}
              {busyPhase(job.phase) && (
                <p class="hint">
                  {queued ? 'Tes nouvelles modifications partiront juste après celle-ci.'
                    : dirty ? 'Tes nouvelles modifications ne font pas partie de cet envoi : clique sur « Publier ensuite » pour les ajouter à la suite.'
                    : 'Tu peux continuer à travailler pendant l’envoi.'}
                </p>
              )}
              {job.phase === 'live' && <a class="btn small l" href={SITE_URL} target="_blank" rel="noopener">Voir le site <Icon name="external" size={14} /></a>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
