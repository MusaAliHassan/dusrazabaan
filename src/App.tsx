import { useEffect, useMemo, useState } from 'react';
import rawCurriculum from './data/curriculum.json';
import type { CurriculumData, Exercise, ScriptMode, UserProgress, VocabIndexItem } from './types';
import {
  applyHeartRegen,
  awardXp,
  createInitialProgress,
  loadProgress,
  loseHeart,
  recordReview,
  restoreOneHeart,
  saveProgress,
} from './lib/storage';
import { buildLessonExercises, buildPracticeExercises, buildUnitTestOut } from './lib/exercises';
import { TopStatsBar } from './components/TopStatsBar';
import { BottomNav, type TabId } from './components/BottomNav';
import { PathView } from './components/PathView';
import { PracticeView } from './components/PracticeView';
import { PhrasebookView } from './components/PhrasebookView';
import { ProfileView } from './components/ProfileView';
import { LessonRunner } from './components/LessonRunner';
import { OnboardingModal } from './components/OnboardingModal';
import { InstallBanner } from './components/InstallBanner';

const curriculum = rawCurriculum as unknown as CurriculumData;

interface ActiveSession {
  id: number;
  title: string;
  mode: 'lesson' | 'practice' | 'restore_heart' | 'test_out';
  lessonId?: string;
  unitId?: string;
  exercises: Exercise[];
}

export function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [tab, setTab] = useState<TabId>('path');
  const [session, setSession] = useState<ActiveSession | null>(null);

  const vocabLookup = useMemo(() => {
    const map = new Map<string, VocabIndexItem>();
    for (const v of curriculum.vocab) map.set(v.key, v);
    return map;
  }, []);

  // Persist changes
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = progress.darkMode === 'dark' || (progress.darkMode === 'system' && mq.matches);
      root.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [progress.darkMode]);

  // Periodic heart regeneration check
  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((prev) => applyHeartRegen(prev));
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const dueSentenceIds = useMemo(() => {
    const now = Date.now();
    return Object.values(progress.reviews)
      .filter((r) => r.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt)
      .map((r) => r.sentenceId);
  }, [progress.reviews]);

  const cycleScriptMode = () => {
    const order: ScriptMode[] = ['both', 'marked', 'plain'];
    const next = order[(order.indexOf(progress.scriptMode) + 1) % order.length];
    setProgress((p) => ({ ...p, scriptMode: next }));
  };

  const startLesson = (lessonId: string) => {
    const unit = curriculum.units.find((u) => u.lessons.some((l) => l.id === lessonId));
    const lesson = unit?.lessons.find((l) => l.id === lessonId);
    if (!lesson) return;
    if (progress.hearts <= 0) {
      startPractice('Restore a Heart', dueSentenceIds.length ? dueSentenceIds : Object.keys(curriculum.sentences), true);
      return;
    }
    const exercises = buildLessonExercises(lessonId, curriculum);
    setSession({ id: Date.now(), title: lesson.title, mode: 'lesson', lessonId, unitId: unit?.id, exercises });
  };

  const startPractice = (label: string, sentenceIds: string[], restoreHeart: boolean) => {
    const exercises = buildPracticeExercises(sentenceIds, curriculum, restoreHeart ? 5 : 6);
    setSession({
      id: Date.now(),
      title: label,
      mode: restoreHeart ? 'restore_heart' : 'practice',
      exercises,
    });
  };

  const startTestOut = (unitId: string) => {
    const unit = curriculum.units.find((u) => u.id === unitId);
    if (!unit) return;
    const exercises = buildUnitTestOut(unitId, curriculum);
    setProgress((p) => ({ ...p, onboarded: true }));
    setSession({ id: Date.now(), title: `${unit.title} Check`, mode: 'test_out', unitId, exercises });
  };

  const skipUnit = (unitId: string) => {
    const unit = curriculum.units.find((u) => u.id === unitId);
    if (!unit) return;
    setProgress((p) => ({
      ...p,
      onboarded: true,
      skippedUnits: p.skippedUnits.includes(unitId) ? p.skippedUnits : [...p.skippedUnits, unitId],
    }));
    setTab('path');
  };

  const handleAnswer = (sentenceId: string, correct: boolean, countsForHeart: boolean) => {
    setProgress((prev) => {
      let next = recordReview(prev, sentenceId, correct);
      if (correct) next = awardXp(next, 2);
      if (!correct && countsForHeart) next = loseHeart(next);
      return next;
    });
  };

  const handleFinishSession = (stats: { correct: number; total: number; passed: boolean }) => {
    if (!session) return;
    setProgress((prev) => {
      let next = prev;
      if (session.mode === 'restore_heart') {
        next = restoreOneHeart(next);
        next = awardXp(next, 10);
      } else if (session.mode === 'lesson' && session.lessonId) {
        const completedLessons = next.completedLessons.includes(session.lessonId)
          ? next.completedLessons
          : [...next.completedLessons, session.lessonId];
        next = { ...next, completedLessons };
        next = awardXp(next, 20);
      } else if (session.mode === 'test_out' && session.unitId && stats.passed) {
        // Unlock target unit (and skip Unit 1 if checking Unit 1, or previous units if jumping ahead)
        const target = curriculum.units.find((u) => u.id === session.unitId);
        const toSkip =
          target?.order === 1
            ? [target.id]
            : curriculum.units.filter((u) => u.order < (target?.order ?? 1)).map((u) => u.id);
        const merged = Array.from(new Set([...next.skippedUnits, ...toSkip]));
        next = awardXp({ ...next, skippedUnits: merged }, 20);
      } else {
        next = awardXp(next, stats.passed ? 15 : 5);
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[var(--dz-bg)] text-[var(--dz-text)]">
      {!progress.onboarded && !session && (
        <OnboardingModal
          scriptMode={progress.scriptMode}
          onChangeScriptMode={(mode) => setProgress((p) => ({ ...p, scriptMode: mode }))}
          onStartBeginner={() => {
            setProgress((p) => ({ ...p, onboarded: true }));
            startLesson('u1_l1');
          }}
          onSkipUnit1={() => skipUnit('u1')}
          onTestOutUnit1={() => startTestOut('u1')}
        />
      )}

      {!session && (
        <>
          <TopStatsBar
            progress={progress}
            onCycleScriptMode={cycleScriptMode}
            onPracticeForHeart={() =>
              startPractice('Restore a Heart', dueSentenceIds.length ? dueSentenceIds : Object.keys(curriculum.sentences), true)
            }
          />
          <InstallBanner
            dismissed={progress.installBannerDismissed}
            onDismiss={() => setProgress((p) => ({ ...p, installBannerDismissed: true }))}
          />

          <main>
            {tab === 'path' && (
              <PathView
                curriculum={curriculum}
                progress={progress}
                vocabLookup={vocabLookup}
                onStartLesson={startLesson}
                onSkipUnit={skipUnit}
                onTestOutUnit={startTestOut}
              />
            )}
            {tab === 'practice' && (
              <PracticeView
                curriculum={curriculum}
                progress={progress}
                dueSentenceIds={dueSentenceIds}
                onStartPractice={startPractice}
              />
            )}
            {tab === 'phrasebook' && (
              <PhrasebookView
                curriculum={curriculum}
                scriptMode={progress.scriptMode}
                vocabLookup={vocabLookup}
                soundEffects={progress.soundEffects}
              />
            )}
            {tab === 'profile' && (
              <ProfileView
                curriculum={curriculum}
                progress={progress}
                onUpdate={(patch) => setProgress((p) => ({ ...p, ...patch }))}
                onImport={(restored) => setProgress({ ...restored, onboarded: true })}
                onReset={() => setProgress(createInitialProgress())}
              />
            )}
          </main>

          <BottomNav active={tab} onSelect={setTab} dueCount={dueSentenceIds.length} />
        </>
      )}

      {session && (
        <LessonRunner
          key={session.id}
          title={session.title}
          exercises={session.exercises}
          mode={session.mode}
          curriculum={curriculum}
          progress={progress}
          vocabLookup={vocabLookup}
          onAnswer={handleAnswer}
          onFinish={handleFinishSession}
          onExit={() => setSession(null)}
          onGoRestoreHeart={() =>
            startPractice('Restore a Heart', dueSentenceIds.length ? dueSentenceIds : Object.keys(curriculum.sentences), true)
          }
        />
      )}
    </div>
  );
}
export default App;
