import { useState, useEffect } from 'react';
import { Flame, Heart } from 'lucide-react';
import type { ScriptMode, UserProgress } from '../types';
import { msUntilNextHeart } from '../lib/storage';

interface TopStatsBarProps {
  progress: UserProgress;
  onCycleScriptMode: () => void;
  onPracticeForHeart: () => void;
}

const SCRIPT_LABELS: Record<ScriptMode, string> = {
  both: 'Both',
  marked: 'Marked',
  plain: 'Plain',
};

function formatCountdown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function TopStatsBar({ progress, onCycleScriptMode, onPracticeForHeart }: TopStatsBarProps) {
  const [showHeartsMenu, setShowHeartsMenu] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!showHeartsMenu || progress.hearts >= progress.maxHearts) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [showHeartsMenu, progress.hearts, progress.maxHearts]);

  void tick;
  const remMs = msUntilNextHeart(progress);

  return (
    <header className="sticky top-0 z-30 bg-[var(--dz-bg)]/95 backdrop-blur-sm border-b border-[var(--dz-border)] pt-safe">
      <div className="max-w-xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
        <span className="font-serif-urdu font-bold text-base tracking-tight text-[var(--dz-text)]">
          DusraZabaan
        </span>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-xs font-semibold text-[var(--dz-accent)]">
            <Flame className="w-4 h-4" />
            <span>{progress.streak}</span>
          </div>
          <div className="text-xs font-semibold text-[var(--dz-muted)]">
            {progress.xp} XP
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowHeartsMenu((v) => !v)}
              className="flex items-center gap-1 text-xs font-semibold text-[var(--dz-danger)] px-1 py-0.5 rounded hover:bg-[var(--dz-danger-soft)]"
              aria-label="Hearts status"
            >
              <Heart className={`w-4 h-4 ${progress.hearts > 0 ? 'fill-current' : 'opacity-40'}`} />
              <span>{progress.hearts}</span>
            </button>
            {showHeartsMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowHeartsMenu(false)} />
                <div className="absolute right-0 top-9 z-50 w-60 dz-card p-4 shadow-lg animate-dz-pop">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-sm">Hearts</span>
                    <span className="text-xs font-semibold text-[var(--dz-danger)]">
                      {progress.hearts} / {progress.maxHearts}
                    </span>
                  </div>
                  <div className="flex gap-1 mb-3">
                    {Array.from({ length: progress.maxHearts }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`w-4 h-4 ${
                          i < progress.hearts ? 'fill-[var(--dz-danger)] text-[var(--dz-danger)]' : 'text-[var(--dz-border)]'
                        }`}
                      />
                    ))}
                  </div>
                  {progress.hearts >= progress.maxHearts ? (
                    <p className="text-xs text-[var(--dz-muted)]">Full hearts.</p>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs text-[var(--dz-muted)]">
                        Next heart in <span className="font-semibold text-[var(--dz-text)]">{formatCountdown(remMs)}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowHeartsMenu(false);
                          onPracticeForHeart();
                        }}
                        className="dz-btn dz-btn-primary w-full py-2 text-xs"
                      >
                        Practice to restore one
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onCycleScriptMode}
            title="Switch Roman Urdu display"
            className="px-2 py-1 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface)] text-[11px] font-semibold text-[var(--dz-text)] hover:bg-[var(--dz-surface-alt)]"
          >
            {SCRIPT_LABELS[progress.scriptMode]}
          </button>
        </div>
      </div>
    </header>
  );
}
