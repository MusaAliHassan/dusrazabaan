import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { AudioManifest, BreakdownToken, ScriptMode, SentenceItem, TokenRole } from '../types';
import { normWordKey, playClip, playSfx } from '../lib/audio';
import { RomanText } from './RomanText';

// Restrained 5-tone editorial palette (calm ink tints, 1px hairline borders)
const ROLE_STYLES: Record<TokenRole, string> = {
  verb: 'bg-[#eaf0eb] text-[#1f4433] border-[#c5d4c8] dark:bg-[#1e2a23] dark:text-[#b2d3be] dark:border-[#34493c]',
  noun: 'bg-[#f4eee2] text-[#5c3d16] border-[#e0d2b8] dark:bg-[#2b241a] dark:text-[#dfc294] dark:border-[#493b28]',
  adj: 'bg-[#f4eee2] text-[#5c3d16] border-[#e0d2b8] dark:bg-[#2b241a] dark:text-[#dfc294] dark:border-[#493b28]',
  expression: 'bg-[#f4eee2] text-[#5c3d16] border-[#e0d2b8] dark:bg-[#2b241a] dark:text-[#dfc294] dark:border-[#493b28]',
  pronoun: 'bg-[#e9eef3] text-[#284056] border-[#c8d4df] dark:bg-[#1d252d] dark:text-[#b0c6dc] dark:border-[#32414f]',
  postposition: 'bg-[#e9eef3] text-[#284056] border-[#c8d4df] dark:bg-[#1d252d] dark:text-[#b0c6dc] dark:border-[#32414f]',
  grammar: 'bg-[#e9eef3] text-[#284056] border-[#c8d4df] dark:bg-[#1d252d] dark:text-[#b0c6dc] dark:border-[#32414f]',
  polite: 'bg-[#e9eef3] text-[#284056] border-[#c8d4df] dark:bg-[#1d252d] dark:text-[#b0c6dc] dark:border-[#32414f]',
  negation: 'bg-[#f4e8e8] text-[#6d2626] border-[#e0c4c4] dark:bg-[#2e1e1e] dark:text-[#e3b2b2] dark:border-[#4c3030]',
  question: 'bg-[#f4e8e8] text-[#6d2626] border-[#e0c4c4] dark:bg-[#2e1e1e] dark:text-[#e3b2b2] dark:border-[#4c3030]',
  izafat: 'bg-[#f4eae3] text-[#7a3c1d] border-[#dfcabd] dark:bg-[#2f221b] dark:text-[#e3b99f] dark:border-[#4f382b]',
  majalis: 'bg-[#f4eae3] text-[#7a3c1d] border-[#dfcabd] dark:bg-[#2f221b] dark:text-[#e3b99f] dark:border-[#4f382b]',
  poetic: 'bg-[#f4eae3] text-[#7a3c1d] border-[#dfcabd] dark:bg-[#2f221b] dark:text-[#e3b99f] dark:border-[#4f382b]',
};

interface BreakdownPanelProps {
  sentence: SentenceItem;
  scriptMode: ScriptMode;
  audioManifest: AudioManifest | null;
  soundEffects: boolean;
  compact?: boolean;
}

function getTokenSubAudio(manifest: AudioManifest | null, plain: string): Array<{ label: string; audioId: string }> {
  if (!manifest?.wordMap) return [];
  const full = normWordKey(plain);
  if (full && manifest.wordMap[full]) {
    return [{ label: plain.replace(/[.,?!]+$/, ''), audioId: manifest.wordMap[full] }];
  }
  const hits: Array<{ label: string; audioId: string }> = [];
  const seen = new Set<string>();
  for (const part of full.split(' ')) {
    const aid = manifest.wordMap[part];
    if (part && aid && !seen.has(aid)) {
      seen.add(aid);
      hits.push({ label: part, audioId: aid });
    }
  }
  return hits;
}

export function BreakdownPanel({
  sentence,
  scriptMode,
  audioManifest,
  soundEffects,
  compact = false,
}: BreakdownPanelProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(compact ? null : 0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const selected: BreakdownToken | null = selectedIdx !== null ? sentence.breakdown[selectedIdx] ?? null : null;
  const selectedClips = selected ? getTokenSubAudio(audioManifest, selected.plain) : [];

  const handleTokenTap = (tok: BreakdownToken, idx: number) => {
    setSelectedIdx((prev) => (prev === idx && compact ? null : idx));
    const clips = getTokenSubAudio(audioManifest, tok.plain);
    if (clips.length === 1) {
      setPlayingAudioId(clips[0].audioId);
      playClip(clips[0].audioId, { onEnd: () => setPlayingAudioId(null) });
    } else {
      playSfx('tap', soundEffects);
    }
  };

  return (
    <div className={`rounded-xl border border-[var(--dz-border)] bg-[var(--dz-surface-alt)]/55 ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dz-muted)]">
          Breakdown
        </span>
        <span className="text-[11px] text-[var(--dz-muted)]">Tap a chunk for notes and audio</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {sentence.breakdown.map((tok, idx) => {
          const isSelected = selectedIdx === idx;
          const clips = getTokenSubAudio(audioManifest, tok.plain);
          return (
            <button
              key={`${sentence.id}_b_${idx}`}
              type="button"
              onClick={() => handleTokenTap(tok, idx)}
              className={`flex flex-col items-start text-left px-3 py-1.5 rounded-lg border transition ${
                ROLE_STYLES[tok.category]
              } ${isSelected ? 'ring-1 ring-[var(--dz-primary)] border-[var(--dz-primary)]' : 'hover:opacity-90'}`}
            >
              <div className="flex items-center gap-1.5">
                <RomanText marked={tok.marked} plain={tok.plain} mode={scriptMode} size="sm" />
                {clips.length > 0 && (
                  <Volume2 className={`w-3 h-3 opacity-65 shrink-0 ${playingAudioId === clips[0]?.audioId ? 'opacity-100' : ''}`} />
                )}
              </div>
              <span className="text-[11px] opacity-80 leading-tight mt-0.5">{tok.literal}</span>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="rounded-lg bg-[var(--dz-surface)] border border-[var(--dz-border)] p-3 text-sm animate-dz-pop space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <RomanText marked={selected.marked} plain={selected.plain} mode={scriptMode} size="md" inline />
              <p className="text-xs text-[var(--dz-muted)] mt-0.5">
                Literal: <span className="font-semibold text-[var(--dz-text)]">{selected.literal}</span>
              </p>
            </div>
            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${ROLE_STYLES[selected.category]}`}>
              {selected.role}
            </span>
          </div>
          {selected.note && (
            <p className="text-xs text-[var(--dz-muted)] pt-2 border-t border-[var(--dz-border)] leading-relaxed">
              {selected.note}
            </p>
          )}
          {selectedClips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--dz-muted)]">Audio:</span>
              {selectedClips.map((c) => (
                <button
                  key={c.audioId}
                  type="button"
                  onClick={() => {
                    setPlayingAudioId(c.audioId);
                    playClip(c.audioId, { onEnd: () => setPlayingAudioId(null) });
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--dz-border)] bg-[var(--dz-surface-alt)] text-[11px] font-medium text-[var(--dz-primary)] hover:border-[var(--dz-primary)]"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5 pt-2 border-t border-[var(--dz-border)]/70">
        <p className="text-xs text-[var(--dz-muted)]">
          <span className="font-semibold text-[var(--dz-text)]">Literal order:</span> <span className="italic">{sentence.literal}</span>
        </p>
        <p className="text-xs leading-relaxed text-[var(--dz-text)]/90">{sentence.grammarNote}</p>
      </div>
    </div>
  );
}
