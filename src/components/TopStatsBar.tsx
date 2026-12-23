import { useState, useEffect } from 'react';
import { Flame, Heart, Zap, Sparkles } from 'lucide-react';
import type { ScriptMode, UserProgress } from '../types';
import { msUntilNextHeart } from '../lib/storage';

interface TopStatsBarProps {
  progress: UserProgress;
  onCycleScriptMode: () => void;
  onPracticeForHeart: () => void;
}

const SCRIPT_LABELS: Record<ScriptMode, string> = {
  both: 'Both',
  marked: 'ā/ī/ū',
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
    <header className="sticky top-0 z-30 bg-[var(--dz-bg)]/95 backdrop-blur-md border-b border-[var(--dz-border)] pt-safe">
      <div className="max-w-xl mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {/* Streak */}
          <div className="flex items-center gap-1 font-extrabold text-sm text-orange-600 dark:text-orange-400">
            <Flame className={`w-5 h-5 ${progress.streak > 0 ? 'fill-orange-500 text-orange-500' : 'opacity-50'}`} />
            <span>{progress.streak}</span>
          </div>
          {/* XP */}
          <div className="flex items-center gap-1 font-extrabold text-sm text-amber-600 dark:text-amber-400">
            <Zap className="w-4 h-4 fill-amber-500 text-amber-500" />
            <span>{progress.xp}</span>
          </div>
          {/* Hearts */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowHeartsMenu((v) => !v)}
              className="flex items-center gap-1 font-extrabold text-sm text-rose-600 dark:text-rose-400 px-1.5 py-0.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
              aria-label="Hearts status"
            >
              <Heart className={`w-5 h-5 ${progress.hearts > 0 ? 'fill-rose-500 text-rose-500' : 'opacity-40'}`} />
              <span>{progress.hearts}</span>
            </button>
            {showHeartsMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowHeartsMenu(false)} />
                <div className="absolute left-0 top-10 z-50 w-64 dz-card p-4 shadow-xl animate-dz-pop">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-extrabold text-sm">Hearts</span>
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      {progress.hearts} / {progress.maxHearts}
                    </span>
                  </div>
                  <div className="flex gap-1 mb-3">
                    {Array.from({ length: progress.maxHearts }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`w-5 h-5 ${
                          i < progress.hearts ? 'fill-rose-500 text-rose-500' : 'text-[var(--dz-border)]'
                        }`}
                      />
                    ))}
                  </div>
                  {progress.hearts >= progress.maxHearts ? (
                    <p className="text-xs text-[var(--dz-muted)]">You have full hearts! Keep speaking Urdu.</p>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs text-[var(--dz-muted)]">
                        Next heart refills in <span className="font-extrabold text-[var(--dz-text)]">{formatCountdown(remMs)}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowHeartsMenu(false);
                          onPracticeForHeart();
                        }}
                        className="dz-btn dz-btn-primary w-full py-2 text-xs flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Practice to earn a heart</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Brand + Script Mode Quick Toggle */}
        <button
          type="button"
          onClick={onCycleScriptMode}
          title="Switch Roman Urdu style (Both / Vowel-marked / Plain)"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-[var(--dz-border)] bg-[var(--dz-surface)] text-xs font-extrabold text-[var(--dz-primary)] active:scale-95 transition"
        >
          <span className="text-[10px] uppercase tracking-wide text-[var(--dz-muted)]">Script:</span>
          <span>{SCRIPT_LABELS[progress.scriptMode]}</span>
        </button>
      </div>
    </header>
  );
}
