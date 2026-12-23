import { useState } from 'react';
import { Check, Lock, ChevronRight, BookOpen, X } from 'lucide-react';
import type { AudioManifest, CurriculumData, ScriptMode, Unit, UserProgress } from '../types';
import { resolveSentenceAudio } from '../lib/audio';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';

interface PathViewProps {
  curriculum: CurriculumData;
  progress: UserProgress;
  audioManifest: AudioManifest | null;
  onStartLesson: (lessonId: string) => void;
  onSkipUnit: (unitId: string) => void;
  onTestOutUnit: (unitId: string) => void;
}

export function PathView({
  curriculum,
  progress,
  audioManifest,
  onStartLesson,
  onSkipUnit,
  onTestOutUnit,
}: PathViewProps) {
  const [guideUnit, setGuideUnit] = useState<Unit | null>(null);

  const completedSet = new Set(progress.completedLessons);
  const skippedSet = new Set(progress.skippedUnits);
  const goalPct = Math.min(100, Math.round((progress.xpToday / progress.dailyGoalXp) * 100));

  const isLessonUnlocked = (unitOrder: number, lessonIdxInUnit: number, unit: Unit): boolean => {
    if (unitOrder === 1 && lessonIdxInUnit === 0) return true;
    const prevLessonInUnit = lessonIdxInUnit > 0 ? unit.lessons[lessonIdxInUnit - 1] : null;
    if (prevLessonInUnit) {
      return completedSet.has(prevLessonInUnit.id) || skippedSet.has(unit.id);
    }
    const prevUnit = curriculum.units.find((u) => u.order === unitOrder - 1);
    if (!prevUnit) return true;
    if (skippedSet.has(prevUnit.id)) return true;
    return prevUnit.lessons.every((l) => completedSet.has(l.id));
  };

  let nextLessonId: string | null = null;
  for (const u of curriculum.units) {
    if (skippedSet.has(u.id)) continue;
    for (const l of u.lessons) {
      if (!completedSet.has(l.id)) {
        nextLessonId = l.id;
        break;
      }
    }
    if (nextLessonId) break;
  }

  return (
    <div className="max-w-xl mx-auto px-4 pb-28 pt-5 space-y-8">
      {/* Compact daily progress header */}
      <div className="dz-card p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">Today</p>
          <p className="text-xs font-semibold text-[var(--dz-primary)]">
            {progress.xpToday} / {progress.dailyGoalXp} XP
          </p>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--dz-surface-alt)] overflow-hidden">
          <div
            className="h-full bg-[var(--dz-primary)] transition-all duration-300"
            style={{ width: `${goalPct}%` }}
          />
        </div>
        <p className="text-xs text-[var(--dz-muted)]">
          {curriculum.stats.units} units, {curriculum.stats.sentences} sentences, {curriculum.stats.uniqueWords} words.
          {audioManifest ? ` ${audioManifest.totalFiles} human audio clips available.` : ''}
        </p>
      </div>

      {/* Editorial Syllabus Units */}
      {curriculum.units.map((unit) => {
        const unitDoneCount = unit.lessons.filter((l) => completedSet.has(l.id)).length;
        const unitSkipped = skippedSet.has(unit.id);
        const allDone = unitDoneCount === unit.lessons.length || unitSkipped;
        const num = String(unit.order).padStart(2, '0');

        return (
          <section key={unit.id} className="space-y-3">
            {/* Unit heading with serif numeral & hairline rule */}
            <div className="border-b border-[var(--dz-border)] pb-3 flex items-start justify-between gap-3">
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-serif-urdu text-2xl font-bold text-[var(--dz-accent)] leading-none shrink-0">
                  {num}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif-urdu text-xl font-bold leading-tight text-[var(--dz-text)]">
                      {unit.title}
                    </h2>
                    {allDone && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--dz-primary)]">
                        {unitSkipped ? 'Skipped' : 'Done'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--dz-muted)] mt-0.5">{unit.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideUnit(unit)}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--dz-border)] bg-[var(--dz-surface)] text-xs font-medium text-[var(--dz-text)] hover:bg-[var(--dz-surface-alt)]"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Notes</span>
              </button>
            </div>

            {/* Skip / jump option */}
            {unit.skippable && !allDone && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onSkipUnit(unit.id)}
                  className="font-semibold text-[var(--dz-primary)] underline underline-offset-2"
                >
                  I know basic ahvāl pursī (skip Unit 1)
                </button>
                <span className="text-[var(--dz-border)]">|</span>
                <button
                  type="button"
                  onClick={() => onTestOutUnit(unit.id)}
                  className="text-[var(--dz-muted)] hover:text-[var(--dz-text)] underline underline-offset-2"
                >
                  6 question check
                </button>
              </div>
            )}
            {!unit.skippable && !allDone && !isLessonUnlocked(unit.order, 0, unit) && (
              <button
                type="button"
                onClick={() => onTestOutUnit(unit.id)}
                className="text-xs font-medium text-[var(--dz-muted)] hover:text-[var(--dz-primary)] underline underline-offset-2"
              >
                Jump to Unit {unit.order} (6 question check)
              </button>
            )}

            {/* Clean Lesson Index List */}
            <div className="dz-card divide-y divide-[var(--dz-border)] overflow-hidden">
              {unit.lessons.map((lesson, idx) => {
                const done = completedSet.has(lesson.id);
                const unlocked = isLessonUnlocked(unit.order, idx, unit) || unitSkipped;
                const isNext = lesson.id === nextLessonId;

                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => unlocked && onStartLesson(lesson.id)}
                    disabled={!unlocked}
                    className={`w-full px-4 py-3.5 flex items-center gap-3.5 text-left transition ${
                      isNext
                        ? 'bg-[var(--dz-primary-soft)]/65 hover:bg-[var(--dz-primary-soft)]'
                        : unlocked
                        ? 'hover:bg-[var(--dz-surface-alt)]/60'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold border ${
                        done
                          ? 'bg-[var(--dz-primary)] border-[var(--dz-primary)] text-white dark:text-[#131c18]'
                          : isNext
                          ? 'border-[var(--dz-primary)] text-[var(--dz-primary)] bg-[var(--dz-surface)]'
                          : 'border-[var(--dz-border)] text-[var(--dz-muted)]'
                      }`}
                    >
                      {done ? (
                        <Check className="w-4 h-4" strokeWidth={2.5} />
                      ) : unlocked ? (
                        <span>{lesson.order}</span>
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate text-[var(--dz-text)]">
                          {lesson.title}
                        </p>
                        {isNext && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--dz-primary)] shrink-0">
                            Next
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--dz-muted)] truncate mt-0.5">
                        {lesson.subtitle} · {lesson.sentenceIds.length} sentences
                      </p>
                    </div>
                    {unlocked && <ChevronRight className="w-4 h-4 text-[var(--dz-muted)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      {guideUnit && (
        <UnitGuideModal
          unit={guideUnit}
          curriculum={curriculum}
          scriptMode={progress.scriptMode}
          audioManifest={audioManifest}
          soundEffects={progress.soundEffects}
          onClose={() => setGuideUnit(null)}
        />
      )}
    </div>
  );
}

function UnitGuideModal({
  unit,
  curriculum,
  scriptMode,
  audioManifest,
  soundEffects,
  onClose,
}: {
  unit: Unit;
  curriculum: CurriculumData;
  scriptMode: ScriptMode;
  audioManifest: AudioManifest | null;
  soundEffects: boolean;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg max-h-[88vh] bg-[var(--dz-bg)] rounded-t-2xl sm:rounded-2xl border border-[var(--dz-border)] overflow-hidden flex flex-col animate-dz-slide-up pb-safe">
        <div className="border-b border-[var(--dz-border)] bg-[var(--dz-surface)] px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dz-accent)]">
              Unit {unit.order} Notes
            </p>
            <h3 className="font-serif-urdu text-xl font-bold mt-0.5">{unit.title}</h3>
            <p className="text-xs text-[var(--dz-muted)] mt-1">{unit.focus}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[var(--dz-muted)] hover:bg-[var(--dz-surface-alt)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {unit.grammarPoints.map((gp) => {
            const ex = curriculum.sentences[gp.exampleSentenceId];
            const exAudio = ex ? resolveSentenceAudio(audioManifest, ex.id) : null;
            return (
              <div key={gp.id} className="dz-card p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--dz-primary)]">{gp.patternLabel}</p>
                  <h4 className="font-serif-urdu text-base font-bold mt-0.5">{gp.title}</h4>
                  <p className="text-xs text-[var(--dz-muted)] leading-relaxed mt-1">{gp.summary}</p>
                </div>
                {ex && (
                  <div className="space-y-2.5 pt-2 border-t border-[var(--dz-border)]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <RomanText marked={ex.marked} plain={ex.plain} mode={scriptMode} size="md" />
                        <p className="text-xs text-[var(--dz-muted)] mt-0.5">{ex.english}</p>
                      </div>
                      {exAudio && <AudioButtons audioId={exAudio} size="sm" />}
                    </div>
                    <BreakdownPanel
                      sentence={ex}
                      scriptMode={scriptMode}
                      audioManifest={audioManifest}
                      soundEffects={soundEffects}
                      compact
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
