import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  WifiOff,
  CheckCircle2,
  Moon,
  Sun,
  Volume2,
  RotateCcw,
  Smartphone,
  Flame,
  Zap,
  Award,
  BookOpen,
} from 'lucide-react';
import type { AudioManifest, CurriculumData, ScriptMode, UserProgress } from '../types';
import { cacheAudioIds, countCachedAudio, loadAudioManifest } from '../lib/audio';
import { exportProgressJson, parseImportedProgress } from '../lib/storage';

interface ProfileViewProps {
  curriculum: CurriculumData;
  progress: UserProgress;
  onUpdate: (patch: Partial<UserProgress>) => void;
  onImport: (p: UserProgress) => void;
  onReset: () => void;
}

export function ProfileView({ curriculum, progress, onUpdate, onImport, onReset }: ProfileViewProps) {
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [downloading, setDownloading] = useState(false);
  const [dlDone, setDlDone] = useState(0);
  const [dlTotal, setDlTotal] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allAudioIds = manifest
    ? [...Object.values(manifest.units).flat(), ...manifest.wordClips]
    : [];

  useEffect(() => {
    (async () => {
      const m = await loadAudioManifest();
      setManifest(m);
      if (m) {
        const ids = [...Object.values(m.units).flat(), ...m.wordClips];
        const count = await countCachedAudio(ids);
        setCachedCount(count);
      }
    })();
  }, []);

  const handleDownloadAll = async () => {
    if (!manifest || downloading) return;
    setDownloading(true);
    setStatusMsg('');
    const ids = [...Object.values(manifest.units).flat(), ...manifest.wordClips];
    setDlDone(0);
    setDlTotal(ids.length);
    const res = await cacheAudioIds(ids, (done, total) => {
      setDlDone(done);
      setDlTotal(total);
    });
    setCachedCount(res.ok);
    setDownloading(false);
    setStatusMsg(
      res.failed === 0
        ? `All ${res.ok} male Urdu clips saved offline!`
        : `Saved ${res.ok} clips (${res.failed} could not be fetched).`
    );
  };

  const handleExport = () => {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dusrazabaan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Backup JSON downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedProgress(text);
      if (!parsed) {
        setStatusMsg('Invalid backup file.');
      } else {
        onImport(parsed);
        setStatusMsg('Progress restored successfully!');
      }
    } catch {
      setStatusMsg('Could not read file.');
    }
    e.target.value = '';
  };

  const accuracy =
    progress.totalAnswered > 0 ? Math.round((progress.totalCorrect / progress.totalAnswered) * 100) : 100;

  return (
    <div className="max-w-xl mx-auto px-3.5 pb-28 pt-4 space-y-4">
      <div className="flex items-center gap-3">
        <img
          src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
          alt="DusraZabaan"
          className="w-12 h-12 rounded-2xl shadow-sm"
        />
        <div>
          <h1 className="text-2xl font-extrabold leading-tight">DusraZabaan</h1>
          <p className="text-xs text-[var(--dz-muted)]">
            {curriculum.stats.units} units · {curriculum.stats.sentences} sentences · {curriculum.stats.uniqueWords} words
          </p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <StatBox icon={<Flame className="w-5 h-5 text-orange-500" />} label="Streak" value={`${progress.streak} days`} sub={`Best: ${progress.longestStreak}`} />
        <StatBox icon={<Zap className="w-5 h-5 text-amber-500" />} label="Total XP" value={`${progress.xp}`} sub={`Today: ${progress.xpToday}/${progress.dailyGoalXp}`} />
        <StatBox icon={<Award className="w-5 h-5 text-teal-600 dark:text-teal-400" />} label="Lessons Done" value={`${progress.completedLessons.length}/${curriculum.stats.lessons}`} sub={`Accuracy: ${accuracy}%`} />
        <StatBox icon={<BookOpen className="w-5 h-5 text-indigo-500" />} label="Mastered" value={`${progress.masteredSentences.length}`} sub={`of ${curriculum.stats.sentences} sentences`} />
      </div>

      {/* Display & Audio Settings */}
      <div className="dz-card p-4 space-y-4">
        <h2 className="font-extrabold text-sm">Roman Urdu & Audio</h2>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--dz-muted)]">Romanisation Display</p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'both', label: 'Both' },
              { id: 'marked', label: 'Vowel marks' },
              { id: 'plain', label: 'Plain' },
            ] as Array<{ id: ScriptMode; label: string }>).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdate({ scriptMode: m.id })}
                className={`py-2 rounded-xl border-2 text-xs font-extrabold ${
                  progress.scriptMode === m.id
                    ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] text-[var(--dz-muted)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--dz-muted)]">Theme</p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'system', label: 'System', Icon: Smartphone },
              { id: 'light', label: 'Light', Icon: Sun },
              { id: 'dark', label: 'Dark', Icon: Moon },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdate({ darkMode: id })}
                className={`py-2 rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                  progress.darkMode === id
                    ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] text-[var(--dz-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 pt-1 border-t border-[var(--dz-border)]">
          <ToggleRow
            label="Auto-play Urdu audio"
            value={progress.autoPlayAudio}
            onChange={(v) => onUpdate({ autoPlayAudio: v })}
          />
          <ToggleRow
            label="Slow playback by default (0.72×)"
            value={progress.slowByDefault}
            onChange={(v) => onUpdate({ slowByDefault: v })}
          />
          <ToggleRow
            label="UI sound effects"
            value={progress.soundEffects}
            onChange={(v) => onUpdate({ soundEffects: v })}
          />
        </div>
        <p className="text-[11px] text-[var(--dz-muted)] flex items-center gap-1.5 pt-1">
          <Volume2 className="w-3.5 h-3.5" />
          Voice: Male Pakistani Urdu (<code className="font-mono">ur-PK-AsadNeural</code>)
        </p>
      </div>

      {/* Offline Audio Manager */}
      <div className="dz-card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-5 h-5 text-[var(--dz-primary)] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-extrabold text-sm">Offline Audio Pack</h2>
              <p className="text-xs text-[var(--dz-muted)] mt-0.5">
                {manifest
                  ? `${cachedCount} / ${allAudioIds.length} clips saved (${(manifest.totalBytes / (1024 * 1024)).toFixed(1)} MB full pack)`
                  : 'Loading audio pack info…'}
              </p>
            </div>
          </div>
          {manifest && cachedCount >= allAudioIds.length && allAudioIds.length > 0 && (
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          )}
        </div>

        {downloading && (
          <div className="space-y-1">
            <div className="h-2.5 rounded-full bg-[var(--dz-border)] overflow-hidden">
              <div
                className="h-full bg-[var(--dz-primary)] transition-all"
                style={{ width: `${dlTotal > 0 ? (dlDone / dlTotal) * 100 : 0}%` }}
              />
            </div>
            <p className="text-[11px] font-bold text-[var(--dz-muted)]">
              Caching {dlDone} / {dlTotal} clips…
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={handleDownloadAll}
          disabled={!manifest || downloading}
          className="dz-btn dz-btn-primary w-full py-3 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          <span>
            {downloading
              ? 'Downloading for offline use…'
              : manifest && cachedCount >= allAudioIds.length && allAudioIds.length > 0
              ? 'Verify / Refresh Offline Pack'
              : 'Download All Urdu Audio for Offline'}
          </span>
        </button>
      </div>

      {/* Backup & Restore */}
      <div className="dz-card p-4 space-y-3">
        <h2 className="font-extrabold text-sm">Progress Backup (Recommended for iOS)</h2>
        <p className="text-xs text-[var(--dz-muted)] leading-relaxed">
          Progress lives privately on this device. Export a tiny backup anytime — especially handy on iPhone Safari, which can occasionally clear unused web app data.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={handleExport} className="dz-btn dz-btn-surface py-2.5 text-xs flex items-center justify-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="dz-btn dz-btn-surface py-2.5 text-xs flex items-center justify-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
        </div>
        {statusMsg && <p className="text-xs font-bold text-[var(--dz-primary)]">{statusMsg}</p>}
      </div>

      {/* Phone Installation Tips */}
      <div className="dz-card p-4 space-y-2 text-xs text-[var(--dz-muted)] leading-relaxed">
        <h2 className="font-extrabold text-sm text-[var(--dz-text)]">Installing on Your Phone</h2>
        <p><span className="font-bold text-[var(--dz-text)]">Samsung S24 Ultra (Chrome / Samsung Internet):</span> Open the site → tap menu (⋮) → <span className="font-bold">Install app</span> / <span className="font-bold">Add page to Home screen</span>.</p>
        <p><span className="font-bold text-[var(--dz-text)]">iPhone (Safari):</span> Open the site in Safari → tap <span className="font-bold">Share</span> → <span className="font-bold">Add to Home Screen</span> → tap <span className="font-bold">Add</span>.</p>
      </div>

      {/* Reset */}
      <div className="pt-1">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset progress & reopen welcome screen</span>
          </button>
        ) : (
          <div className="dz-card p-4 border-rose-300 dark:border-rose-800 space-y-2.5 text-center">
            <p className="text-xs font-bold">Reset all XP, streak, and completed lessons?</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmReset(false)} className="dz-btn dz-btn-surface flex-1 py-2 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onReset();
                }}
                className="dz-btn dz-btn-danger flex-1 py-2 text-xs"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatBox({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="dz-card p-3.5 space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dz-muted)]">{label}</span>
        {icon}
      </div>
      <p className="text-xl font-extrabold leading-tight">{value}</p>
      <p className="text-[11px] font-semibold text-[var(--dz-muted)]">{sub}</p>
    </div>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className="w-full flex items-center justify-between py-1 text-left"
    >
      <span className="text-xs font-bold">{label}</span>
      <span
        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
          value ? 'bg-[var(--dz-primary)] justify-end' : 'bg-[var(--dz-border)] justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  );
}
