import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Heart,
  CheckCircle2,
  XCircle,
  Sparkles,
  Volume2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Award,
} from 'lucide-react';
import type { CurriculumData, Exercise, SentenceItem, UserProgress, VocabIndexItem } from '../types';
import { playClip, playSfx } from '../lib/audio';
import { isTypingCloseEnough } from '../lib/romanize';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';
import { Confetti } from './Confetti';

interface LessonRunnerProps {
  title: string;
  exercises: Exercise[];
  mode: 'lesson' | 'practice' | 'restore_heart' | 'test_out';
  curriculum: CurriculumData;
  progress: UserProgress;
  vocabLookup: Map<string, VocabIndexItem>;
  onAnswer: (sentenceId: string, correct: boolean, countsForHeart: boolean) => void;
  onFinish: (stats: { correct: number; total: number; passed: boolean }) => void;
  onExit: () => void;
  onGoRestoreHeart: () => void;
}

type AnswerState = 'idle' | 'correct' | 'wrong';

export function LessonRunner({
  title,
  exercises,
  mode,
  curriculum,
  progress,
  vocabLookup,
  onAnswer,
  onFinish,
  onExit,
  onGoRestoreHeart,
}: LessonRunnerProps) {
  const [queue, setQueue] = useState<Exercise[]>(exercises);
  const [index, setIndex] = useState(0);
  const [answerState, setAnswerState] = useState<AnswerState>('idle');
  const [feedbackDetail, setFeedbackDetail] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Per-exercise state
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [pickedTileIds, setPickedTileIds] = useState<string[]>([]);
  const [typedValue, setTypedValue] = useState('');
  const [matchSelectedLeft, setMatchSelectedLeft] = useState<string | null>(null);
  const [matchSelectedRight, setMatchSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchWrongFlash, setMatchWrongFlash] = useState(false);

  // Session counters
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [scoredTotal, setScoredTotal] = useState(0);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());
  const [finished, setFinished] = useState(false);
  const [outOfHearts, setOutOfHearts] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const current = queue[index];
  const sentence: SentenceItem | undefined = current ? curriculum.sentences[current.sentenceId] : undefined;

  const shuffledMatchRight = useMemo(() => {
    if (!current || current.kind !== 'match_pairs' || !current.pairs) return [];
    const copy = [...current.pairs];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = (i * 7 + current.id.length) % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [current]);

  // Reset per-question inputs & autoplay audio
  useEffect(() => {
    setAnswerState('idle');
    setFeedbackDetail('');
    setShowBreakdown(false);
    setSelectedOption(null);
    setPickedTileIds([]);
    setTypedValue('');
    setMatchSelectedLeft(null);
    setMatchSelectedRight(null);
    setMatchedIds([]);
    setMatchWrongFlash(false);

    if (!current || !sentence || finished || outOfHearts) return;
    if (progress.autoPlayAudio && ['intro', 'listen_pick', 'ur_to_en_pick'].includes(current.kind)) {
      const timer = setTimeout(() => {
        playClip(sentence.audioId, { slow: progress.slowByDefault });
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [index, finished, outOfHearts]); // eslint-disable-line react-hooks/exhaustive-deps

  const heartsActive = mode === 'lesson';

  // Detect running out of hearts after a wrong answer
  const finalizeAnswer = (correct: boolean, detail: string) => {
    if (!current || !sentence) return;
    setAnswerState(correct ? 'correct' : 'wrong');
    setFeedbackDetail(detail);
    setShowBreakdown(!correct || current.kind === 'grammar_blank' || current.kind === 'role_spotter');
    playSfx(correct ? 'correct' : 'wrong', progress.soundEffects);

    if (current.kind !== 'intro') {
      const isFirstTry = !seenIds.has(current.id);
      setSeenIds((prev) => new Set(prev).add(current.id));
      if (isFirstTry) {
        setScoredTotal((n) => n + 1);
        if (correct) setFirstTryCorrect((n) => n + 1);
      }
      onAnswer(sentence.id, correct, heartsActive && !correct);
      if (!correct && mode === 'lesson') {
        // Re-queue once so learner genuinely masters it
        setQueue((prev) => [...prev, { ...current, id: `${current.id}_retry` }]);
      }
    }
  };

  const canCheck = (() => {
    if (!current) return false;
    if (current.kind === 'intro') return true;
    if (['listen_pick', 'ur_to_en_pick', 'grammar_blank', 'role_spotter'].includes(current.kind)) {
      return selectedOption !== null;
    }
    if (current.kind === 'en_to_ur_build') {
      return pickedTileIds.length > 0;
    }
    if (current.kind === 'type_roman') {
      return typedValue.trim().length > 0;
    }
    if (current.kind === 'match_pairs') {
      return false; // auto-completes when all 4 matched
    }
    return false;
  })();

  const handleCheck = () => {
    if (!current || !sentence) return;

    if (current.kind === 'intro') {
      handleContinue();
      return;
    }

    if (['listen_pick', 'ur_to_en_pick', 'grammar_blank', 'role_spotter'].includes(current.kind)) {
      const chosen = current.options?.find((o) => o.id === selectedOption);
      const right = current.options?.find((o) => o.isCorrect);
      const ok = Boolean(chosen?.isCorrect);
      const detail =
        current.kind === 'grammar_blank' && current.blankReason
          ? current.blankReason
          : ok
          ? `“${sentence.english}”`
          : `Right answer: “${right?.label ?? sentence.english}”`;
      finalizeAnswer(ok, detail);
      return;
    }

    if (current.kind === 'en_to_ur_build' && current.wordBank && current.expectedTokenIds) {
      const chosenTokens = pickedTileIds.map((id) => current.wordBank!.find((w) => w.id === id)!);
      const expectedTokens = current.expectedTokenIds.map((id) => current.wordBank!.find((w) => w.id === id)!);
      const ok =
        chosenTokens.length === expectedTokens.length &&
        chosenTokens.every((tok, idx) => tok.plain.toLowerCase() === expectedTokens[idx].plain.toLowerCase());
      finalizeAnswer(ok, ok ? `“${sentence.plain}”` : `${sentence.marked} (${sentence.plain})`);
      if (ok) playClip(sentence.audioId, { slow: false });
      return;
    }

    if (current.kind === 'type_roman' && current.acceptedTyping) {
      const ok = isTypingCloseEnough(typedValue, current.acceptedTyping);
      finalizeAnswer(
        ok,
        ok ? `Natural match: ${sentence.marked} (${sentence.plain})` : `Try: ${sentence.plain} — ${sentence.marked}`
      );
      if (ok) playClip(sentence.audioId, { slow: false });
    }
  };

  const handleMatchTap = (side: 'left' | 'right', id: string, audioId?: string) => {
    if (matchedIds.includes(id) || answerState !== 'idle') return;
    if (side === 'left' && audioId) {
      playClip(audioId);
    } else {
      playSfx('tap', progress.soundEffects);
    }

    const nextLeft = side === 'left' ? id : matchSelectedLeft;
    const nextRight = side === 'right' ? id : matchSelectedRight;
    setMatchSelectedLeft(nextLeft);
    setMatchSelectedRight(nextRight);

    if (nextLeft && nextRight) {
      if (nextLeft === nextRight) {
        const nextMatched = [...matchedIds, nextLeft];
        setMatchedIds(nextMatched);
        setMatchSelectedLeft(null);
        setMatchSelectedRight(null);
        playSfx('tap', progress.soundEffects);
        if (current?.pairs && nextMatched.length === current.pairs.length) {
          finalizeAnswer(true, 'Every chunk matched cleanly!');
        }
      } else {
        setMatchWrongFlash(true);
        playSfx('wrong', progress.soundEffects);
        setTimeout(() => {
          setMatchWrongFlash(false);
          setMatchSelectedLeft(null);
          setMatchSelectedRight(null);
        }, 380);
      }
    }
  };

  const handleContinue = () => {
    if (heartsActive && progress.hearts <= 0) {
      setOutOfHearts(true);
      return;
    }
    if (index + 1 >= queue.length) {
      const total = Math.max(1, scoredTotal);
      const passed = mode !== 'test_out' || firstTryCorrect / total >= 0.65;
      playSfx('complete', progress.soundEffects);
      setFinished(true);
      onFinish({ correct: firstTryCorrect, total, passed });
      return;
    }
    setIndex((n) => n + 1);
  };

  const progressPct = queue.length > 0 ? Math.min(100, (index / queue.length) * 100) : 0;

  if (outOfHearts) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--dz-bg)] flex items-center justify-center p-5 pt-safe pb-safe">
        <div className="max-w-sm w-full dz-card p-6 text-center space-y-4 animate-dz-pop">
          <div className="w-16 h-16 mx-auto rounded-full bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center">
            <Heart className="w-9 h-9 text-rose-500" />
          </div>
          <h2 className="text-2xl font-extrabold">Out of hearts!</h2>
          <p className="text-sm text-[var(--dz-muted)] leading-relaxed">
            No stress — Urdu grows with repetition! Do a quick review drill to earn a heart back right now, or wait for hearts to refill.
          </p>
          <div className="space-y-2.5 pt-2">
            <button type="button" onClick={onGoRestoreHeart} className="dz-btn dz-btn-primary w-full py-3.5 text-sm">
              Practice to earn a heart
            </button>
            <button type="button" onClick={onExit} className="dz-btn dz-btn-surface w-full py-3 text-sm">
              Back to Path
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (finished) {
    const accuracy = scoredTotal > 0 ? Math.round((firstTryCorrect / scoredTotal) * 100) : 100;
    const passed = mode !== 'test_out' || firstTryCorrect / Math.max(1, scoredTotal) >= 0.65;
    return (
      <div className="fixed inset-0 z-50 bg-[var(--dz-bg)] flex items-center justify-center p-5 pt-safe pb-safe">
        {passed && <Confetti />}
        <div className="max-w-sm w-full dz-card p-6 text-center space-y-5 animate-dz-pop">
          <div className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center ${
            passed ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
          }`}>
            {passed ? <Award className="w-11 h-11" /> : <RotateCcw className="w-10 h-10" />}
          </div>
          <div>
            <h2 className="text-2xl font-extrabold">
              {mode === 'restore_heart'
                ? 'Heart Restored!'
                : mode === 'test_out'
                ? passed
                  ? 'Shābāsh! Unit Unlocked!'
                  : 'Almost there!'
                : 'Shābāsh! Lesson Complete!'}
            </h2>
            <p className="text-sm text-[var(--dz-muted)] mt-1">
              {mode === 'test_out' && !passed
                ? 'Score 4/6 or higher to skip this unit — or dive right into its sentences!'
                : 'You practiced Urdu in full, living sentences.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[var(--dz-surface-alt)] p-3">
              <p className="text-[10px] font-extrabold uppercase text-[var(--dz-muted)]">Accuracy</p>
              <p className="text-xl font-extrabold text-[var(--dz-primary)]">{accuracy}%</p>
            </div>
            <div className="rounded-2xl bg-[var(--dz-surface-alt)] p-3">
              <p className="text-[10px] font-extrabold uppercase text-[var(--dz-muted)]">Score</p>
              <p className="text-xl font-extrabold">{firstTryCorrect}/{Math.max(1, scoredTotal)}</p>
            </div>
            <div className="rounded-2xl bg-[var(--dz-surface-alt)] p-3">
              <p className="text-[10px] font-extrabold uppercase text-[var(--dz-muted)]">Reward</p>
              <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
                {mode === 'restore_heart' ? '+1♥' : passed ? '+20 XP' : '+5 XP'}
              </p>
            </div>
          </div>

          <button type="button" onClick={onExit} className="dz-btn dz-btn-primary w-full py-4 text-base">
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (!current || !sentence) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[var(--dz-bg)] flex flex-col pt-safe">
      {/* Top Progress Bar */}
      <div className="max-w-xl w-full mx-auto px-4 pt-3 pb-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setConfirmExit(true)}
          aria-label="Exit lesson"
          className="p-2 -ml-2 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
        >
          <X className="w-6 h-6" />
        </button>
        <div className="flex-1 h-3 rounded-full bg-[var(--dz-border)] overflow-hidden">
          <div
            className="h-full bg-[var(--dz-primary)] rounded-full transition-all duration-300"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
        {heartsActive && (
          <div className="flex items-center gap-1 font-extrabold text-sm text-rose-500">
            <Heart className="w-5 h-5 fill-rose-500" />
            <span>{progress.hearts}</span>
          </div>
        )}
      </div>

      {/* Main Exercise Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="max-w-xl mx-auto space-y-5 pb-48">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--dz-primary)]">
              {title} · {sentence.context}
            </span>
          </div>

          <h2 className="text-xl font-extrabold leading-snug">{current.prompt}</h2>

          {/* === INTRO CARD (Sentence-First + Full Interactive Breakdown) === */}
          {current.kind === 'intro' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="2xl" />
                <p className="text-base font-bold text-[var(--dz-primary)] pt-1">{sentence.english}</p>
                <div className="pt-2">
                  <AudioButtons audioId={sentence.audioId} label="Play sentence" />
                </div>
              </div>
              <BreakdownPanel
                sentence={sentence}
                scriptMode={progress.scriptMode}
                vocabLookup={vocabLookup}
                soundEffects={progress.soundEffects}
              />
            </div>
          )}

          {/* === LISTEN & PICK === */}
          {current.kind === 'listen_pick' && (
            <div className="space-y-5 animate-dz-pop">
              <div className="dz-card p-6 flex flex-col items-center gap-3 text-center">
                <div className="w-16 h-16 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)] flex items-center justify-center">
                  <Volume2 className="w-8 h-8" />
                </div>
                <p className="text-xs font-semibold text-[var(--dz-muted)]">Listen with ear first — sentence unlocks after you answer</p>
                <AudioButtons audioId={sentence.audioId} size="lg" label="Play Audio" />
              </div>
              <div className="space-y-2.5">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100'
                        : chosen
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 animate-dz-shake'
                        : 'opacity-50'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/50'
                      : '';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answerState !== 'idle'}
                      onClick={() => {
                        setSelectedOption(opt.id);
                        playSfx('tap', progress.soundEffects);
                      }}
                      className={`dz-tile w-full p-4 text-left text-sm font-bold ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === URDU TO ENGLISH PICK === */}
          {current.kind === 'ur_to_en_pick' && (
            <div className="space-y-5 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="xl" />
                <AudioButtons audioId={sentence.audioId} size="sm" />
              </div>
              <div className="space-y-2.5">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100'
                        : chosen
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 animate-dz-shake'
                        : 'opacity-50'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/50'
                      : '';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answerState !== 'idle'}
                      onClick={() => {
                        setSelectedOption(opt.id);
                        playSfx('tap', progress.soundEffects);
                      }}
                      className={`dz-tile w-full p-4 text-left text-sm font-bold ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === GRAMMAR BLANK IN CONTEXT === */}
          {current.kind === 'grammar_blank' && (
            <div className="space-y-5 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {sentence.breakdown.map((tok, i) => {
                    if (i === current.blankIndex) {
                      const opt = current.options?.find((o) => o.id === selectedOption);
                      return (
                        <span
                          key={i}
                          className={`inline-flex items-center px-3 py-1.5 rounded-xl border-2 border-dashed min-w-[74px] justify-center font-extrabold text-base ${
                            opt
                              ? answerState === 'correct'
                                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 border-solid'
                                : answerState === 'wrong'
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200 border-solid'
                                : 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/50 text-[var(--dz-primary)] border-solid'
                              : 'border-[var(--dz-muted)] text-[var(--dz-muted)]'
                          }`}
                        >
                          {opt ? (progress.scriptMode === 'marked' ? opt.marked || opt.label : opt.plain || opt.label) : '_____'}
                        </span>
                      );
                    }
                    return (
                      <RomanText key={i} marked={tok.marked} plain={tok.plain} mode={progress.scriptMode} size="md" />
                    );
                  })}
                </div>
                <p className="text-sm font-bold text-[var(--dz-muted)] pt-1">“{sentence.english}”</p>
                {answerState !== 'idle' && <AudioButtons audioId={sentence.audioId} size="sm" />}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50'
                        : chosen
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 animate-dz-shake'
                        : 'opacity-50'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/50'
                      : '';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answerState !== 'idle'}
                      onClick={() => {
                        setSelectedOption(opt.id);
                        playSfx('tap', progress.soundEffects);
                      }}
                      className={`dz-tile p-3.5 text-center ${stateCls}`}
                    >
                      {opt.marked && opt.plain ? (
                        <RomanText marked={opt.marked} plain={opt.plain} mode={progress.scriptMode} size="md" />
                      ) : (
                        <span className="font-extrabold text-sm">{opt.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === ROLE SPOTTER (Why does this grammar work here?) === */}
          {current.kind === 'role_spotter' && (
            <div className="space-y-5 animate-dz-pop">
              <div className="dz-card p-5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Grammar in Context</span>
                </div>
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="xl" />
                <p className="text-sm font-semibold text-[var(--dz-muted)]">“{sentence.english}”</p>
                <AudioButtons audioId={sentence.audioId} size="sm" />
              </div>
              <div className="space-y-2.5">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50'
                        : chosen
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 animate-dz-shake'
                        : 'opacity-50'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/50'
                      : '';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answerState !== 'idle'}
                      onClick={() => {
                        setSelectedOption(opt.id);
                        playSfx('tap', progress.soundEffects);
                      }}
                      className={`dz-tile w-full p-4 text-left text-sm font-bold ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === WORD-BANK SENTENCE BUILDER === */}
          {current.kind === 'en_to_ur_build' && current.wordBank && (
            <div className="space-y-5 animate-dz-pop">
              <div className="dz-card p-5 space-y-2">
                <p className="text-lg font-extrabold leading-snug">“{sentence.english}”</p>
                <p className="text-xs text-[var(--dz-muted)] font-semibold">Literal flow: {sentence.literal}</p>
              </div>

              {/* Answer tray */}
              <div className="min-h-[84px] rounded-2xl border-2 border-dashed border-[var(--dz-border)] bg-[var(--dz-surface-alt)]/50 p-3 flex flex-wrap gap-2 items-start content-start">
                {pickedTileIds.length === 0 && (
                  <span className="text-xs font-semibold text-[var(--dz-muted)] m-auto">
                    Tap chunks below in Urdu word order
                  </span>
                )}
                {pickedTileIds.map((tid) => {
                  const tile = current.wordBank!.find((w) => w.id === tid)!;
                  return (
                    <button
                      key={tid}
                      type="button"
                      disabled={answerState !== 'idle'}
                      onClick={() => {
                        setPickedTileIds((prev) => prev.filter((x) => x !== tid));
                        playSfx('tap', progress.soundEffects);
                      }}
                      className="dz-tile px-3 py-2 border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60"
                    >
                      <RomanText marked={tile.marked} plain={tile.plain} mode={progress.scriptMode} size="sm" />
                    </button>
                  );
                })}
              </div>

              {/* Tile pool */}
              <div className="flex flex-wrap gap-2 justify-center">
                {current.wordBank.map((tile) => {
                  const used = pickedTileIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used || answerState !== 'idle'}
                      onClick={() => {
                        setPickedTileIds((prev) => [...prev, tile.id]);
                        playSfx('tap', progress.soundEffects);
                      }}
                      className={`dz-tile px-3.5 py-2.5 ${used ? 'opacity-25 pointer-events-none' : ''}`}
                    >
                      <RomanText marked={tile.marked} plain={tile.plain} mode={progress.scriptMode} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === MATCH PAIRS === */}
          {current.kind === 'match_pairs' && current.pairs && (
            <div className={`grid grid-cols-2 gap-3 animate-dz-pop ${matchWrongFlash ? 'animate-dz-shake' : ''}`}>
              <div className="space-y-2.5">
                {current.pairs.map((p) => {
                  const matched = matchedIds.includes(p.id);
                  const selected = matchSelectedLeft === p.id;
                  return (
                    <button
                      key={`l_${p.id}`}
                      type="button"
                      disabled={matched}
                      onClick={() => handleMatchTap('left', p.id, p.audioId)}
                      className={`dz-tile w-full p-3 text-left flex items-center justify-between gap-2 min-h-[60px] ${
                        matched
                          ? 'opacity-35 border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                          : selected
                          ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60'
                          : ''
                      }`}
                    >
                      <RomanText marked={p.marked} plain={p.plain} mode={progress.scriptMode} size="sm" />
                      {p.audioId && <Volume2 className="w-3.5 h-3.5 opacity-50 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2.5">
                {shuffledMatchRight.map((p) => {
                  const matched = matchedIds.includes(p.id);
                  const selected = matchSelectedRight === p.id;
                  return (
                    <button
                      key={`r_${p.id}`}
                      type="button"
                      disabled={matched}
                      onClick={() => handleMatchTap('right', p.id)}
                      className={`dz-tile w-full p-3 text-left text-xs font-extrabold min-h-[60px] flex items-center ${
                        matched
                          ? 'opacity-35 border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                          : selected
                          ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60'
                          : ''
                      }`}
                    >
                      {p.english}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === TYPING CHECK (Forgiving Roman Urdu) === */}
          {current.kind === 'type_roman' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-2">
                <p className="text-lg font-extrabold">“{sentence.english}”</p>
                <p className="text-xs text-[var(--dz-muted)]">No diacritics needed — casual spellings like “aap/ap” or “nahin/nahi” are accepted!</p>
                <AudioButtons audioId={sentence.audioId} size="sm" />
              </div>
              <textarea
                rows={2}
                value={typedValue}
                disabled={answerState !== 'idle'}
                onChange={(e) => setTypedValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && answerState === 'idle' && typedValue.trim()) {
                    e.preventDefault();
                    handleCheck();
                  }
                }}
                placeholder="Type in Roman Urdu…"
                className="w-full rounded-2xl border-2 border-[var(--dz-border)] bg-[var(--dz-surface)] p-4 text-base font-bold focus:outline-none focus:border-[var(--dz-primary)] resize-none"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action / Feedback Drawer */}
      <div
        className={`fixed bottom-0 inset-x-0 z-40 border-t-2 pb-safe transition-colors ${
          answerState === 'correct'
            ? 'bg-emerald-100 border-emerald-300 dark:bg-emerald-950 dark:border-emerald-800'
            : answerState === 'wrong'
            ? 'bg-rose-100 border-rose-300 dark:bg-rose-950 dark:border-rose-800'
            : 'bg-[var(--dz-surface)] border-[var(--dz-border)]'
        }`}
      >
        <div className="max-w-xl mx-auto px-4 py-3.5 space-y-3">
          {answerState !== 'idle' && (
            <div className="space-y-2.5 animate-dz-pop">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {answerState === 'correct' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p
                      className={`text-base font-extrabold ${
                        answerState === 'correct'
                          ? 'text-emerald-900 dark:text-emerald-100'
                          : 'text-rose-900 dark:text-rose-100'
                      }`}
                    >
                      {answerState === 'correct' ? 'Shābāsh! Spot on!' : 'Not quite — check the breakdown'}
                    </p>
                    {feedbackDetail && (
                      <p className="text-xs font-semibold opacity-90 leading-relaxed mt-0.5">{feedbackDetail}</p>
                    )}
                  </div>
                </div>
                {current.kind !== 'match_pairs' && (
                  <button
                    type="button"
                    onClick={() => setShowBreakdown((v) => !v)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/60 dark:bg-black/25 text-[11px] font-extrabold"
                  >
                    <span>Breakdown</span>
                    {showBreakdown ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {showBreakdown && current.kind !== 'match_pairs' && (
                <div className="max-h-52 overflow-y-auto pr-0.5">
                  <div className="mb-2 flex items-center justify-between gap-2 bg-white/70 dark:bg-black/20 rounded-xl p-2.5">
                    <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="sm" />
                    <AudioButtons audioId={sentence.audioId} size="sm" />
                  </div>
                  <BreakdownPanel
                    sentence={sentence}
                    scriptMode={progress.scriptMode}
                    vocabLookup={vocabLookup}
                    soundEffects={progress.soundEffects}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {answerState === 'idle' ? (
            current.kind === 'intro' ? (
              <button type="button" onClick={handleContinue} className="dz-btn dz-btn-primary w-full py-3.5 text-base">
                Got it — Practice it!
              </button>
            ) : current.kind === 'match_pairs' ? (
              <p className="text-center text-xs font-bold text-[var(--dz-muted)] py-1.5">
                Tap an Urdu chunk, then its matching meaning ({matchedIds.length}/{current.pairs?.length ?? 4})
              </p>
            ) : (
              <div className="flex gap-2">
                {current.kind === 'type_roman' && (
                  <button
                    type="button"
                    onClick={() => finalizeAnswer(true, `Skipped typing — review: ${sentence.marked} (${sentence.plain})`)}
                    className="dz-btn dz-btn-surface px-4 py-3.5 text-xs"
                  >
                    Skip
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheck}
                  disabled={!canCheck}
                  className={`dz-btn flex-1 py-3.5 text-base ${
                    canCheck ? 'dz-btn-primary' : 'bg-[var(--dz-border)] text-[var(--dz-muted)] cursor-not-allowed'
                  }`}
                >
                  Check
                </button>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              className={`dz-btn w-full py-3.5 text-base ${
                answerState === 'correct' ? 'dz-btn-success' : 'dz-btn-danger'
              }`}
            >
              Continue
            </button>
          )}
        </div>
      </div>

      {/* Confirm Exit Dialog */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5">
          <div className="max-w-xs w-full dz-card p-5 space-y-3 text-center animate-dz-pop">
            <h3 className="text-lg font-extrabold">Leave this lesson?</h3>
            <p className="text-xs text-[var(--dz-muted)]">Your progress inside this session won't be saved yet.</p>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setConfirmExit(false)} className="dz-btn dz-btn-primary flex-1 py-2.5 text-sm">
                Keep going
              </button>
              <button type="button" onClick={onExit} className="dz-btn dz-btn-surface flex-1 py-2.5 text-sm text-rose-600">
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
