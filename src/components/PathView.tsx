import { useState } from 'react';
import { Check, Lock, Play, BookOpen, FastForward, Sparkles, X, Target } from 'lucide-react';
import type { CurriculumData, ScriptMode, Unit, UserProgress, VocabIndexItem } from '../types';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';

interface PathViewProps {
  curriculum: CurriculumData;
  progress: UserProgress;
  vocabLookup: Map<string, VocabIndexItem>;
  onStartLesson: (lessonId: string) => void;
  onSkipUnit: (unitId: string) => void;
  onTestOutUnit: (unitId: string) => void;
}

const NODE_OFFSETS = [0, 38, 62, 34, -18];

export function PathView({
  curriculum,
  progress,
  vocabLookup,
  onStartLesson,
  onSkipUnit,
  onTestOutUnit,
}: PathViewProps) {
  const [guideUnit, setGuideUnit] = useState<Unit | null>(null);

  const completedSet = new Set(progress.completedLessons);
  const skippedSet = new Set(progress.skippedUnits);

  const goalPct = Math.min(100, Math.round((progress.xpToday / progress.dailyGoalXp) * 100));

  // Determine which lessons are unlocked (sequential, or unlocked if previous unit skipped/completed; Unit 2 also accessible once Unit 1 skipped, plus let learners jump ahead gently via test-out)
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

  // Find next active lesson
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
    <div className="max-w-xl mx-auto px-3.5 pb-28 pt-3 space-y-6">
      {/* Daily Goal Card */}
      <div className="dz-card p-4 flex items-center gap-4">
        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 48 48" className="w-14 h-14 -rotate-90">
            <circle cx="24" cy="24" r="20" fill="none" stroke="var(--dz-border)" strokeWidth="5" />
            <circle
              cx="24"
              cy="24"
              r="20"
              fill="none"
              stroke="var(--dz-primary)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${(goalPct / 100) * 125.6} 125.6`}
            />
          </svg>
          <Target className="w-5 h-5 text-[var(--dz-primary)] absolute" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-sm">Daily Goal</p>
            <span className="text-xs font-extrabold text-[var(--dz-primary)]">
              {progress.xpToday} / {progress.dailyGoalXp} XP
            </span>
          </div>
          <p className="text-xs text-[var(--dz-muted)] mt-0.5">
            {goalPct >= 100
              ? 'Goal crushed today! Keep the Urdu flowing at home.'
              : `${curriculum.stats.sentences} sentences · ${curriculum.stats.uniqueWords} words (${curriculum.stats.totalEntries} entries)`}
          </p>
        </div>
      </div>

      {/* 10 Units Winding Path */}
      {curriculum.units.map((unit) => {
        const unitDoneCount = unit.lessons.filter((l) => completedSet.has(l.id)).length;
        const unitSkipped = skippedSet.has(unit.id);
        const allDone = unitDoneCount === unit.lessons.length || unitSkipped;

        return (
          <section key={unit.id} className="space-y-4">
            {/* Unit Banner */}
            <div
              className={`rounded-2xl bg-gradient-to-r ${unit.accentBg} text-white p-4 shadow-md`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest bg-white/20 px-2 py-0.5 rounded-full">
                      Unit {unit.order}
                    </span>
                    {allDone && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider bg-amber-300 text-amber-950 px-2 py-0.5 rounded-full">
                        {unitSkipped ? 'Skipped • Review Anytime' : 'Completed'}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-extrabold mt-1 leading-tight">{unit.title}</h2>
                  <p className="text-xs text-white/85 mt-0.5">{unit.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideUnit(unit)}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold backdrop-blur-sm active:scale-95 transition"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Notes</span>
                </button>
              </div>

              {/* Progress bar */}
              <div className="mt-3 h-2 rounded-full bg-black/20 overflow-hidden">
                <div
                  className="h-full bg-amber-300 transition-all duration-300"
                  style={{ width: `${unitSkipped ? 100 : (unitDoneCount / unit.lessons.length) * 100}%` }}
                />
              </div>

              {/* "I know this" skip button on Unit 1 (and option to test out locked units) */}
              {unit.skippable && !allDone && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSkipUnit(unit.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-teal-900 text-xs font-extrabold shadow-sm active:scale-95 transition"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>I know this — skip Unit 1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestOutUnit(unit.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 text-white border border-white/30 text-xs font-extrabold active:scale-95 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick check</span>
                  </button>
                </div>
              )}
              {!unit.skippable && !allDone && !isLessonUnlocked(unit.order, 0, unit) && (
                <button
                  type="button"
                  onClick={() => onTestOutUnit(unit.id)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 text-white border border-white/30 text-xs font-extrabold active:scale-95 transition"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Jump here (6-question check)</span>
                </button>
              )}
            </div>

            {/* Winding Lesson Nodes */}
            <div className="flex flex-col items-center py-2 gap-4">
              {unit.lessons.map((lesson, idx) => {
                const done = completedSet.has(lesson.id);
                const unlocked = isLessonUnlocked(unit.order, idx, unit) || unitSkipped;
                const isNext = lesson.id === nextLessonId;
                const offset = NODE_OFFSETS[idx % NODE_OFFSETS.length];

                return (
                  <div
                    key={lesson.id}
                    className="flex flex-col items-center"
                    style={{ transform: `translateX(${offset}px)` }}
                  >
                    {isNext && (
                      <span className="mb-1.5 px-2.5 py-0.5 rounded-full bg-[var(--dz-surface)] border-2 border-[var(--dz-primary)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--dz-primary)] animate-bounce">
                        Start
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => unlocked && onStartLesson(lesson.id)}
                      disabled={!unlocked}
                      className={`relative w-[72px] h-[72px] rounded-full flex items-center justify-center transition-transform active:translate-y-1 ${
                        done
                          ? 'bg-amber-400 text-amber-950 shadow-[0_6px_0_#b45309]'
                          : isNext
                          ? 'text-white shadow-[0_6px_0_#0a524c] ring-4 ring-teal-200 dark:ring-teal-900'
                          : unlocked
                          ? 'text-white shadow-[0_6px_0_rgba(0,0,0,0.25)]'
                          : 'bg-[var(--dz-surface-alt)] text-[var(--dz-muted)] border-2 border-[var(--dz-border)] shadow-[0_5px_0_var(--dz-border)] opacity-70 cursor-not-allowed'
                      }`}
                      style={
                        !done && unlocked
                          ? { backgroundColor: unit.color }
                          : undefined
                      }
                      aria-label={`${lesson.title}${done ? ' (completed)' : unlocked ? '' : ' (locked)'}`}
                    >
                      {done ? (
                        <Check className="w-8 h-8" strokeWidth={3.2} />
                      ) : unlocked ? (
                        <Play className="w-7 h-7 fill-current ml-0.5" />
                      ) : (
                        <Lock className="w-6 h-6" />
                      )}
                    </button>
                    <p className="mt-2 text-xs font-extrabold text-center max-w-[165px] leading-snug">
                      {lesson.title}
                    </p>
                    <p className="text-[10px] font-semibold text-[var(--dz-muted)] text-center max-w-[165px]">
                      {lesson.sentenceIds.length} sentences
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Unit Grammar-in-Context Guide Drawer */}
      {guideUnit && (
        <UnitGuideModal
          unit={guideUnit}
          curriculum={curriculum}
          scriptMode={progress.scriptMode}
          vocabLookup={vocabLookup}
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
  vocabLookup,
  soundEffects,
  onClose,
}: {
  unit: Unit;
  curriculum: CurriculumData;
  scriptMode: ScriptMode;
  vocabLookup: Map<string, VocabIndexItem>;
  soundEffects: boolean;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-lg max-h-[88vh] bg-[var(--dz-bg)] rounded-t-3xl sm:rounded-3xl border-2 border-[var(--dz-border)] overflow-hidden flex flex-col animate-dz-slide-up pb-safe">
        <div className={`bg-gradient-to-r ${unit.accentBg} text-white px-5 py-4 flex items-start justify-between gap-3`}>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-85">
              Unit {unit.order} • Patterns in Context
            </p>
            <h3 className="text-lg font-extrabold">{unit.title}</h3>
            <p className="text-xs text-white/85 mt-0.5">{unit.focus}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-white/20 hover:bg-white/30"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {unit.grammarPoints.map((gp) => {
            const ex = curriculum.sentences[gp.exampleSentenceId];
            return (
              <div key={gp.id} className="dz-card p-4 space-y-3">
                <div>
                  <span className="inline-block text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)] border border-teal-200 dark:border-teal-800">
                    {gp.patternLabel}
                  </span>
                  <h4 className="text-base font-extrabold mt-1.5">{gp.title}</h4>
                  <p className="text-xs text-[var(--dz-muted)] leading-relaxed mt-1">{gp.summary}</p>
                </div>
                {ex && (
                  <div className="space-y-2.5 pt-2 border-t border-[var(--dz-border)]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <RomanText marked={ex.marked} plain={ex.plain} mode={scriptMode} size="md" />
                        <p className="text-xs font-semibold text-[var(--dz-muted)] mt-0.5">{ex.english}</p>
                      </div>
                      <AudioButtons audioId={ex.audioId} size="sm" />
                    </div>
                    <BreakdownPanel
                      sentence={ex}
                      scriptMode={scriptMode}
                      vocabLookup={vocabLookup}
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
