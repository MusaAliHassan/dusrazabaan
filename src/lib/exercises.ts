import type { CurriculumData, Exercise, MatchPair, SentenceItem, TokenRole } from '../types';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickDistractorSentences(
  target: SentenceItem,
  pool: SentenceItem[],
  allSentences: SentenceItem[],
  count = 3
): SentenceItem[] {
  const sameUnit = shuffle(pool.filter((s) => s.id !== target.id && s.english !== target.english));
  const fallback = shuffle(allSentences.filter((s) => s.id !== target.id && s.unitId !== target.unitId && s.english !== target.english));
  const out: SentenceItem[] = [];
  for (const s of [...sameUnit, ...fallback]) {
    if (out.length >= count) break;
    if (!out.some((x) => x.english === s.english)) out.push(s);
  }
  return out;
}

function makeWordBank(target: SentenceItem, allSentences: SentenceItem[]): {
  bank: Array<{ id: string; marked: string; plain: string }>;
  expectedIds: string[];
} {
  // Prefer breakdown tokens so meaningful phrases stay glued cleanly ("ho gayi hai", "ke liye", "Ahl-e-Bayt")
  const tokens = target.breakdown.map((t, idx) => ({
    id: `t_${target.id}_${idx}`,
    marked: t.marked.replace(/[.,?!]+$/, ''),
    plain: t.plain.replace(/[.,?!]+$/, ''),
  }));
  const expectedIds = tokens.map((t) => t.id);

  const usedPlain = new Set(tokens.map((t) => t.plain.toLowerCase()));
  const distractorPool: Array<{ marked: string; plain: string }> = [];
  for (const s of shuffle(allSentences)) {
    if (s.unitId !== target.unitId && Math.random() > 0.35) continue;
    for (const bt of s.breakdown) {
      const p = bt.plain.replace(/[.,?!]+$/, '');
      if (!usedPlain.has(p.toLowerCase()) && p.length <= 22) {
        usedPlain.add(p.toLowerCase());
        distractorPool.push({ marked: bt.marked.replace(/[.,?!]+$/, ''), plain: p });
        if (distractorPool.length >= 3) break;
      }
    }
    if (distractorPool.length >= 3) break;
  }

  const distractors = distractorPool.map((d, idx) => ({
    id: `d_${target.id}_${idx}`,
    marked: d.marked,
    plain: d.plain,
  }));

  return {
    bank: shuffle([...tokens, ...distractors]),
    expectedIds,
  };
}

const GRAMMAR_CANDIDATE_CATS: TokenRole[] = ['postposition', 'pronoun', 'negation', 'question', 'grammar', 'polite', 'izafat'];

function makeAutoBlank(target: SentenceItem, allSentences: SentenceItem[]): Exercise | null {
  // Prefer authored blank
  if (target.blank) {
    const correctTok = target.breakdown[target.blank.tokenIndex];
    if (!correctTok) return null;
    const opts = shuffle([
      { id: 'c', label: correctTok.plain, marked: correctTok.marked.replace(/[?!.,]+$/, ''), plain: correctTok.plain.replace(/[?!.,]+$/, ''), isCorrect: true },
      ...target.blank.distractors.slice(0, 3).map((d, i) => ({
        id: `w${i}`,
        label: d.plain,
        marked: d.marked,
        plain: d.plain,
        isCorrect: false,
      })),
    ]);
    return {
      id: `ex_blank_${target.id}`,
      kind: 'grammar_blank',
      sentenceId: target.id,
      prompt: 'Choose the word that completes this sentence naturally:',
      blankIndex: target.blank.tokenIndex,
      blankReason: target.blank.reason,
      options: opts,
    };
  }

  // Otherwise auto-generate a contextual blank from a meaningful grammar/role token
  const candidateIdxs = target.breakdown
    .map((tok, idx) => ({ tok, idx }))
    .filter(({ tok }) => GRAMMAR_CANDIDATE_CATS.includes(tok.category) || tok.category === 'verb' || tok.category === 'majalis');
  if (candidateIdxs.length === 0) return null;
  const chosen = candidateIdxs[Math.floor(Math.random() * candidateIdxs.length)];
  const correctPlain = chosen.tok.plain.replace(/[?!.,]+$/, '');
  const correctMarked = chosen.tok.marked.replace(/[?!.,]+$/, '');

  const seen = new Set([correctPlain.toLowerCase()]);
  const sameCat: Array<{ marked: string; plain: string }> = [];
  for (const s of shuffle(allSentences)) {
    if (s.id === target.id) continue;
    for (const bt of s.breakdown) {
      if (bt.category !== chosen.tok.category) continue;
      const p = bt.plain.replace(/[?!.,]+$/, '');
      if (p.toLowerCase().length < 2 || seen.has(p.toLowerCase())) continue;
      seen.add(p.toLowerCase());
      sameCat.push({ marked: bt.marked.replace(/[?!.,]+$/, ''), plain: p });
      if (sameCat.length >= 3) break;
    }
    if (sameCat.length >= 3) break;
  }
  if (sameCat.length < 3) return null;

  return {
    id: `ex_blank_${target.id}`,
    kind: 'grammar_blank',
    sentenceId: target.id,
    prompt: `Fill the missing ${chosen.tok.role.toLowerCase()} in context:`,
    blankIndex: chosen.idx,
    blankReason: `"${correctMarked}" (${correctPlain}) means "${chosen.tok.literal}" — ${target.grammarNote}`,
    options: shuffle([
      { id: 'c', label: correctPlain, marked: correctMarked, plain: correctPlain, isCorrect: true },
      ...sameCat.map((d, i) => ({ id: `w${i}`, label: d.plain, marked: d.marked, plain: d.plain, isCorrect: false })),
    ]),
  };
}

function makeRoleSpotter(target: SentenceItem): Exercise | null {
  if (target.roleCheck) {
    return {
      id: `ex_role_${target.id}`,
      kind: 'role_spotter',
      sentenceId: target.id,
      prompt: target.roleCheck.prompt,
      options: shuffle([
        { id: 'c', label: target.roleCheck.answer, isCorrect: true },
        ...target.roleCheck.distractors.slice(0, 3).map((d, i) => ({ id: `w${i}`, label: d, isCorrect: false })),
      ]),
    };
  }
  return null;
}

function makeMatchPairs(sentences: SentenceItem[], curriculum: CurriculumData): Exercise | null {
  const seenPlain = new Set<string>();
  const pairs: MatchPair[] = [];
  for (const s of shuffle(sentences)) {
    for (const bt of shuffle(s.breakdown)) {
      const p = bt.plain.replace(/[?!.,]+$/, '');
      const key = p.toLowerCase();
      if (seenPlain.has(key) || bt.literal.length > 28 || p.length > 22) continue;
      if (['pronoun', 'expression', 'grammar'].includes(bt.category) && pairs.length >= 2) continue;
      seenPlain.add(key);
      const vEntry = curriculum.vocab.find((v) => v.key === key.replace(/['’‘ʻʼ]/g, ''));
      pairs.push({
        id: `mp_${key.replace(/[^a-z0-9]/g, '_')}`,
        marked: bt.marked.replace(/[?!.,]+$/, ''),
        plain: p,
        english: bt.literal,
        audioId: vEntry?.audioId,
      });
      if (pairs.length >= 4) break;
    }
    if (pairs.length >= 4) break;
  }
  if (pairs.length < 4) return null;
  return {
    id: `ex_match_${sentences[0].lessonId}`,
    kind: 'match_pairs',
    sentenceId: sentences[0].id,
    prompt: 'Match each Urdu chunk with its meaning in context:',
    pairs,
  };
}

/** Build a rich sentence-first lesson deck (intro + varied in-context drills). */
export function buildLessonExercises(lessonId: string, curriculum: CurriculumData): Exercise[] {
  const allSentences = Object.values(curriculum.sentences);
  const unit = curriculum.units.find((u) => u.lessons.some((l) => l.id === lessonId));
  const lesson = unit?.lessons.find((l) => l.id === lessonId);
  if (!unit || !lesson) return [];

  const lessonSentences = lesson.sentenceIds.map((id) => curriculum.sentences[id]).filter(Boolean);
  const unitSentences = unit.lessons.flatMap((l) => l.sentenceIds.map((id) => curriculum.sentences[id])).filter(Boolean);

  const deck: Exercise[] = [];

  // Phase 1: Introduce sentences in two waves (3 intro cards -> practice -> 3 intro cards -> mixed wrap-up)
  const mid = Math.ceil(lessonSentences.length / 2);
  const firstHalf = lessonSentences.slice(0, mid);
  const secondHalf = lessonSentences.slice(mid);

  const addDrillsFor = (subset: SentenceItem[], startIdx: number) => {
    subset.forEach((s, i) => {
      const idx = startIdx + i;
      // 1. Introduce sentence with full audio + interactive breakdown
      deck.push({
        id: `intro_${s.id}`,
        kind: 'intro',
        sentenceId: s.id,
        prompt: 'Listen & explore this sentence:',
      });

      // 2. Immediate varied drill for this sentence
      if (idx % 3 === 0) {
        const { bank, expectedIds } = makeWordBank(s, unitSentences);
        deck.push({
          id: `build_${s.id}`,
          kind: 'en_to_ur_build',
          sentenceId: s.id,
          prompt: 'Build the Urdu sentence:',
          wordBank: bank,
          expectedTokenIds: expectedIds,
        });
      } else if (idx % 3 === 1) {
        const blank = makeAutoBlank(s, allSentences);
        if (blank) {
          deck.push(blank);
        } else {
          const distractors = pickDistractorSentences(s, unitSentences, allSentences, 3);
          deck.push({
            id: `pick_${s.id}`,
            kind: 'ur_to_en_pick',
            sentenceId: s.id,
            prompt: 'What does this sentence mean?',
            options: shuffle([
              { id: 'c', label: s.english, isCorrect: true },
              ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
            ]),
          });
        }
      } else {
        const distractors = pickDistractorSentences(s, unitSentences, allSentences, 3);
        deck.push({
          id: `listen_${s.id}`,
          kind: 'listen_pick',
          sentenceId: s.id,
          prompt: 'Listen carefully and choose the meaning:',
          options: shuffle([
            { id: 'c', label: s.english, isCorrect: true },
            ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
          ]),
        });
      }
    });
  };

  addDrillsFor(firstHalf, 0);

  // Mid-lesson match pairs reinforcement from first half
  const matchEx = makeMatchPairs(firstHalf, curriculum);
  if (matchEx) deck.push(matchEx);

  addDrillsFor(secondHalf, firstHalf.length);

  // Role spotter / authored grammar blank check if available
  for (const s of lessonSentences) {
    const roleEx = makeRoleSpotter(s);
    if (roleEx) deck.push(roleEx);
  }

  // Final wrap-up: one word-bank builder OR listening + one friendly typing check on a short phrase
  const shortCand = [...lessonSentences].sort((a, b) => a.plain.length - b.plain.length)[0];
  if (shortCand && shortCand.plain.length <= 36) {
    deck.push({
      id: `type_${shortCand.id}`,
      kind: 'type_roman',
      sentenceId: shortCand.id,
      prompt: 'Type this phrase in Roman Urdu (plain spelling is fine!):',
      acceptedTyping: [shortCand.plain, shortCand.marked, ...(shortCand.altPlain || [])],
    });
  } else if (lessonSentences.length > 0) {
    const last = lessonSentences[lessonSentences.length - 1];
    const { bank, expectedIds } = makeWordBank(last, unitSentences);
    deck.push({
      id: `build_end_${last.id}`,
      kind: 'en_to_ur_build',
      sentenceId: last.id,
      prompt: 'One more! Build this sentence:',
      wordBank: bank,
      expectedTokenIds: expectedIds,
    });
  }

  return deck;
}

/** Build a short practice/review deck (also used to earn back hearts!). */
export function buildPracticeExercises(
  sentenceIds: string[],
  curriculum: CurriculumData,
  limit = 6
): Exercise[] {
  const allSentences = Object.values(curriculum.sentences);
  const chosen = shuffle(sentenceIds.map((id) => curriculum.sentences[id]).filter(Boolean)).slice(0, limit);
  const deck: Exercise[] = [];

  chosen.forEach((s, idx) => {
    const mod = idx % 4;
    if (mod === 0) {
      const distractors = pickDistractorSentences(s, allSentences, allSentences, 3);
      deck.push({
        id: `prac_listen_${s.id}_${idx}`,
        kind: 'listen_pick',
        sentenceId: s.id,
        prompt: 'Listen & pick the right meaning:',
        options: shuffle([
          { id: 'c', label: s.english, isCorrect: true },
          ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
        ]),
      });
    } else if (mod === 1) {
      const blank = makeAutoBlank(s, allSentences);
      if (blank) {
        deck.push({ ...blank, id: `prac_blank_${s.id}_${idx}` });
      } else {
        const { bank, expectedIds } = makeWordBank(s, allSentences);
        deck.push({
          id: `prac_build_${s.id}_${idx}`,
          kind: 'en_to_ur_build',
          sentenceId: s.id,
          prompt: 'Rebuild this Urdu sentence:',
          wordBank: bank,
          expectedTokenIds: expectedIds,
        });
      }
    } else if (mod === 2) {
      const { bank, expectedIds } = makeWordBank(s, allSentences);
      deck.push({
        id: `prac_build_${s.id}_${idx}`,
        kind: 'en_to_ur_build',
        sentenceId: s.id,
        prompt: 'Translate by tapping the Urdu chunks:',
        wordBank: bank,
        expectedTokenIds: expectedIds,
      });
    } else {
      const distractors = pickDistractorSentences(s, allSentences, allSentences, 3);
      deck.push({
        id: `prac_pick_${s.id}_${idx}`,
        kind: 'ur_to_en_pick',
        sentenceId: s.id,
        prompt: 'What does this mean?',
        options: shuffle([
          { id: 'c', label: s.english, isCorrect: true },
          ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
        ]),
      });
    }
  });

  if (chosen.length >= 2) {
    const mp = makeMatchPairs(chosen, curriculum);
    if (mp) deck.push({ ...mp, id: `prac_match_${Date.now()}` });
  }
  return deck;
}

/** Build a fast placement/skip check for Unit 1 ("I know basic ahval pursi"). */
export function buildUnitTestOut(unitId: string, curriculum: CurriculumData): Exercise[] {
  const unit = curriculum.units.find((u) => u.id === unitId);
  if (!unit) return [];
  const allSentences = Object.values(curriculum.sentences);
  const unitSentences = unit.lessons.flatMap((l) => l.sentenceIds.map((id) => curriculum.sentences[id])).filter(Boolean);
  const picks = shuffle(unitSentences).slice(0, 6);
  return picks.map((s, idx) => {
    const distractors = pickDistractorSentences(s, unitSentences, allSentences, 3);
    if (idx % 2 === 0) {
      return {
        id: `test_listen_${s.id}`,
        kind: 'listen_pick' as const,
        sentenceId: s.id,
        prompt: 'Quick check — listen and choose:',
        options: shuffle([
          { id: 'c', label: s.english, isCorrect: true },
          ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
        ]),
      };
    }
    return {
      id: `test_pick_${s.id}`,
      kind: 'ur_to_en_pick' as const,
      sentenceId: s.id,
      prompt: 'Quick check — what does this mean?',
      options: shuffle([
        { id: 'c', label: s.english, isCorrect: true },
        ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
      ]),
    };
  });
}
