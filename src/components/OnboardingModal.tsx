import { Sparkles, Volume2, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { ScriptMode } from '../types';

interface OnboardingModalProps {
  scriptMode: ScriptMode;
  onChangeScriptMode: (mode: ScriptMode) => void;
  onStartBeginner: () => void;
  onSkipUnit1: () => void;
  onTestOutUnit1: () => void;
}

export function OnboardingModal({
  scriptMode,
  onChangeScriptMode,
  onStartBeginner,
  onSkipUnit1,
  onTestOutUnit1,
}: OnboardingModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-[var(--dz-bg)] overflow-y-auto pt-safe pb-safe">
      <div className="max-w-md mx-auto min-h-full px-5 py-8 flex flex-col justify-between gap-6">
        <div className="space-y-5 animate-dz-pop">
          {/* Emblem */}
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
              alt="DusraZabaan"
              className="w-16 h-16 rounded-2xl shadow-lg"
            />
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">DusraZabaan</h1>
              <p className="text-sm font-semibold text-[var(--dz-primary)]">Spoken Urdu, sentence by sentence</p>
            </div>
          </div>

          <p className="text-base leading-relaxed text-[var(--dz-muted)]">
            Built for hearing and speaking <span className="font-bold text-[var(--dz-text)]">real Urdu</span> — at home with kids, in <span className="font-bold text-[var(--dz-text)]">majālis</span>, <span className="font-bold text-[var(--dz-text)]">maṣā'ib</span>, and classical <span className="font-bold text-[var(--dz-text)]">poetry</span>. No script reading required.
          </p>

          <div className="grid grid-cols-1 gap-2.5">
            <div className="dz-card p-3.5 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-extrabold">Grammar seen in real sentences</p>
                <p className="text-xs text-[var(--dz-muted)] mt-0.5">Tap any word inside a sentence to see its role, gender, and meaning — no dry theory walls.</p>
              </div>
            </div>
            <div className="dz-card p-3.5 flex items-start gap-3">
              <Volume2 className="w-5 h-5 text-[var(--dz-primary)] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-extrabold">Male Pakistani Urdu audio (offline-ready)</p>
                <p className="text-xs text-[var(--dz-muted)] mt-0.5">Every sentence and key word is voiced cleanly with normal and slow replay.</p>
              </div>
            </div>
          </div>

          {/* Script display choice */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--dz-muted)]">
              Roman Urdu Display (change anytime)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'both', title: 'Both', sub: 'tashrīf / tashreef' },
                { id: 'marked', title: 'Vowel marks', sub: 'tashrīf' },
                { id: 'plain', title: 'Plain', sub: 'tashreef' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeScriptMode(opt.id)}
                  className={`p-2.5 rounded-xl border-2 text-center transition ${
                    scriptMode === opt.id
                      ? 'border-[var(--dz-primary)] bg-teal-50 dark:bg-teal-950/60 text-[var(--dz-primary)]'
                      : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
                  }`}
                >
                  <p className="text-xs font-extrabold">{opt.title}</p>
                  <p className="text-[10px] opacity-80 mt-0.5 truncate">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* CTAs including "I know basic ahval pursi" */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={onStartBeginner}
            className="dz-btn dz-btn-primary w-full py-4 text-base flex items-center justify-center gap-2"
          >
            <span>Start from the beginning</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onSkipUnit1}
            className="dz-btn dz-btn-surface w-full py-3.5 text-sm flex items-center justify-center gap-2 text-[var(--dz-primary)]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>I know basic ahvāl pursī — jump to Unit 2</span>
          </button>

          <button
            type="button"
            onClick={onTestOutUnit1}
            className="w-full py-2 text-xs font-bold text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            Or take a quick 6-question check to skip Unit 1
          </button>
        </div>
      </div>
    </div>
  );
}
