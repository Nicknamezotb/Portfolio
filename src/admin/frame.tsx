// Choisir une image dans une vidéo (couverture d'un reel). La vidéo est lue depuis l'ordinateur et n'est jamais envoyée :
// seule l'image choisie devient une photo du site.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Modal } from './ui';

const STEP = 1 / 30;
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;

export function FramePicker({ file, onPick, onClose }: { file: File; onPick: (image: File) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState('');
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setSrc(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const seek = (t: number) => {
    const v = video.current!;
    v.pause();
    v.currentTime = Math.min(Math.max(t, 0), length);
    setTime(v.currentTime);
  };
  const take = () => {
    const v = video.current!;
    v.pause();
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')!.drawImage(v, 0, 0);
    canvas.toBlob((b) => { if (b) { onPick(new File([b], 'couverture.png', { type: 'image/png' })); onClose(); } }, 'image/png');
  };

  return (
    <Modal title="Choisir une image dans la vidéo" onClose={onClose} footer={
      <>
        <button type="button" class="btn l" onClick={onClose}>Annuler</button>
        <button type="button" class="btn" disabled={!ready || broken} onClick={take}>Utiliser cette image</button>
      </>
    }>
      {broken ? (
        <p>Ce navigateur n'arrive pas à lire cette vidéo. Exporte-la en MP4 (H.264), puis réessaie.</p>
      ) : (
        <div class="vframe">
          {src && (
            <video ref={video} src={src} muted playsInline preload="auto" aria-label="Aperçu de la vidéo"
              // certains enregistrements n'annoncent pas leur durée : aller très loin force le navigateur à la calculer
              onLoadedMetadata={(e) => { const v = e.currentTarget; v.currentTime = isFinite(v.duration) ? 0.001 : 1e9; }}
              onDurationChange={(e) => { const v = e.currentTarget; if (!isFinite(v.duration)) return; setLength(v.duration); if (v.currentTime >= v.duration) v.currentTime = 0.001; }}
              // son seul lu, image noire : le format d'image n'est pas pris en charge
              onLoadedData={(e) => { if (!e.currentTarget.videoWidth) setBroken(true); else setReady(true); }}
              onError={() => setBroken(true)}
              onSeeking={() => setReady(false)} onSeeked={() => setReady(true)}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
          )}
          <input type="range" min={0} max={length || 0} step="any" value={time} aria-label="Moment de la vidéo" onInput={(e) => seek(Number(e.currentTarget.value))} />
          <div class="vframe-bar">
            <button type="button" class="btn small l" onClick={() => { const v = video.current!; if (v.paused) v.play(); else v.pause(); }}>{playing ? 'Pause' : 'Lecture'}</button>
            <button type="button" class="btn small l" onClick={() => seek(video.current!.currentTime - STEP)}>Image précédente</button>
            <button type="button" class="btn small l" onClick={() => seek(video.current!.currentTime + STEP)}>Image suivante</button>
            <span>{clock(time)} / {clock(length)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
