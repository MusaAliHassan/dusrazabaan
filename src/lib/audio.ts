import type { AudioManifest } from '../types';

const BASE = import.meta.env.BASE_URL || './';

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

  const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.08) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.0001, now + start);
    g.gain.exponentialRampToValueAtTime(gain, now + start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (kind === 'tap') {
    tone(520, 0, 0.055, 'triangle', 0.04);
  } else if (kind === 'correct') {
    tone(523.25, 0, 0.14, 'triangle', 0.09);
    tone(659.25, 0.08, 0.18, 'triangle', 0.09);
    tone(783.99, 0.15, 0.24, 'sine', 0.07);
  } else if (kind === 'wrong') {
    tone(220, 0, 0.18, 'sawtooth', 0.05);
    tone(175, 0.1, 0.22, 'sawtooth', 0.05);
  } else if (kind === 'heart') {
    tone(440, 0, 0.12, 'sine', 0.08);
    tone(587.33, 0.09, 0.22, 'triangle', 0.09);
  } else if (kind === 'complete') {
    tone(523.25, 0, 0.14, 'triangle', 0.09);
    tone(659.25, 0.09, 0.14, 'triangle', 0.09);
    tone(783.99, 0.18, 0.16, 'triangle', 0.09);
    tone(1046.5, 0.28, 0.36, 'sine', 0.1);
  }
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
    audio.playbackRate = opts.slow ? 0.72 : 1.0;
    // preservePitch avoids chipmunk/deep distortion on iOS & Android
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

export async function countCachedAudio(audioIds: string[]): Promise<number> {
  if (!('caches' in window)) return 0;
  try {
    const cacheNames = await caches.keys();
    const audioCaches = await Promise.all(
      cacheNames.filter((n) => n.startsWith('dusrazabaan-audio')).map((n) => caches.open(n))
    );
    if (audioCaches.length === 0) return 0;
    let count = 0;
    for (const id of audioIds) {
      const target = audioUrl(id);
      for (const c of audioCaches) {
        const hit = await c.match(target);
        if (hit) {
          count++;
          break;
        }
      }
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
  const cache = await caches.open('dusrazabaan-audio-v1');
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
