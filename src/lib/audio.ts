import type { AudioManifest, BreakdownToken } from '../types';

const BASE = import.meta.env.BASE_URL || './';
const AUDIO_CACHE = 'dusrazabaan-audio-v2';

let activeAudio: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let cachedManifest: AudioManifest | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playSfx(kind: 'correct' | 'wrong' | 'tap' | 'complete' | 'heart', enabled = true): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.05) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gain, now + start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (kind === 'tap') {
    tone(420, 0, 0.035, 'sine', 0.022);
  } else if (kind === 'correct') {
    tone(440, 0, 0.11, 'sine', 0.045);
    tone(554.37, 0.07, 0.16, 'sine', 0.045);
  } else if (kind === 'wrong') {
    tone(220, 0, 0.14, 'triangle', 0.035);
  } else if (kind === 'heart') {
    tone(392, 0, 0.1, 'sine', 0.04);
    tone(523.25, 0.08, 0.16, 'sine', 0.04);
  } else if (kind === 'complete') {
    tone(440, 0, 0.12, 'sine', 0.045);
    tone(554.37, 0.08, 0.12, 'sine', 0.045);
    tone(659.25, 0.16, 0.24, 'sine', 0.05);
  }
}

export function normWordKey(plain: string): string {
  return plain
    .toLowerCase()
    .replace(/['’‘ʻʼ`.,?!;:"""()\-\u2013\u2014_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function audioUrl(audioId: string): string {
  return `${BASE}audio/${audioId}.mp3`;
}

export function stopClip(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

export async function playClip(
  audioId: string,
  opts: { slow?: boolean; onStart?: () => void; onEnd?: () => void; onError?: (offline: boolean) => void } = {}
): Promise<boolean> {
  stopClip();
  const url = audioUrl(audioId);
  try {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playbackRate = opts.slow ? 0.78 : 1.0;
    if ('preservesPitch' in audio) {
      audio.preservesPitch = true;
    }
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      opts.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      opts.onError?.(!navigator.onLine);
      opts.onEnd?.();
    };
    opts.onStart?.();
    await audio.play();
    return true;
  } catch {
    activeAudio = null;
    opts.onError?.(!navigator.onLine);
    opts.onEnd?.();
    return false;
  }
}

export async function loadAudioManifest(): Promise<AudioManifest | null> {
  if (cachedManifest) return cachedManifest;
  try {
    const res = await fetch(`${BASE}audio-manifest.json`);
    if (!res.ok) return null;
    cachedManifest = (await res.json()) as AudioManifest;
    return cachedManifest;
  } catch {
    return null;
  }
}

export function resolveSentenceAudio(manifest: AudioManifest | null, sentenceId: string): string | null {
  if (!manifest?.sentenceMap) return null;
  return manifest.sentenceMap[sentenceId] ?? null;
}

export function resolveWordAudio(manifest: AudioManifest | null, plain: string): string | null {
  if (!manifest?.wordMap) return null;
  const k = normWordKey(plain);
  return manifest.wordMap[k] ?? null;
}

/** Find all unique human-recorded words inside a sentence's breakdown (including sub-words inside multi-word chunks). */
export function getRecordedWordsForSentence(
  manifest: AudioManifest | null,
  breakdown: BreakdownToken[]
): Array<{ label: string; audioId: string }> {
  if (!manifest?.wordMap) return [];
  const seen = new Set<string>();
  const out: Array<{ label: string; audioId: string }> = [];
  for (const tok of breakdown) {
    const full = normWordKey(tok.plain);
    if (full && manifest.wordMap[full] && !seen.has(manifest.wordMap[full])) {
      seen.add(manifest.wordMap[full]);
      out.push({ label: tok.plain.replace(/[.,?!]+$/, ''), audioId: manifest.wordMap[full] });
      continue;
    }
    for (const part of full.split(' ')) {
      if (part && manifest.wordMap[part] && !seen.has(manifest.wordMap[part])) {
        seen.add(manifest.wordMap[part]);
        out.push({ label: part, audioId: manifest.wordMap[part] });
      }
    }
  }
  return out;
}

export async function countCachedAudio(audioIds: string[]): Promise<number> {
  if (!('caches' in window)) return 0;
  try {
    const cache = await caches.open(AUDIO_CACHE);
    let count = 0;
    for (const id of audioIds) {
      const hit = await cache.match(audioUrl(id));
      if (hit) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

export async function cacheAudioIds(
  audioIds: string[],
  onProgress?: (done: number, total: number) => void
): Promise<{ ok: number; failed: number }> {
  if (!('caches' in window)) return { ok: 0, failed: audioIds.length };
  const cache = await caches.open(AUDIO_CACHE);
  let done = 0;
  let ok = 0;
  let failed = 0;
  const total = audioIds.length;
  const batchSize = 8;

  for (let i = 0; i < total; i += batchSize) {
    const slice = audioIds.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (id) => {
        const url = audioUrl(id);
        try {
          const existing = await cache.match(url);
          if (existing) {
            ok++;
          } else {
            const res = await fetch(url);
            if (res.ok) {
              await cache.put(url, res);
              ok++;
            } else {
              failed++;
            }
          }
        } catch {
          failed++;
        } finally {
          done++;
          onProgress?.(done, total);
        }
      })
    );
  }
  return { ok, failed };
}
