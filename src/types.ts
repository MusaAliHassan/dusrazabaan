export type ScriptMode = 'both' | 'marked' | 'plain';

export type TokenRole =
  | 'pronoun'
  | 'verb'
  | 'noun'
  | 'adj'
  | 'postposition'
  | 'grammar'
  | 'polite'
  | 'negation'
  | 'question'
  | 'izafat'
  | 'majalis'
  | 'poetic'
  | 'expression';

export interface BreakdownToken {
  /** Vowel-marked Roman Urdu token (e.g. "kā", "Āp", "tashrīf") */
  marked: string;
  /** Plain everyday Roman Urdu token (e.g. "ka", "Aap", "tashreef") */
  plain: string;
  /** Literal English meaning in this sentence */
  literal: string;
  /** Short grammar role label (e.g. "possessive (m. sg.)", "polite verb") */
  role: string;
  /** Visual category color tag */
  category: TokenRole;
  /** Optional concise note explaining gender/register/usage */
  note?: string;
}

export interface SentenceItem {
  id: string;
  unitId: string;
  lessonId: string;
  /** Vowel-marked Roman Urdu sentence/phrase */
  marked: string;
  /** Plain non-voweled Roman Urdu sentence/phrase */
  plain: string;
  /** Natural English translation */
  english: string;
  /** Word-for-word literal English gloss */
  literal: string;
  /** Register/context tag (e.g. "Polite • Home", "To Kids", "Majalis", "Masa'ib", "Poetry") */
  context: string;
  /** Optional domain group */
  domain: 'ahval' | 'grammar' | 'home' | 'food' | 'parenting' | 'family' | 'life' | 'majalis' | 'masaib' | 'poetry';
  /** In-context grammar or cultural insight tied directly to THIS sentence */
  grammarNote: string;
  /** Grammar pattern tags for Phrasebook filtering */
  grammarTags: string[];
  /** Word-by-word interactive breakdown */
  breakdown: BreakdownToken[];
  /** Optional audio clip ID (relative to public/audio/, without .mp3) */
  audioId: string;
  /** Optional multiple-choice fill-in-the-blank drill tailored specifically for this sentence */
  blank?: {
    /** Index into breakdown tokens to hide */
    tokenIndex: number;
    /** 3 plausible distractor strings (matched in plain/marked format) */
    distractors: Array<{ marked: string; plain: string }>;
    /** Short hint shown on answer explaining why that word fits */
    reason: string;
  };
  /** Optional spot-the-grammar comprehension question */
  roleCheck?: {
    prompt: string;
    answer: string;
    distractors: string[];
  };
  /** Accepted extra English paraphrases or notes (optional) */
  altPlain?: string[];
}

export interface GrammarPoint {
  id: string;
  title: string;
  summary: string;
  exampleSentenceId: string;
  patternLabel: string;
}

export interface Lesson {
  id: string;
  unitId: string;
  order: number;
  title: string;
  subtitle: string;
  sentenceIds: string[];
}

export interface Unit {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  focus: string;
  color: string;
  accentBg: string;
  domain: SentenceItem['domain'];
  /** Whether Unit offers a prominent "I know this" skip button */
  skippable?: boolean;
  skipLabel?: string;
  grammarPoints: GrammarPoint[];
  lessons: Lesson[];
}

export interface VocabIndexItem {
  key: string;
  marked: string;
  plain: string;
  literal: string;
  role: string;
  category: TokenRole;
  note?: string;
  sentenceIds: string[];
  unitOrders: number[];
  audioId?: string;
}

export interface CurriculumData {
  version: number;
  appName: string;
  voice: string;
  stats: {
    units: number;
    lessons: number;
    sentences: number;
    uniqueWords: number;
    totalEntries: number;
  };
  units: Unit[];
  sentences: Record<string, SentenceItem>;
  vocab: VocabIndexItem[];
}

export interface AudioManifest {
  sourceType: 'human-recordings';
  attribution: string;
  totalFiles: number;
  totalBytes: number;
  units: Record<string, string[]>;
  wordClips: string[];
  wordMap: Record<string, string>;
  sentenceMap: Record<string, string>;
}

export type ExerciseKind =
  | 'intro'
  | 'listen_pick'
  | 'en_to_ur_build'
  | 'ur_to_en_pick'
  | 'grammar_blank'
  | 'role_spotter'
  | 'match_pairs'
  | 'type_roman';

export interface MatchPair {
  id: string;
  marked: string;
  plain: string;
  english: string;
  audioId?: string;
}

export interface Exercise {
  id: string;
  kind: ExerciseKind;
  sentenceId: string;
  prompt: string;
  /** For mc questions */
  options?: Array<{
    id: string;
    label: string;
    marked?: string;
    plain?: string;
    sublabel?: string;
    isCorrect: boolean;
  }>;
  /** For word-bank sentence building */
  wordBank?: Array<{
    id: string;
    marked: string;
    plain: string;
  }>;
  expectedTokenIds?: string[];
  /** For grammar blank */
  blankIndex?: number;
  blankReason?: string;
  /** For match pairs */
  pairs?: MatchPair[];
  /** Accepted plain Roman answers for typing */
  acceptedTyping?: string[];
}

export interface ReviewItem {
  sentenceId: string;
  box: number; // 0..4 Leitner box
  dueAt: number; // timestamp ms
  seen: number;
  correct: number;
  wrong: number;
}

export interface UserProgress {
  onboarded: boolean;
  scriptMode: ScriptMode;
  darkMode: 'system' | 'light' | 'dark';
  soundEffects: boolean;
  autoPlayAudio: boolean;
  slowByDefault: boolean;
  dailyGoalXp: number;
  xp: number;
  xpToday: number;
  lastStudyDate: string; // YYYY-MM-DD
  streak: number;
  longestStreak: number;
  hearts: number;
  maxHearts: number;
  lastHeartLostAt: number; // timestamp ms
  completedLessons: string[];
  skippedUnits: string[];
  masteredSentences: string[];
  reviews: Record<string, ReviewItem>;
  totalCorrect: number;
  totalAnswered: number;
  installBannerDismissed: boolean;
}
