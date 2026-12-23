import { useState } from 'react';
import { Volume2, Snail, WifiOff } from 'lucide-react';
import { playClip } from '../lib/audio';

interface AudioButtonsProps {
  audioId: string;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function AudioButtons({ audioId, size = 'md', label }: AudioButtonsProps) {
  const [playing, setPlaying] = useState<'normal' | 'slow' | null>(null);
  const [offlineWarn, setOfflineWarn] = useState(false);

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
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handlePlay(false)}
          aria-label="Play audio"
          className={`p-2 rounded-xl border-2 border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-primary)] active:scale-95 transition ${
            playing === 'normal' ? 'bg-teal-50 dark:bg-teal-950/60 border-[var(--dz-primary)]' : ''
          }`}
        >
          <Volume2 className={`w-4 h-4 ${playing === 'normal' ? 'animate-pulse' : ''}`} />
        </button>
        <button
          type="button"
          onClick={() => handlePlay(true)}
          aria-label="Play slow"
          title="Slow (0.72×)"
          className={`p-2 rounded-xl border-2 border-[var(--dz-border)] bg-[var(--dz-surface)] text-amber-600 dark:text-amber-400 active:scale-95 transition ${
            playing === 'slow' ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500' : ''
          }`}
        >
          <Snail className={`w-4 h-4 ${playing === 'slow' ? 'animate-pulse' : ''}`} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handlePlay(false)}
          className={`dz-btn dz-btn-primary inline-flex items-center gap-2 ${
            size === 'lg' ? 'px-5 py-3.5 text-base' : 'px-4 py-2.5 text-sm'
          } ${playing === 'normal' ? 'brightness-110' : ''}`}
        >
          <Volume2 className={`${size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} ${playing === 'normal' ? 'animate-pulse' : ''}`} />
          <span>{label || 'Listen'}</span>
        </button>
        <button
          type="button"
          onClick={() => handlePlay(true)}
          aria-label="Listen slowly"
          className={`dz-btn dz-btn-surface inline-flex items-center gap-1.5 ${
            size === 'lg' ? 'px-4 py-3.5 text-sm' : 'px-3 py-2.5 text-xs'
          } text-[var(--dz-primary)] ${playing === 'slow' ? 'border-[var(--dz-primary)]' : ''}`}
        >
          <Snail className={`${size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} ${playing === 'slow' ? 'animate-pulse' : ''}`} />
          <span>Slow</span>
        </button>
      </div>
      {offlineWarn && (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          <WifiOff className="w-3.5 h-3.5" />
          Audio not cached yet — go online or download in Profile.
        </span>
      )}
    </div>
  );
}
