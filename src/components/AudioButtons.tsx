import { useState } from 'react';
import { Volume2, WifiOff } from 'lucide-react';
import { playClip } from '../lib/audio';

interface AudioButtonsProps {
  audioId: string | null;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function AudioButtons({ audioId, size = 'md', label }: AudioButtonsProps) {
  const [playing, setPlaying] = useState<'normal' | 'slow' | null>(null);
  const [offlineWarn, setOfflineWarn] = useState(false);

  if (!audioId) return null;

  const handlePlay = async (slow: boolean) => {
    setOfflineWarn(false);
    await playClip(audioId, {
      slow,
      onStart: () => setPlaying(slow ? 'slow' : 'normal'),
      onEnd: () => setPlaying(null),
      onError: (isOffline) => {
        if (isOffline) setOfflineWarn(true);
        setPlaying(null);
      },
    });
  };

  if (size === 'sm') {
    return (
      <button
        type="button"
        onClick={() => handlePlay(false)}
        aria-label="Play recording"
        className={`p-2 rounded-lg border border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-primary)] active:scale-95 transition ${
          playing === 'normal' ? 'bg-[var(--dz-primary-soft)] border-[var(--dz-primary)]' : 'hover:bg-[var(--dz-surface-alt)]'
        }`}
      >
        <Volume2 className={`w-4 h-4 ${playing === 'normal' ? 'opacity-70' : ''}`} />
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handlePlay(false)}
          className={`dz-btn dz-btn-primary inline-flex items-center gap-2 ${
            size === 'lg' ? 'px-5 py-3 text-sm' : 'px-3.5 py-2 text-xs'
          } ${playing === 'normal' ? 'opacity-90' : ''}`}
        >
          <Volume2 className="w-4 h-4" />
          <span>{label || 'Play recording'}</span>
        </button>
        <button
          type="button"
          onClick={() => handlePlay(true)}
          className={`dz-btn dz-btn-surface inline-flex items-center gap-1 ${
            size === 'lg' ? 'px-3.5 py-3 text-xs' : 'px-2.5 py-2 text-xs'
          } text-[var(--dz-muted)] ${playing === 'slow' ? 'border-[var(--dz-primary)] text-[var(--dz-primary)]' : ''}`}
        >
          <span>0.78×</span>
        </button>
      </div>
      {offlineWarn && (
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--dz-accent)]">
          <WifiOff className="w-3.5 h-3.5" />
          Not cached offline yet. Download audio from Profile.
        </span>
      )}
    </div>
  );
}
