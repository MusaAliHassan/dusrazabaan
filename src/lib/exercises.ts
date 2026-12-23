import type { AudioManifest, CurriculumData, Exercise, MatchPair, SentenceItem, TokenRole } from '../types';
import { normWordKey, resolveSentenceAudio, resolveWordAudio } from './audio';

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

function makeWordBank(target: SentenceItem, allSentences: SentenceItem[]) {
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

  return {
    bank: shuffle([...tokens, ...distractorPool.map((d, idx) => ({ id: `d_${target.id}_${idx}`, ...d }))]),
    expectedIds,
  };
}

const GRAMMAR_CANDIDATE_CATS: TokenRole[] = ['postposition', 'pronoun', 'negation', 'question', 'grammar', 'polite', 'izafat'];

function makeAutoBlank(target: SentenceItem, allSentences: SentenceItem[]): Exercise | null {
  if (target.blank) {
    const correctTok = target.breakdown[target.blank.tokenIndex];
    if (!correctTok) return null;
    const opts = shuffle([
      {
        id: 'c',
        label: correctTok.plain,
        marked: correctTok.marked.replace(/[?!.,]+$/, ''),
        plain: correctTok.plain.replace(/[?!.,]+$/, ''),
        isCorrect: true,
      },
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
      prompt: 'Complete this sentence:',
      blankIndex: target.blank.tokenIndex,
      blankReason: target.blank.reason,
      options: opts,
    };
  }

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
    prompt: `Pick the missing ${chosen.tok.role.toLowerCase()}:`,
    blankIndex: chosen.idx,
    blankReason: `"${correctMarked}" (${correctPlain}) means "${chosen.tok.literal}". ${target.grammarNote}`,
    options: shuffle([
      { id: 'c', label: correctPlain, marked: correctMarked, plain: correctPlain, isCorrect: true },
      ...sameCat.map((d, i) => ({ id: `w${i}`, label: d.plain, marked: d.marked, plain: d.plain, isCorrect: false })),
    ]),
  };
}

function makeMatchPairs(sentences: SentenceItem[], manifest: AudioManifest | null): Exercise | null {
  const seenPlain = new Set<string>();
  const pairs: MatchPair[] = [];
  for (const s of shuffle(sentences)) {
    for (const bt of shuffle(s.breakdown)) {
      const p = bt.plain.replace(/[?!.,]+$/, '');
      const key = normWordKey(p);
      if (seenPlain.has(key) || bt.literal.length > 28 || p.length > 22) continue;
      if (['pronoun', 'expression', 'grammar'].includes(bt.category) && pairs.length >= 2) continue;
      seenPlain.add(key);
      pairs.push({
        id: `mp_${key.replace(/[^a-z0-9]/g, '_')}`,
        marked: bt.marked.replace(/[?!.,]+$/, ''),
        plain: p,
        english: bt.literal,
        audioId: resolveWordAudio(manifest, p) ?? undefined,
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
    prompt: 'Match each phrase with its meaning:',
    pairs,
  };
}

export function buildLessonExercises(
  lessonId: string,
  curriculum: CurriculumData,
  manifest: AudioManifest | null
): Exercise[] {
  const allSentences = Object.values(curriculum.sentences);
  const unit = curriculum.units.find((u) => u.lessons.some((l) => l.id === lessonId));
  const lesson = unit?.lessons.find((l) => l.id === lessonId);
  if (!unit || !lesson) return [];

  const lessonSentences = lesson.sentenceIds.map((id) => curriculum.sentences[id]).filter(Boolean);
  const unitSentences = unit.lessons.flatMap((l) => l.sentenceIds.map((id) => curriculum.sentences[id])).filter(Boolean);

  const deck: Exercise[] = [];
  const mid = Math.ceil(lessonSentences.length / 2);

  const addDrillsFor = (subset: SentenceItem[], startIdx: number) => {
    subset.forEach((s, i) => {
      const idx = startIdx + i;
      const hasFullAudio = Boolean(resolveSentenceAudio(manifest, s.id));

      deck.push({
        id: `intro_${s.id}`,
        kind: 'intro',
        sentenceId: s.id,
        prompt: 'Read and break down this sentence:',
      });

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
      } else if (hasFullAudio) {
        const distractors = pickDistractorSentences(s, unitSentences, allSentences, 3);
        deck.push({
          id: `listen_${s.id}`,
          kind: 'listen_pick',
          sentenceId: s.id,
          prompt: 'Listen and choose the meaning:',
          options: shuffle([
            { id: 'c', label: s.english, isCorrect: true },
            ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
          ]),
        });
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
    });
  };

  addDrillsFor(lessonSentences.slice(0, mid), 0);
  const matchEx = makeMatchPairs(lessonSentences.slice(0, mid), manifest);
  if (matchEx) deck.push(matchEx);
  addDrillsFor(lessonSentences.slice(mid), mid);

  for (const s of lessonSentences) {
    if (s.roleCheck) {
      deck.push({
        id: `ex_role_${s.id}`,
        kind: 'role_spotter',
        sentenceId: s.id,
        prompt: s.roleCheck.prompt,
        options: shuffle([
          { id: 'c', label: s.roleCheck.answer, isCorrect: true },
          ...s.roleCheck.distractors.slice(0, 3).map((d, i) => ({ id: `w${i}`, label: d, isCorrect: false })),
        ]),
      });
    }
  }

  const shortCand = [...lessonSentences].sort((a, b) => a.plain.length - b.plain.length)[0];
  if (shortCand && shortCand.plain.length <= 36) {
    deck.push({
      id: `type_${shortCand.id}`,
      kind: 'type_roman',
      sentenceId: shortCand.id,
      prompt: 'Type this in Roman Urdu:',
      acceptedTyping: [shortCand.plain, shortCand.marked, ...(shortCand.altPlain || [])],
    });
  }

  return deck;
}

export function buildPracticeExercises(
  sentenceIds: string[],
  curriculum: CurriculumData,
  manifest: AudioManifest | null,
  limit = 6
): Exercise[] {
  const allSentences = Object.values(curriculum.sentences);
  const chosen = shuffle(sentenceIds.map((id) => curriculum.sentences[id]).filter(Boolean)).slice(0, limit);
  const deck: Exercise[] = [];

  chosen.forEach((s, idx) => {
    const hasFullAudio = Boolean(resolveSentenceAudio(manifest, s.id));
    const mod = idx % 3;
    if (hasFullAudio && mod === 0) {
      const distractors = pickDistractorSentences(s, allSentences, allSentences, 3);
      deck.push({
        id: `prac_listen_${s.id}_${idx}`,
        kind: 'listen_pick',
        sentenceId: s.id,
        prompt: 'Listen and choose the meaning:',
        options: shuffle([
          { id: 'c', label: s.english, isCorrect: true },
          ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
        ]),
      });
    } else if (mod === 0) {
      const blank = makeAutoBlank(s, allSentences);
      if (blank) {
        deck.push({ ...blank, id: `prac_blank_${s.id}_${idx}` });
      } else {
        const { bank, expectedIds } = makeWordBank(s, allSentences);
        deck.push({
          id: `prac_build_${s.id}_${idx}`,
          kind: 'en_to_ur_build',
          sentenceId: s.id,
          prompt: 'Rebuild the Urdu sentence:',
          wordBank: bank,
          expectedTokenIds: expectedIds,
        });
      }
    } else if (mod === 1) {
      const { bank, expectedIds } = makeWordBank(s, allSentences);
      deck.push({
        id: `prac_build_${s.id}_${idx}`,
        kind: 'en_to_ur_build',
        sentenceId: s.id,
        prompt: 'Build the Urdu sentence:',
        wordBank: bank,
        expectedTokenIds: expectedIds,
      });
    } else {
      const distractors = pickDistractorSentences(s, allSentences, allSentences, 3);
      deck.push({
        id: `prac_pick_${s.id}_${idx}`,
        kind: 'ur_to_en_pick',
        sentenceId: s.id,
        prompt: 'What does this sentence mean?',
        options: shuffle([
          { id: 'c', label: s.english, isCorrect: true },
          ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
        ]),
      });
    }
  });

  if (chosen.length >= 2) {
    const mp = makeMatchPairs(chosen, manifest);
    if (mp) deck.push({ ...mp, id: `prac_match_${Date.now()}` });
  }
  return deck;
}

export function buildUnitTestOut(
  unitId: string,
  curriculum: CurriculumData,
  manifest: AudioManifest | null
): Exercise[] {
  const unit = curriculum.units.find((u) => u.id === unitId);
  if (!unit) return [];
  const allSentences = Object.values(curriculum.sentences);
  const unitSentences = unit.lessons.flatMap((l) => l.sentenceIds.map((id) => curriculum.sentences[id])).filter(Boolean);
  const picks = shuffle(unitSentences).slice(0, 6);
  return picks.map((s) => {
    const distractors = pickDistractorSentences(s, unitSentences, allSentences, 3);
    if (resolveSentenceAudio(manifest, s.id)) {
      return {
        id: `test_listen_${s.id}`,
        kind: 'listen_pick' as const,
        sentenceId: s.id,
        prompt: 'Quick check:',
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
      prompt: 'What does this mean?',
      options: shuffle([
        { id: 'c', label: s.english, isCorrect: true },
        ...distractors.map((d, j) => ({ id: `w${j}`, label: d.english, isCorrect: false })),
      ]),
    };
  });
}
