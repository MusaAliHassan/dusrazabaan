import { useMemo, useState } from 'react';
import { Search, Volume2, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { AudioManifest, CurriculumData, ScriptMode } from '../types';
import { playClip, resolveSentenceAudio, resolveWordAudio } from '../lib/audio';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';

interface PhrasebookViewProps {
  curriculum: CurriculumData;
  scriptMode: ScriptMode;
  audioManifest: AudioManifest | null;
  soundEffects: boolean;
}

type SubTab = 'sentences' | 'words' | 'grammar';

export function PhrasebookView({ curriculum, scriptMode, audioManifest, soundEffects }: PhrasebookViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('sentences');
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [playingWordKey, setPlayingWordKey] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const filteredSentences = useMemo(() => {
    const all = Object.values(curriculum.sentences);
    return all.filter((s) => {
      if (unitFilter !== 'all' && s.unitId !== unitFilter) return false;
      if (!q) return true;
      return (
        s.plain.toLowerCase().includes(q) ||
        s.marked.toLowerCase().includes(q) ||
        s.english.toLowerCase().includes(q) ||
        s.context.toLowerCase().includes(q) ||
        s.grammarTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [curriculum.sentences, unitFilter, q]);

  const filteredWords = useMemo(() => {
    return curriculum.vocab.filter((v) => {
      if (unitFilter !== 'all') {
        const order = Number(unitFilter.replace('u', ''));
        if (!v.unitOrders.includes(order)) return false;
      }
      if (!q) return true;
      return (
        v.plain.toLowerCase().includes(q) ||
        v.marked.toLowerCase().includes(q) ||
        v.literal.toLowerCase().includes(q) ||
        v.role.toLowerCase().includes(q)
      );
    });
  }, [curriculum.vocab, unitFilter, q]);

  const allGrammar = useMemo(() => {
    return curriculum.units.flatMap((u) => u.grammarPoints.map((gp) => ({ unit: u, gp })));
  }, [curriculum.units]);

  return (
    <div className="max-w-xl mx-auto px-4 pb-28 pt-5 space-y-4">
      <div className="border-b border-[var(--dz-border)] pb-3">
        <h1 className="font-serif-urdu text-2xl font-bold">Index</h1>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">
          {curriculum.stats.sentences} sentences, {curriculum.stats.uniqueWords} words.
        </p>
      </div>

      {/* Underline tabs */}
      <div className="flex gap-5 border-b border-[var(--dz-border)]">
        {([
          { id: 'sentences', label: `Sentences (${curriculum.stats.sentences})` },
          { id: 'words', label: `Words (${curriculum.stats.uniqueWords})` },
          { id: 'grammar', label: 'Notes' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`pb-2.5 text-xs font-semibold border-b-2 -mb-[1px] transition ${
              subTab === t.id
                ? 'border-[var(--dz-primary)] text-[var(--dz-primary)]'
                : 'border-transparent text-[var(--dz-muted)] hover:text-[var(--dz-text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab !== 'grammar' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--dz-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Urdu, English, or tag (izafat, sabr, kids)..."
              className="w-full pl-9 pr-9 py-2 rounded-lg border border-[var(--dz-border)] bg-[var(--dz-surface)] text-sm focus:outline-none focus:border-[var(--dz-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--dz-muted)]"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setUnitFilter('all')}
              className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-medium border ${
                unitFilter === 'all'
                  ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] text-[var(--dz-primary)]'
                  : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
              }`}
            >
              All
            </button>
            {curriculum.units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setUnitFilter(u.id)}
                className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-medium border ${
                  unitFilter === u.id
                    ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
                }`}
              >
                {u.order}. {u.title.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === 'sentences' && (
        <div className="dz-card divide-y divide-[var(--dz-border)] overflow-hidden">
          {filteredSentences.slice(0, 120).map((s) => {
            const open = expandedId === s.id;
            const sAudio = resolveSentenceAudio(audioManifest, s.id);
            return (
              <div key={s.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" onClick={() => setExpandedId(open ? null : s.id)} className="flex-1 text-left">
                    <p className="text-[11px] text-[var(--dz-muted)]">{s.context}</p>
                    <RomanText marked={s.marked} plain={s.plain} mode={scriptMode} size="md" className="mt-0.5" />
                    <p className="text-xs text-[var(--dz-muted)] mt-1">{s.english}</p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {sAudio && <AudioButtons audioId={sAudio} size="sm" />}
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : s.id)}
                      className="p-1.5 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
                      aria-label="Toggle breakdown"
                    >
                      {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                {open && (
                  <BreakdownPanel
                    sentence={s}
                    scriptMode={scriptMode}
                    audioManifest={audioManifest}
                    soundEffects={soundEffects}
                    compact
                  />
                )}
              </div>
            );
          })}
          {filteredSentences.length === 0 && (
            <p className="text-center text-sm text-[var(--dz-muted)] py-8">No matching sentences.</p>
          )}
        </div>
      )}

      {subTab === 'words' && (
        <div className="dz-card divide-y divide-[var(--dz-border)] overflow-hidden">
          {filteredWords.slice(0, 180).map((v) => {
            const wAudio = resolveWordAudio(audioManifest, v.plain);
            return (
              <div key={v.key} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <RomanText marked={v.marked} plain={v.plain} mode={scriptMode} size="sm" inline />
                  <p className="text-xs text-[var(--dz-muted)] mt-0.5">
                    {v.literal} · <span className="opacity-75">{v.role}</span>
                  </p>
                </div>
                {wAudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingWordKey(v.key);
                      playClip(wAudio, { onEnd: () => setPlayingWordKey(null) });
                    }}
                    className={`p-2 rounded-lg border border-[var(--dz-border)] text-[var(--dz-primary)] shrink-0 ${
                      playingWordKey === v.key ? 'bg-[var(--dz-primary-soft)] border-[var(--dz-primary)]' : 'hover:bg-[var(--dz-surface-alt)]'
                    }`}
                    aria-label={`Play ${v.plain}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'grammar' && (
        <div className="space-y-3">
          {allGrammar.map(({ unit, gp }) => {
            const ex = curriculum.sentences[gp.exampleSentenceId];
            const exAudio = ex ? resolveSentenceAudio(audioManifest, ex.id) : null;
            return (
              <div key={gp.id} className="dz-card p-4 space-y-2">
                <p className="text-[11px] font-medium text-[var(--dz-accent)]">
                  Unit {unit.order}: {unit.title}
                </p>
                <h3 className="font-serif-urdu text-base font-bold">{gp.title}</h3>
                <p className="text-xs font-semibold text-[var(--dz-primary)]">{gp.patternLabel}</p>
                <p className="text-xs text-[var(--dz-muted)] leading-relaxed">{gp.summary}</p>
                {ex && (
                  <div className="pt-2 border-t border-[var(--dz-border)] flex items-start justify-between gap-2">
                    <div>
                      <RomanText marked={ex.marked} plain={ex.plain} mode={scriptMode} size="sm" />
                      <p className="text-xs text-[var(--dz-muted)] mt-0.5">{ex.english}</p>
                    </div>
                    {exAudio && <AudioButtons audioId={exAudio} size="sm" />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
