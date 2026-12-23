import type { ReviewItem, UserProgress } from '../types';

const STORAGE_KEY = 'dusrazabaan.progress.v1';
export const HEART_REGEN_MS = 30 * 60 * 1000; // 1 heart every 30 min
export const MAX_HEARTS = 5;

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayKey(d);
}

export function createInitialProgress(): UserProgress {
  return {
    onboarded: false,
    scriptMode: 'both',
    darkMode: 'system',
    soundEffects: true,
    autoPlayAudio: true,
    slowByDefault: false,
    dailyGoalXp: 40,
    xp: 0,
    xpToday: 0,
    lastStudyDate: '',
    streak: 0,
    longestStreak: 0,
    hearts: MAX_HEARTS,
    maxHearts: MAX_HEARTS,
    lastHeartLostAt: 0,
    completedLessons: [],
    skippedUnits: [],
    masteredSentences: [],
    reviews: {},
    totalCorrect: 0,
    totalAnswered: 0,
    installBannerDismissed: false,
  };
}

export function applyHeartRegen(p: UserProgress, now = Date.now()): UserProgress {
  if (p.hearts >= p.maxHearts || !p.lastHeartLostAt) return p;
  const elapsed = now - p.lastHeartLostAt;
  const gained = Math.floor(elapsed / HEART_REGEN_MS);
  if (gained <= 0) return p;
  const nextHearts = Math.min(p.maxHearts, p.hearts + gained);
  return {
    ...p,
    hearts: nextHearts,
    lastHeartLostAt: nextHearts >= p.maxHearts ? 0 : p.lastHeartLostAt + gained * HEART_REGEN_MS,
  };
}

export function msUntilNextHeart(p: UserProgress, now = Date.now()): number {
  if (p.hearts >= p.maxHearts || !p.lastHeartLostAt) return 0;
  const rem = HEART_REGEN_MS - ((now - p.lastHeartLostAt) % HEART_REGEN_MS);
  return Math.max(0, rem);
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const merged: UserProgress = { ...createInitialProgress(), ...parsed };
    // Reset daily XP if day rolled over
    const today = todayKey();
    if (merged.lastStudyDate && merged.lastStudyDate !== today) {
      merged.xpToday = 0;
      if (merged.lastStudyDate !== yesterdayKey()) {
        merged.streak = 0;
      }
    }
    return applyHeartRegen(merged);
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(p: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // storage quota or privacy mode — ignore gracefully
  }
}

export function awardXp(p: UserProgress, amount: number): UserProgress {
  const today = todayKey();
  let streak = p.streak;
  let xpToday = p.xpToday;
  if (p.lastStudyDate !== today) {
    xpToday = 0;
    if (p.lastStudyDate === yesterdayKey()) {
      streak = streak + 1;
    } else {
      streak = 1;
    }
  } else if (streak === 0) {
    streak = 1;
  }
  xpToday += amount;
  return {
    ...p,
    xp: p.xp + amount,
    xpToday,
    lastStudyDate: today,
    streak,
    longestStreak: Math.max(p.longestStreak, streak),
  };
}

export function loseHeart(p: UserProgress): UserProgress {
  if (p.hearts <= 0) return p;
  const next = p.hearts - 1;
  return {
    ...p,
    hearts: next,
    lastHeartLostAt: p.hearts === p.maxHearts ? Date.now() : p.lastHeartLostAt || Date.now(),
  };
}

export function restoreOneHeart(p: UserProgress): UserProgress {
  if (p.hearts >= p.maxHearts) return p;
  const next = p.hearts + 1;
  return {
    ...p,
    hearts: next,
    lastHeartLostAt: next >= p.maxHearts ? 0 : p.lastHeartLostAt,
  };
}

const BOX_INTERVALS_MS = [
  10 * 60 * 1000, // box 0: 10m
  12 * 60 * 60 * 1000, // box 1: 12h
  2 * 24 * 60 * 60 * 1000, // box 2: 2d
  5 * 24 * 60 * 60 * 1000, // box 3: 5d
  14 * 24 * 60 * 60 * 1000, // box 4: 14d
];

export function recordReview(
  p: UserProgress,
  sentenceId: string,
  wasCorrect: boolean,
  now = Date.now()
): UserProgress {
  const prev: ReviewItem = p.reviews[sentenceId] ?? {
    sentenceId,
    box: 0,
    dueAt: now,
    seen: 0,
    correct: 0,
    wrong: 0,
  };
  const nextBox = wasCorrect ? Math.min(4, prev.box + 1) : 0;
  const updated: ReviewItem = {
    ...prev,
    box: nextBox,
    dueAt: now + BOX_INTERVALS_MS[nextBox],
    seen: prev.seen + 1,
    correct: prev.correct + (wasCorrect ? 1 : 0),
    wrong: prev.wrong + (wasCorrect ? 0 : 1),
  };
  const mastered =
    wasCorrect && nextBox >= 2 && !p.masteredSentences.includes(sentenceId)
      ? [...p.masteredSentences, sentenceId]
      : p.masteredSentences;

  return {
    ...p,
    reviews: { ...p.reviews, [sentenceId]: updated },
    masteredSentences: mastered,
    totalAnswered: p.totalAnswered + 1,
    totalCorrect: p.totalCorrect + (wasCorrect ? 1 : 0),
  };
}

export function exportProgressJson(p: UserProgress): string {
  return JSON.stringify({ app: 'DusraZabaan', exportedAt: new Date().toISOString(), progress: p }, null, 2);
}

export function parseImportedProgress(raw: string): UserProgress | null {
  try {
    const obj = JSON.parse(raw) as { app?: string; progress?: Partial<UserProgress> };
    if (!obj || typeof obj !== 'object') return null;
    const data = obj.progress && typeof obj.progress === 'object' ? obj.progress : (obj as Partial<UserProgress>);
    if (!Array.isArray(data.completedLessons) && typeof data.xp !== 'number') return null;
    return { ...createInitialProgress(), ...data };
  } catch {
    return null;
  }
}
