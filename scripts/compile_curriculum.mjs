import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'data-src', 'units');
const OUT_TS_DATA = path.join(ROOT, 'src', 'data', 'curriculum.json');
const OUT_TTS_JOBS = path.join(ROOT, 'data-src', 'tts_jobs.json');

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

function slugifyWord(plain) {
  return plain
    .toLowerCase()
    .replace(/['’‘ʻʼ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normKey(plain) {
  return plain
    .toLowerCase()
    .replace(/['’‘ʻʼ.,?!;:"()\-–—]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function assertNoUrduScript(value, label) {
  if (typeof value === 'string' && URDU_SCRIPT_RE.test(value)) {
    throw new Error(`Urdu/Nastaliq script leaked into app field ${label}: ${value}`);
  }
}

async function main() {
  const files = fs
    .readdirSync(SRC_DIR)
    .filter((f) => /^unit\d+\.mjs$/.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (files.length !== 10) {
    console.warn(`Warning: expected 10 unit files, found ${files.length}: ${files.join(', ')}`);
  }

  const units = [];
  const sentences = {};
  const vocabMap = new Map();
  const sentenceJobs = [];
  const wordJobsMap = new Map();
  const seenSentenceIds = new Set();
  const seenLessonIds = new Set();

  for (const file of files) {
    const mod = await import('file://' + path.join(SRC_DIR, file));
    const unit = mod.unit;
    if (!unit || !unit.id || !Array.isArray(unit.lessons)) {
      throw new Error(`Invalid unit module: ${file}`);
    }

    const compiledLessons = [];
    for (const lesson of unit.lessons) {
      if (seenLessonIds.has(lesson.id)) {
        throw new Error(`Duplicate lesson id: ${lesson.id}`);
      }
      seenLessonIds.add(lesson.id);

      const sentenceIds = [];
      for (const s of lesson.sentences) {
        if (seenSentenceIds.has(s.id)) {
          throw new Error(`Duplicate sentence id: ${s.id}`);
        }
        seenSentenceIds.add(s.id);

        if (!s.marked || !s.plain || !s.english || !s.literal || !s.tts) {
          throw new Error(`Missing required field in sentence ${s.id} (${file})`);
        }
        if (!Array.isArray(s.breakdown) || s.breakdown.length === 0) {
          throw new Error(`Missing breakdown in sentence ${s.id} (${file})`);
        }

        // Validate no Urdu script in any displayed field
        assertNoUrduScript(s.marked, `${s.id}.marked`);
        assertNoUrduScript(s.plain, `${s.id}.plain`);
        assertNoUrduScript(s.english, `${s.id}.english`);
        assertNoUrduScript(s.literal, `${s.id}.literal`);
        assertNoUrduScript(s.grammarNote, `${s.id}.grammarNote`);
        assertNoUrduScript(s.context, `${s.id}.context`);

        const compiledBreakdown = s.breakdown.map((tok, idx) => {
          if (!tok.marked || !tok.plain || !tok.literal || !tok.role || !tok.category) {
            throw new Error(`Invalid breakdown token #${idx} in ${s.id}: ${JSON.stringify(tok)}`);
          }
          assertNoUrduScript(tok.marked, `${s.id}.breakdown[${idx}].marked`);
          assertNoUrduScript(tok.plain, `${s.id}.breakdown[${idx}].plain`);
          assertNoUrduScript(tok.literal, `${s.id}.breakdown[${idx}].literal`);
          assertNoUrduScript(tok.role, `${s.id}.breakdown[${idx}].role`);
          if (tok.note) assertNoUrduScript(tok.note, `${s.id}.breakdown[${idx}].note`);

          const key = normKey(tok.plain);
          if (key) {
            const existing = vocabMap.get(key);
            if (!existing) {
              const wordAudioId = tok.tts ? `w_${slugifyWord(tok.plain)}` : undefined;
              vocabMap.set(key, {
                key,
                marked: tok.marked.replace(/[.,?!;:"()]+$/g, ''),
                plain: tok.plain.replace(/[.,?!;:"()]+$/g, ''),
                literal: tok.literal,
                role: tok.role,
                category: tok.category,
                note: tok.note,
                sentenceIds: [s.id],
                unitOrders: [unit.order],
                audioId: wordAudioId,
              });
              if (tok.tts && wordAudioId && !wordJobsMap.has(wordAudioId)) {
                wordJobsMap.set(wordAudioId, {
                  id: wordAudioId,
                  tts: tok.tts,
                  rate: '-8%',
                });
              }
            } else {
              if (!existing.sentenceIds.includes(s.id)) existing.sentenceIds.push(s.id);
              if (!existing.unitOrders.includes(unit.order)) existing.unitOrders.push(unit.order);
              if (!existing.note && tok.note) existing.note = tok.note;
              if (!existing.audioId && tok.tts) {
                const wordAudioId = `w_${slugifyWord(tok.plain)}`;
                existing.audioId = wordAudioId;
                if (!wordJobsMap.has(wordAudioId)) {
                  wordJobsMap.set(wordAudioId, {
                    id: wordAudioId,
                    tts: tok.tts,
                    rate: '-8%',
                  });
                }
              }
            }
          }

          return {
            marked: tok.marked,
            plain: tok.plain,
            literal: tok.literal,
            role: tok.role,
            category: tok.category,
            ...(tok.note ? { note: tok.note } : {}),
          };
        });

        // Validate blank indices if provided
        if (s.blank) {
          if (
            typeof s.blank.tokenIndex !== 'number' ||
            s.blank.tokenIndex < 0 ||
            s.blank.tokenIndex >= compiledBreakdown.length
          ) {
            throw new Error(`Invalid blank.tokenIndex in ${s.id}`);
          }
          if (!Array.isArray(s.blank.distractors) || s.blank.distractors.length < 2) {
            throw new Error(`Invalid blank.distractors in ${s.id}`);
          }
          for (const d of s.blank.distractors) {
            assertNoUrduScript(d.marked, `${s.id}.blank.distractor.marked`);
            assertNoUrduScript(d.plain, `${s.id}.blank.distractor.plain`);
          }
        }

        const audioId = `s_${s.id}`;
        sentenceIds.push(s.id);

        sentences[s.id] = {
          id: s.id,
          unitId: unit.id,
          lessonId: lesson.id,
          marked: s.marked,
          plain: s.plain,
          english: s.english,
          literal: s.literal,
          context: s.context,
          domain: unit.domain,
          grammarNote: s.grammarNote,
          grammarTags: s.grammarTags || [],
          breakdown: compiledBreakdown,
          audioId,
          ...(s.blank ? { blank: s.blank } : {}),
          ...(s.roleCheck ? { roleCheck: s.roleCheck } : {}),
          ...(s.altPlain ? { altPlain: s.altPlain } : {}),
        };

        sentenceJobs.push({
          id: audioId,
          unitId: unit.id,
          tts: s.tts,
          rate: unit.domain === 'poetry' || unit.domain === 'masaib' ? '-10%' : '-5%',
        });
      }

      compiledLessons.push({
        id: lesson.id,
        unitId: unit.id,
        order: lesson.order,
        title: lesson.title,
        subtitle: lesson.subtitle,
        sentenceIds,
      });
    }

    assertNoUrduScript(unit.title, `${unit.id}.title`);
    assertNoUrduScript(unit.subtitle, `${unit.id}.subtitle`);
    assertNoUrduScript(unit.focus, `${unit.id}.focus`);

    // Validate grammarPoint references
    for (const gp of unit.grammarPoints || []) {
      if (!sentences[gp.exampleSentenceId]) {
        throw new Error(`Grammar point ${gp.id} references missing sentence ${gp.exampleSentenceId}`);
      }
      assertNoUrduScript(gp.title, `${gp.id}.title`);
      assertNoUrduScript(gp.summary, `${gp.id}.summary`);
      assertNoUrduScript(gp.patternLabel, `${gp.id}.patternLabel`);
    }

    units.push({
      id: unit.id,
      order: unit.order,
      title: unit.title,
      subtitle: unit.subtitle,
      focus: unit.focus,
      color: unit.color,
      accentBg: unit.accentBg,
      domain: unit.domain,
      ...(unit.skippable ? { skippable: true } : {}),
      ...(unit.skipLabel ? { skipLabel: unit.skipLabel } : {}),
      grammarPoints: unit.grammarPoints || [],
      lessons: compiledLessons,
    });
  }

  const vocab = Array.from(vocabMap.values()).sort((a, b) => a.plain.localeCompare(b.plain));

  const totalLessons = units.reduce((sum, u) => sum + u.lessons.length, 0);
  const totalSentences = Object.keys(sentences).length;
  const uniqueWords = vocab.length;

  const curriculum = {
    version: 1,
    appName: 'DusraZabaan',
    voice: 'ur-PK-AsadNeural',
    stats: {
      units: units.length,
      lessons: totalLessons,
      sentences: totalSentences,
      uniqueWords,
      totalEntries: totalSentences + uniqueWords,
    },
    units,
    sentences,
    vocab,
  };

  fs.mkdirSync(path.dirname(OUT_TS_DATA), { recursive: true });
  fs.writeFileSync(OUT_TS_DATA, JSON.stringify(curriculum), 'utf8');
  fs.writeFileSync(
    OUT_TTS_JOBS,
    JSON.stringify({ sentences: sentenceJobs, words: Array.from(wordJobsMap.values()) }, null, 2),
    'utf8'
  );

  console.log('Compiled curriculum successfully!');
  console.log(`  Units:         ${curriculum.stats.units}`);
  console.log(`  Lessons:       ${curriculum.stats.lessons}`);
  console.log(`  Sentences:     ${curriculum.stats.sentences}`);
  console.log(`  Unique words:  ${curriculum.stats.uniqueWords}`);
  console.log(`  Total entries: ${curriculum.stats.totalEntries}`);
  console.log(`  Audio jobs:    ${sentenceJobs.length} sentences + ${wordJobsMap.size} words`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
