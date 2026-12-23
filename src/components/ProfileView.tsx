import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Moon, Sun, Smartphone, RotateCcw } from 'lucide-react';
import type { AudioManifest, CurriculumData, ScriptMode, UserProgress } from '../types';
import { cacheAudioIds, countCachedAudio } from '../lib/audio';
import { exportProgressJson, parseImportedProgress } from '../lib/storage';

interface ProfileViewProps {
  curriculum: CurriculumData;
  progress: UserProgress;
  audioManifest: AudioManifest | null;
  onUpdate: (patch: Partial<UserProgress>) => void;
  onImport: (p: UserProgress) => void;
  onReset: () => void;
}

export function ProfileView({ curriculum, progress, audioManifest, onUpdate, onImport, onReset }: ProfileViewProps) {
  const [cachedCount, setCachedCount] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [dlDone, setDlDone] = useState(0);
  const [dlTotal, setDlTotal] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allAudioIds = audioManifest?.wordClips ?? [];

  useEffect(() => {
    if (!allAudioIds.length) return;
    countCachedAudio(allAudioIds).then(setCachedCount);
  }, [allAudioIds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDownloadAll = async () => {
    if (!audioManifest || downloading) return;
    setDownloading(true);
    setStatusMsg('');
    setDlDone(0);
    setDlTotal(allAudioIds.length);
    const res = await cacheAudioIds(allAudioIds, (done, total) => {
      setDlDone(done);
      setDlTotal(total);
    });
    setCachedCount(res.ok);
    setDownloading(false);
    setStatusMsg(res.failed === 0 ? `Saved ${res.ok} clips offline.` : `Saved ${res.ok} clips (${res.failed} unavailable).`);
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
    setStatusMsg('Backup saved.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseImportedProgress(await file.text());
      if (!parsed) setStatusMsg('Invalid backup file.');
      else {
        onImport(parsed);
        setStatusMsg('Progress restored.');
      }
    } catch {
      setStatusMsg('Could not read file.');
    }
    e.target.value = '';
  };

  const accuracy =
    progress.totalAnswered > 0 ? Math.round((progress.totalCorrect / progress.totalAnswered) * 100) : 100;

  return (
    <div className="max-w-xl mx-auto px-4 pb-28 pt-5 space-y-5">
      <div className="border-b border-[var(--dz-border)] pb-3">
        <h1 className="font-serif-urdu text-2xl font-bold">Settings</h1>
        <p className="text-xs text-[var(--dz-muted)] mt-0.5">
          {progress.completedLessons.length} of {curriculum.stats.lessons} lessons complete · {progress.xp} XP · {accuracy}% accuracy
        </p>
      </div>

      {/* Display */}
      <div className="dz-card p-4 space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--dz-muted)]">Roman Urdu spelling</p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'both', label: 'Both' },
              { id: 'marked', label: 'Marked' },
              { id: 'plain', label: 'Plain' },
            ] as Array<{ id: ScriptMode; label: string }>).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onUpdate({ scriptMode: m.id })}
                className={`py-2 rounded-lg border text-xs font-semibold ${
                  progress.scriptMode === m.id
                    ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] text-[var(--dz-muted)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--dz-muted)]">Appearance</p>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'system', label: 'System', Icon: Smartphone },
              { id: 'light', label: 'Paper', Icon: Sun },
              { id: 'dark', label: 'Dark', Icon: Moon },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdate({ darkMode: id })}
                className={`py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  progress.darkMode === id
                    ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] text-[var(--dz-primary)]'
                    : 'border-[var(--dz-border)] text-[var(--dz-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[var(--dz-border)]">
          <ToggleRow label="Play recorded audio automatically" value={progress.autoPlayAudio} onChange={(v) => onUpdate({ autoPlayAudio: v })} />
          <ToggleRow label="Slow playback by default (0.78×)" value={progress.slowByDefault} onChange={(v) => onUpdate({ slowByDefault: v })} />
          <ToggleRow label="Quiet UI sounds" value={progress.soundEffects} onChange={(v) => onUpdate({ soundEffects: v })} />
        </div>
      </div>

      {/* Human Audio Offline Pack */}
      <div className="dz-card p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Audio recordings (offline pack)</h2>
          <p className="text-xs text-[var(--dz-muted)] mt-1 leading-relaxed">
            {audioManifest
              ? `${cachedCount} of ${allAudioIds.length} human recordings cached (${(audioManifest.totalBytes / (1024 * 1024)).toFixed(1)} MB total).`
              : 'Loading recording list...'}
          </p>
          <p className="text-[11px] text-[var(--dz-muted)] mt-1.5 leading-relaxed">
            All clips are real human speakers from Wikimedia Commons and Lingua Libre (CC0 and CC BY-SA). No synthetic speech is used.
          </p>
        </div>

        {downloading && (
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[var(--dz-surface-alt)] overflow-hidden">
              <div
                className="h-full bg-[var(--dz-primary)] transition-all"
                style={{ width: `${dlTotal > 0 ? (dlDone / dlTotal) * 100 : 0}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--dz-muted)]">Saving {dlDone} of {dlTotal}...</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleDownloadAll}
          disabled={!audioManifest || downloading || allAudioIds.length === 0}
          className="dz-btn dz-btn-primary w-full py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          <span>{downloading ? 'Saving...' : 'Save all recordings for offline use'}</span>
        </button>
      </div>

      {/* Backup */}
      <div className="dz-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Progress backup</h2>
        <p className="text-xs text-[var(--dz-muted)] leading-relaxed">
          Progress stays on this device. Export a JSON copy occasionally if using Safari on iPhone.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={handleExport} className="dz-btn dz-btn-surface py-2 text-xs flex items-center justify-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="dz-btn dz-btn-surface py-2 text-xs flex items-center justify-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
        </div>
        {statusMsg && <p className="text-xs font-medium text-[var(--dz-primary)]">{statusMsg}</p>}
      </div>

      {/* Install instructions */}
      <div className="dz-card p-4 space-y-1.5 text-xs text-[var(--dz-muted)] leading-relaxed">
        <h2 className="text-sm font-semibold text-[var(--dz-text)]">Phone installation</h2>
        <p><span className="font-semibold text-[var(--dz-text)]">Android (Chrome):</span> Menu, then Install app.</p>
        <p><span className="font-semibold text-[var(--dz-text)]">iPhone (Safari):</span> Share, then Add to Home Screen.</p>
      </div>

      {/* Reset */}
      {!confirmReset ? (
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="w-full py-2 text-xs font-medium text-[var(--dz-danger)] inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset local progress</span>
        </button>
      ) : (
        <div className="dz-card p-4 border-[var(--dz-danger)]/50 space-y-2.5 text-center">
          <p className="text-xs font-medium">Clear all progress and return to the welcome screen?</p>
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
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="w-full flex items-center justify-between py-1 text-left">
      <span className="text-xs font-medium">{label}</span>
      <span
        className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
          value ? 'bg-[var(--dz-primary)] justify-end' : 'bg-[var(--dz-border)] justify-start'
        }`}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  );
}
