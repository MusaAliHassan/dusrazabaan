import { useState } from 'react';
import { Volume2, BookOpen, Sparkles } from 'lucide-react';
import type { BreakdownToken, ScriptMode, SentenceItem, TokenRole, VocabIndexItem } from '../types';
import { playClip, playSfx } from '../lib/audio';
import { RomanText } from './RomanText';

const ROLE_STYLES: Record<TokenRole, string> = {
  pronoun: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700',
  verb: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
  noun: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
  adj: 'bg-lime-100 text-lime-900 border-lime-300 dark:bg-lime-950/60 dark:text-lime-200 dark:border-lime-700',
  postposition: 'bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700',
  grammar: 'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700',
  polite: 'bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-700',
  negation: 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
  question: 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-700',
  izafat: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300 dark:bg-fuchsia-950/60 dark:text-fuchsia-200 dark:border-fuchsia-700',
  majalis: 'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700',
  poetic: 'bg-pink-100 text-pink-900 border-pink-300 dark:bg-pink-950/60 dark:text-pink-200 dark:border-pink-700',
  expression: 'bg-yellow-100 text-yellow-900 border-yellow-300 dark:bg-yellow-950/60 dark:text-yellow-200 dark:border-yellow-700',
};

interface BreakdownPanelProps {
  sentence: SentenceItem;
  scriptMode: ScriptMode;
  vocabLookup: Map<string, VocabIndexItem>;
  soundEffects: boolean;
  compact?: boolean;
}

function normKey(plain: string): string {
  return plain
    .toLowerCase()
    .replace(/['’‘ʻʼ.,?!;:"()\-–—]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function BreakdownPanel({
  sentence,
  scriptMode,
  vocabLookup,
  soundEffects,
  compact = false,
}: BreakdownPanelProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(compact ? null : 0);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);

  const selected: BreakdownToken | null = selectedIdx !== null ? sentence.breakdown[selectedIdx] ?? null : null;

  const handleTokenTap = (tok: BreakdownToken, idx: number) => {
    setSelectedIdx((prev) => (prev === idx && compact ? null : idx));
    const entry = vocabLookup.get(normKey(tok.plain));
    if (entry?.audioId) {
      setPlayingIdx(idx);
      playClip(entry.audioId, {
        onEnd: () => setPlayingIdx(null),
      });
    } else {
      playSfx('tap', soundEffects);
    }
  };

  return (
    <div className={`rounded-2xl border-2 border-[var(--dz-border)] bg-[var(--dz-surface-alt)]/70 ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--dz-muted)]">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Sentence Breakdown</span>
        </div>
        <span className="text-[11px] font-semibold text-[var(--dz-muted)]">Tap any piece</span>
      </div>

      {/* Interactive token chips */}
      <div className="flex flex-wrap gap-2">
        {sentence.breakdown.map((tok, idx) => {
          const isSelected = selectedIdx === idx;
          const vEntry = vocabLookup.get(normKey(tok.plain));
          const hasAudio = Boolean(vEntry?.audioId);
          return (
            <button
              key={`${sentence.id}_b_${idx}`}
              type="button"
              onClick={() => handleTokenTap(tok, idx)}
              className={`group flex flex-col items-start text-left px-3 py-2 rounded-xl border-2 transition-all ${
                ROLE_STYLES[tok.category]
              } ${isSelected ? 'ring-2 ring-[var(--dz-primary)] scale-[1.03] shadow-sm' : 'hover:brightness-95'} ${
                playingIdx === idx ? 'animate-pulse' : ''
              }`}
            >
              <div className="flex items-center gap-1.5">
                <RomanText marked={tok.marked} plain={tok.plain} mode={scriptMode} size="sm" />
                {hasAudio && <Volume2 className="w-3 h-3 opacity-60 shrink-0" />}
              </div>
              <span className="text-[11px] font-semibold opacity-80 leading-tight mt-0.5">{tok.literal}</span>
            </button>
          );
        })}
      </div>

      {/* Active token detail */}
      {selected && (
        <div className="rounded-xl bg-[var(--dz-surface)] border border-[var(--dz-border)] p-3 text-sm animate-dz-pop">
          <div className="flex items-start justify-between gap-2">
            <div>
              <RomanText marked={selected.marked} plain={selected.plain} mode={scriptMode} size="md" inline />
              <p className="text-xs text-[var(--dz-muted)] font-medium mt-0.5">
                Literally: <span className="font-bold text-[var(--dz-text)]">“{selected.literal}”</span>
              </p>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border shrink-0 ${ROLE_STYLES[selected.category]}`}>
              {selected.role}
            </span>
          </div>
          {selected.note && (
            <p className="text-xs text-[var(--dz-muted)] mt-2 pt-2 border-t border-[var(--dz-border)] leading-relaxed">
              {selected.note}
            </p>
          )}
        </div>
      )}

      {/* Literal gloss + in-context grammar insight */}
      <div className="space-y-1.5 pt-1 border-t border-[var(--dz-border)]/70">
        <p className="text-xs text-[var(--dz-muted)]">
          <span className="font-bold">Literal flow:</span> <span className="italic">{sentence.literal}</span>
        </p>
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-2.5">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-amber-950 dark:text-amber-100">{sentence.grammarNote}</p>
        </div>
      </div>
    </div>
  );
}
