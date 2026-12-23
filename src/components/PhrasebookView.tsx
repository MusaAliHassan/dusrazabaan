import { useMemo, useState } from 'react';
import { Search, Volume2, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { CurriculumData, ScriptMode, VocabIndexItem } from '../types';
import { playClip } from '../lib/audio';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';

interface PhrasebookViewProps {
  curriculum: CurriculumData;
  scriptMode: ScriptMode;
  vocabLookup: Map<string, VocabIndexItem>;
  soundEffects: boolean;
}

type SubTab = 'sentences' | 'words' | 'grammar';

export function PhrasebookView({ curriculum, scriptMode, vocabLookup, soundEffects }: PhrasebookViewProps) {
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
    <div className="max-w-xl mx-auto px-3.5 pb-28 pt-4 space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">Phrasebook</h1>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">
          {curriculum.stats.sentences} sentences · {curriculum.stats.uniqueWords} unique words · {curriculum.stats.totalEntries} total entries
        </p>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--dz-surface-alt)] border border-[var(--dz-border)]">
        {([
          { id: 'sentences', label: `Sentences (${curriculum.stats.sentences})` },
          { id: 'words', label: `Words (${curriculum.stats.uniqueWords})` },
          { id: 'grammar', label: 'Patterns' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-2 px-2 rounded-xl text-[11px] font-extrabold transition ${
              subTab === t.id
                ? 'bg-[var(--dz-surface)] text-[var(--dz-primary)] shadow-sm'
                : 'text-[var(--dz-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search & Unit Chips */}
      {subTab !== 'grammar' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--dz-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Urdu, English, or tag (e.g. izafat, sabr, kids)…"
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl border-2 border-[var(--dz-border)] bg-[var(--dz-surface)] text-sm font-semibold focus:outline-none focus:border-[var(--dz-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--dz-muted)]"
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
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border-2 ${
                unitFilter === 'all'
                  ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)]'
                  : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
              }`}
            >
              All 10 Units
            </button>
            {curriculum.units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setUnitFilter(u.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border-2 ${
                  unitFilter === u.id
                    ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
                }`}
              >
                U{u.order}: {u.title.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sentences List */}
      {subTab === 'sentences' && (
        <div className="space-y-2.5">
          {filteredSentences.slice(0, 120).map((s) => {
            const open = expandedId === s.id;
            return (
              <div key={s.id} className="dz-card p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : s.id)}
                    className="flex-1 text-left"
                  >
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--dz-primary)]">
                      {s.context}
                    </p>
                    <RomanText marked={s.marked} plain={s.plain} mode={scriptMode} size="md" className="mt-0.5" />
                    <p className="text-xs font-semibold text-[var(--dz-muted)] mt-1">{s.english}</p>
                  </button>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <AudioButtons audioId={s.audioId} size="sm" />
                    <button
                      type="button"
                      onClick={() => setExpandedId(open ? null : s.id)}
                      className="text-[10px] font-extrabold text-[var(--dz-muted)] inline-flex items-center gap-0.5"
                    >
                      <span>{open ? 'Hide' : 'Break down'}</span>
                      {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
                {open && (
                  <BreakdownPanel
                    sentence={s}
                    scriptMode={scriptMode}
                    vocabLookup={vocabLookup}
                    soundEffects={soundEffects}
                    compact
                  />
                )}
              </div>
            );
          })}
          {filteredSentences.length > 120 && (
            <p className="text-center text-xs text-[var(--dz-muted)] py-2">
              Showing first 120 of {filteredSentences.length} sentences — filter by unit or search to narrow down.
            </p>
          )}
          {filteredSentences.length === 0 && (
            <p className="text-center text-sm text-[var(--dz-muted)] py-8">No matching sentences found.</p>
          )}
        </div>
      )}

      {/* Unique Words Index */}
      {subTab === 'words' && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-2">
            {filteredWords.slice(0, 150).map((v) => (
              <div key={v.key} className="dz-card p-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <RomanText marked={v.marked} plain={v.plain} mode={scriptMode} size="md" inline />
                  <p className="text-xs font-semibold text-[var(--dz-muted)] mt-0.5">
                    {v.literal} · <span className="opacity-75">{v.role}</span>
                  </p>
                  {v.note && <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{v.note}</p>}
                </div>
                {v.audioId && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingWordKey(v.key);
                      playClip(v.audioId!, { onEnd: () => setPlayingWordKey(null) });
                    }}
                    className={`p-2.5 rounded-xl border-2 border-[var(--dz-border)] text-[var(--dz-primary)] active:scale-95 transition shrink-0 ${
                      playingWordKey === v.key ? 'bg-teal-50 dark:bg-teal-950/60 border-[var(--dz-primary)]' : ''
                    }`}
                    aria-label={`Play ${v.plain}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {filteredWords.length > 150 && (
            <p className="text-center text-xs text-[var(--dz-muted)] py-2">
              Showing first 150 of {filteredWords.length} words — search or pick a unit to see the rest.
            </p>
          )}
        </div>
      )}

      {/* Grammar Patterns in Context */}
      {subTab === 'grammar' && (
        <div className="space-y-3">
          {allGrammar.map(({ unit, gp }) => {
            const ex = curriculum.sentences[gp.exampleSentenceId];
            return (
              <div key={gp.id} className="dz-card p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--dz-primary)]">
                    Unit {unit.order}: {unit.title}
                  </span>
                </div>
                <h3 className="text-base font-extrabold">{gp.title}</h3>
                <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--dz-surface-alt)] border border-[var(--dz-border)]">
                  {gp.patternLabel}
                </span>
                <p className="text-xs text-[var(--dz-muted)] leading-relaxed">{gp.summary}</p>
                {ex && (
                  <div className="pt-2 border-t border-[var(--dz-border)] flex items-start justify-between gap-2">
                    <div>
                      <RomanText marked={ex.marked} plain={ex.plain} mode={scriptMode} size="sm" />
                      <p className="text-xs text-[var(--dz-muted)] mt-0.5">{ex.english}</p>
                    </div>
                    <AudioButtons audioId={ex.audioId} size="sm" />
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
