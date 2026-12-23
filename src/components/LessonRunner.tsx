import { useEffect, useMemo, useState } from 'react';
import { X, Heart, CheckCircle2, XCircle, Volume2, ChevronDown, ChevronUp } from 'lucide-react';
import type { AudioManifest, CurriculumData, Exercise, SentenceItem, UserProgress } from '../types';
import { getRecordedWordsForSentence, playClip, playSfx, resolveSentenceAudio } from '../lib/audio';
import { isTypingCloseEnough } from '../lib/romanize';
import { RomanText } from './RomanText';
import { AudioButtons } from './AudioButtons';
import { BreakdownPanel } from './BreakdownPanel';

interface LessonRunnerProps {
  title: string;
  exercises: Exercise[];
  mode: 'lesson' | 'practice' | 'restore_heart' | 'test_out';
  curriculum: CurriculumData;
  progress: UserProgress;
  audioManifest: AudioManifest | null;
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
  audioManifest,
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

  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [pickedTileIds, setPickedTileIds] = useState<string[]>([]);
  const [typedValue, setTypedValue] = useState('');
  const [matchSelectedLeft, setMatchSelectedLeft] = useState<string | null>(null);
  const [matchSelectedRight, setMatchSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchWrongFlash, setMatchWrongFlash] = useState(false);

  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [scoredTotal, setScoredTotal] = useState(0);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());
  const [finished, setFinished] = useState(false);
  const [outOfHearts, setOutOfHearts] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const current = queue[index];
  const sentence: SentenceItem | undefined = current ? curriculum.sentences[current.sentenceId] : undefined;
  const fullAudioId = sentence ? resolveSentenceAudio(audioManifest, sentence.id) : null;
  const recordedWords = useMemo(
    () => (sentence ? getRecordedWordsForSentence(audioManifest, sentence.breakdown) : []),
    [sentence, audioManifest]
  );

  const shuffledMatchRight = useMemo(() => {
    if (!current || current.kind !== 'match_pairs' || !current.pairs) return [];
    const copy = [...current.pairs];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = (i * 7 + current.id.length) % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [current]);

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

    if (!current || !sentence || !fullAudioId || finished || outOfHearts) return;
    if (progress.autoPlayAudio && ['intro', 'listen_pick', 'ur_to_en_pick'].includes(current.kind)) {
      const timer = setTimeout(() => {
        playClip(fullAudioId, { slow: progress.slowByDefault });
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [index, finished, outOfHearts]); // eslint-disable-line react-hooks/exhaustive-deps

  const heartsActive = mode === 'lesson';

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
        setQueue((prev) => [...prev, { ...current, id: `${current.id}_retry` }]);
      }
    }
  };

  const canCheck = (() => {
    if (!current) return false;
    if (current.kind === 'intro') return true;
    if (['listen_pick', 'ur_to_en_pick', 'grammar_blank', 'role_spotter'].includes(current.kind)) return selectedOption !== null;
    if (current.kind === 'en_to_ur_build') return pickedTileIds.length > 0;
    if (current.kind === 'type_roman') return typedValue.trim().length > 0;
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
          ? sentence.english
          : `Answer: ${right?.label ?? sentence.english}`;
      finalizeAnswer(ok, detail);
      return;
    }

    if (current.kind === 'en_to_ur_build' && current.wordBank && current.expectedTokenIds) {
      const chosenTokens = pickedTileIds.map((id) => current.wordBank!.find((w) => w.id === id)!);
      const expectedTokens = current.expectedTokenIds.map((id) => current.wordBank!.find((w) => w.id === id)!);
      const ok =
        chosenTokens.length === expectedTokens.length &&
        chosenTokens.every((tok, idx) => tok.plain.toLowerCase() === expectedTokens[idx].plain.toLowerCase());
      finalizeAnswer(ok, ok ? sentence.plain : `${sentence.marked} (${sentence.plain})`);
      if (ok && fullAudioId) playClip(fullAudioId);
      return;
    }

    if (current.kind === 'type_roman' && current.acceptedTyping) {
      const ok = isTypingCloseEnough(typedValue, current.acceptedTyping);
      finalizeAnswer(ok, ok ? `${sentence.marked} (${sentence.plain})` : `Suggested: ${sentence.plain}`);
      if (ok && fullAudioId) playClip(fullAudioId);
    }
  };

  const handleMatchTap = (side: 'left' | 'right', id: string, audioId?: string) => {
    if (matchedIds.includes(id) || answerState !== 'idle') return;
    if (side === 'left' && audioId) playClip(audioId);
    else playSfx('tap', progress.soundEffects);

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
        if (current?.pairs && nextMatched.length === current.pairs.length) {
          finalizeAnswer(true, 'All matched.');
        }
      } else {
        setMatchWrongFlash(true);
        playSfx('wrong', progress.soundEffects);
        setTimeout(() => {
          setMatchWrongFlash(false);
          setMatchSelectedLeft(null);
          setMatchSelectedRight(null);
        }, 320);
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
        <div className="max-w-sm w-full dz-card p-6 space-y-4">
          <h2 className="font-serif-urdu text-2xl font-bold">Out of hearts</h2>
          <p className="text-sm text-[var(--dz-muted)] leading-relaxed">
            Do a short review drill to restore a heart right away, or wait for hearts to refill.
          </p>
          <div className="space-y-2 pt-2">
            <button type="button" onClick={onGoRestoreHeart} className="dz-btn dz-btn-primary w-full py-3 text-sm">
              Restore a heart
            </button>
            <button type="button" onClick={onExit} className="dz-btn dz-btn-surface w-full py-2.5 text-sm">
              Back to course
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
        <div className="max-w-sm w-full dz-card p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--dz-primary)]">
              {mode === 'restore_heart' ? 'Practice done' : 'Session complete'}
            </p>
            <h2 className="font-serif-urdu text-2xl font-bold mt-1">
              {mode === 'restore_heart'
                ? 'One heart restored'
                : mode === 'test_out'
                ? passed
                  ? 'Unit unlocked'
                  : 'Keep practicing'
                : 'Lesson finished'}
            </h2>
            {mode === 'test_out' && !passed && (
              <p className="text-xs text-[var(--dz-muted)] mt-1">
                Aim for 4 out of 6 to skip ahead, or start directly from Lesson 1.
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 border-y border-[var(--dz-border)] py-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[var(--dz-muted)]">Accuracy</p>
              <p className="text-lg font-bold text-[var(--dz-primary)]">{accuracy}%</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[var(--dz-muted)]">Score</p>
              <p className="text-lg font-bold">{firstTryCorrect}/{Math.max(1, scoredTotal)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[var(--dz-muted)]">Added</p>
              <p className="text-lg font-bold text-[var(--dz-accent)]">
                {mode === 'restore_heart' ? '+1 heart' : passed ? '+20 XP' : '+5 XP'}
              </p>
            </div>
          </div>

          <button type="button" onClick={onExit} className="dz-btn dz-btn-primary w-full py-3.5 text-sm">
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (!current || !sentence) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[var(--dz-bg)] flex flex-col pt-safe">
      {/* Top Bar */}
      <div className="max-w-xl w-full mx-auto px-4 pt-3 pb-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setConfirmExit(true)}
          aria-label="Exit lesson"
          className="p-1.5 -ml-1.5 text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex-1 h-1.5 rounded-full bg-[var(--dz-border)] overflow-hidden">
          <div
            className="h-full bg-[var(--dz-primary)] rounded-full transition-all duration-300"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
        {heartsActive && (
          <div className="flex items-center gap-1 text-xs font-semibold text-[var(--dz-danger)]">
            <Heart className="w-4 h-4 fill-current" />
            <span>{progress.hearts}</span>
          </div>
        )}
      </div>

      {/* Main Exercise Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-xl mx-auto space-y-5 pb-48">
          <p className="text-xs font-medium text-[var(--dz-muted)]">
            {title} · {sentence.context}
          </p>

          <h2 className="text-lg font-semibold leading-snug">{current.prompt}</h2>

          {/* INTRO CARD */}
          {current.kind === 'intro' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="2xl" />
                <p className="text-[15px] font-medium text-[var(--dz-primary)] pt-1">{sentence.english}</p>
                {fullAudioId ? (
                  <div className="pt-2">
                    <AudioButtons audioId={fullAudioId} label="Play recording" />
                  </div>
                ) : recordedWords.length > 0 ? (
                  <div className="pt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[var(--dz-muted)] mr-1">Word audio:</span>
                    {recordedWords.map((rw) => (
                      <button
                        key={rw.audioId}
                        type="button"
                        onClick={() => playClip(rw.audioId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--dz-border)] bg-[var(--dz-surface-alt)] text-xs font-medium text-[var(--dz-primary)] hover:border-[var(--dz-primary)]"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>{rw.label}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <BreakdownPanel
                sentence={sentence}
                scriptMode={progress.scriptMode}
                audioManifest={audioManifest}
                soundEffects={progress.soundEffects}
              />
            </div>
          )}

          {/* LISTEN & PICK (only generated when real human sentence audio exists) */}
          {current.kind === 'listen_pick' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 flex items-center justify-between gap-3">
                <p className="text-xs text-[var(--dz-muted)]">Real speaker recording. Pick the meaning.</p>
                <AudioButtons audioId={fullAudioId} size="md" label="Play" />
              </div>
              <div className="space-y-2">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                        : chosen
                        ? 'border-[var(--dz-danger)] bg-[var(--dz-danger-soft)] animate-dz-shake'
                        : 'opacity-45'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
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
                      className={`dz-tile w-full p-3.5 text-left text-sm font-medium ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* URDU TO ENGLISH */}
          {current.kind === 'ur_to_en_pick' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="xl" />
                {fullAudioId ? (
                  <AudioButtons audioId={fullAudioId} size="sm" />
                ) : null}
              </div>
              <div className="space-y-2">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                        : chosen
                        ? 'border-[var(--dz-danger)] bg-[var(--dz-danger-soft)] animate-dz-shake'
                        : 'opacity-45'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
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
                      className={`dz-tile w-full p-3.5 text-left text-sm font-medium ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* GRAMMAR BLANK */}
          {current.kind === 'grammar_blank' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {sentence.breakdown.map((tok, i) => {
                    if (i === current.blankIndex) {
                      const opt = current.options?.find((o) => o.id === selectedOption);
                      return (
                        <span
                          key={i}
                          className={`inline-flex items-center px-3 py-1 rounded-md border border-dashed min-w-[68px] justify-center font-serif-urdu font-semibold text-base ${
                            opt
                              ? answerState === 'correct'
                                ? 'border-[var(--dz-success)] bg-[var(--dz-success-soft)] border-solid'
                                : answerState === 'wrong'
                                ? 'border-[var(--dz-danger)] bg-[var(--dz-danger-soft)] border-solid'
                                : 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] border-solid'
                              : 'border-[var(--dz-muted)] text-[var(--dz-muted)]'
                          }`}
                        >
                          {opt ? (progress.scriptMode === 'marked' ? opt.marked || opt.label : opt.plain || opt.label) : '____'}
                        </span>
                      );
                    }
                    return <RomanText key={i} marked={tok.marked} plain={tok.plain} mode={progress.scriptMode} size="md" />;
                  })}
                </div>
                <p className="text-sm text-[var(--dz-muted)]">{sentence.english}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                        : chosen
                        ? 'border-[var(--dz-danger)] bg-[var(--dz-danger-soft)] animate-dz-shake'
                        : 'opacity-45'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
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
                      className={`dz-tile p-3 text-center ${stateCls}`}
                    >
                      {opt.marked && opt.plain ? (
                        <RomanText marked={opt.marked} plain={opt.plain} mode={progress.scriptMode} size="md" />
                      ) : (
                        <span className="font-semibold text-sm">{opt.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ROLE SPOTTER */}
          {current.kind === 'role_spotter' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-2">
                <RomanText marked={sentence.marked} plain={sentence.plain} mode={progress.scriptMode} size="xl" />
                <p className="text-sm text-[var(--dz-muted)]">{sentence.english}</p>
              </div>
              <div className="space-y-2">
                {current.options?.map((opt) => {
                  const chosen = selectedOption === opt.id;
                  const stateCls =
                    answerState !== 'idle'
                      ? opt.isCorrect
                        ? 'border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                        : chosen
                        ? 'border-[var(--dz-danger)] bg-[var(--dz-danger-soft)] animate-dz-shake'
                        : 'opacity-45'
                      : chosen
                      ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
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
                      className={`dz-tile w-full p-3.5 text-left text-sm font-medium ${stateCls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* WORD-BANK SENTENCE BUILDER */}
          {current.kind === 'en_to_ur_build' && current.wordBank && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-1.5">
                <p className="font-serif-urdu text-lg font-semibold leading-snug">{sentence.english}</p>
                <p className="text-xs text-[var(--dz-muted)]">Literal order: {sentence.literal}</p>
              </div>
              <div className="min-h-[76px] rounded-xl border border-dashed border-[var(--dz-border)] bg-[var(--dz-surface-alt)]/50 p-3 flex flex-wrap gap-2 items-start content-start">
                {pickedTileIds.length === 0 && (
                  <span className="text-xs text-[var(--dz-muted)] m-auto">
                    Tap chunks below in Urdu order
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
                      className="dz-tile px-3 py-1.5 border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]"
                    >
                      <RomanText marked={tile.marked} plain={tile.plain} mode={progress.scriptMode} size="sm" />
                    </button>
                  );
                })}
              </div>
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
                      className={`dz-tile px-3 py-2 ${used ? 'opacity-25 pointer-events-none' : ''}`}
                    >
                      <RomanText marked={tile.marked} plain={tile.plain} mode={progress.scriptMode} size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MATCH PAIRS */}
          {current.kind === 'match_pairs' && current.pairs && (
            <div className={`grid grid-cols-2 gap-2.5 animate-dz-pop ${matchWrongFlash ? 'animate-dz-shake' : ''}`}>
              <div className="space-y-2">
                {current.pairs.map((p) => {
                  const matched = matchedIds.includes(p.id);
                  const selected = matchSelectedLeft === p.id;
                  return (
                    <button
                      key={`l_${p.id}`}
                      type="button"
                      disabled={matched}
                      onClick={() => handleMatchTap('left', p.id, p.audioId)}
                      className={`dz-tile w-full p-3 text-left flex items-center justify-between gap-2 min-h-[54px] ${
                        matched
                          ? 'opacity-35 border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                          : selected
                          ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
                          : ''
                      }`}
                    >
                      <RomanText marked={p.marked} plain={p.plain} mode={progress.scriptMode} size="sm" />
                      {p.audioId && <Volume2 className="w-3.5 h-3.5 opacity-60 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2">
                {shuffledMatchRight.map((p) => {
                  const matched = matchedIds.includes(p.id);
                  const selected = matchSelectedRight === p.id;
                  return (
                    <button
                      key={`r_${p.id}`}
                      type="button"
                      disabled={matched}
                      onClick={() => handleMatchTap('right', p.id)}
                      className={`dz-tile w-full p-3 text-left text-xs font-medium min-h-[54px] flex items-center ${
                        matched
                          ? 'opacity-35 border-[var(--dz-success)] bg-[var(--dz-success-soft)]'
                          : selected
                          ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)]'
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

          {/* TYPING */}
          {current.kind === 'type_roman' && (
            <div className="space-y-4 animate-dz-pop">
              <div className="dz-card p-5 space-y-1.5">
                <p className="font-serif-urdu text-lg font-semibold">{sentence.english}</p>
                <p className="text-xs text-[var(--dz-muted)]">Plain spelling is fine (e.g. "aap" or "nahin").</p>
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
                placeholder="Type in Roman Urdu..."
                className="w-full rounded-xl border border-[var(--dz-border)] bg-[var(--dz-surface)] p-4 text-base font-medium focus:outline-none focus:border-[var(--dz-primary)] resize-none"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Drawer */}
      <div
        className={`fixed bottom-0 inset-x-0 z-40 border-t pb-safe transition-colors ${
          answerState === 'correct'
            ? 'bg-[var(--dz-success-soft)] border-[var(--dz-success)]/40'
            : answerState === 'wrong'
            ? 'bg-[var(--dz-danger-soft)] border-[var(--dz-danger)]/40'
            : 'bg-[var(--dz-surface)] border-[var(--dz-border)]'
        }`}
      >
        <div className="max-w-xl mx-auto px-4 py-3.5 space-y-3">
          {answerState !== 'idle' && (
            <div className="space-y-2.5 animate-dz-pop">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {answerState === 'correct' ? (
                    <CheckCircle2 className="w-5 h-5 text-[var(--dz-success)] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[var(--dz-danger)] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className={`text-sm font-semibold ${answerState === 'correct' ? 'text-[var(--dz-success)]' : 'text-[var(--dz-danger)]'}`}>
                      {answerState === 'correct' ? 'Correct' : 'Incorrect'}
                    </p>
                    {feedbackDetail && (
                      <p className="text-xs text-[var(--dz-text)]/90 leading-relaxed mt-0.5">{feedbackDetail}</p>
                    )}
                  </div>
                </div>
                {current.kind !== 'match_pairs' && (
                  <button
                    type="button"
                    onClick={() => setShowBreakdown((v) => !v)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--dz-border)] bg-[var(--dz-surface)] text-[11px] font-medium"
                  >
                    <span>Breakdown</span>
                    {showBreakdown ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {showBreakdown && current.kind !== 'match_pairs' && (
                <div className="max-h-52 overflow-y-auto pr-0.5">
                  <BreakdownPanel
                    sentence={sentence}
                    scriptMode={progress.scriptMode}
                    audioManifest={audioManifest}
                    soundEffects={progress.soundEffects}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {answerState === 'idle' ? (
            current.kind === 'intro' ? (
              <button type="button" onClick={handleContinue} className="dz-btn dz-btn-primary w-full py-3 text-sm">
                Practice this sentence
              </button>
            ) : current.kind === 'match_pairs' ? (
              <p className="text-center text-xs text-[var(--dz-muted)] py-1.5">
                Match pairs ({matchedIds.length}/{current.pairs?.length ?? 4})
              </p>
            ) : (
              <div className="flex gap-2">
                {current.kind === 'type_roman' && (
                  <button
                    type="button"
                    onClick={() => finalizeAnswer(true, `Skipped. Reference: ${sentence.marked} (${sentence.plain})`)}
                    className="dz-btn dz-btn-surface px-4 py-3 text-xs"
                  >
                    Skip
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheck}
                  disabled={!canCheck}
                  className={`dz-btn flex-1 py-3 text-sm ${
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
              className={`dz-btn w-full py-3 text-sm ${answerState === 'correct' ? 'dz-btn-success' : 'dz-btn-danger'}`}
            >
              Continue
            </button>
          )}
        </div>
      </div>

      {confirmExit && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
          <div className="max-w-xs w-full dz-card p-5 space-y-3">
            <h3 className="font-serif-urdu text-lg font-bold">Leave session?</h3>
            <p className="text-xs text-[var(--dz-muted)]">Progress from this session will not be marked complete.</p>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setConfirmExit(false)} className="dz-btn dz-btn-primary flex-1 py-2.5 text-xs">
                Stay
              </button>
              <button type="button" onClick={onExit} className="dz-btn dz-btn-surface flex-1 py-2.5 text-xs text-[var(--dz-danger)]">
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
