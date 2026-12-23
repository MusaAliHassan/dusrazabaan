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
      <div className="max-w-md mx-auto min-h-full px-6 py-10 flex flex-col justify-between gap-8">
        <div className="space-y-6 animate-dz-pop">
          <div className="border-b border-[var(--dz-border)] pb-6 space-y-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
              alt="DusraZabaan"
              className="w-12 h-12 rounded-xl"
            />
            <div>
              <h1 className="font-serif-urdu text-3xl font-bold tracking-tight text-[var(--dz-text)]">
                DusraZabaan
              </h1>
              <p className="text-sm text-[var(--dz-muted)] mt-1">
                A spoken Urdu workbook in Roman script.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm leading-relaxed text-[var(--dz-muted)]">
            <p>
              Built around full sentences from home life, raising kids in Urdu, majālis, maṣā'ib, and poetry. Grammar is explained inside each sentence rather than as separate rules.
            </p>
            <p>
              No reading script required. Real human word recordings are sourced from Wikimedia Commons and Lingua Libre where available, with zero synthetic speech.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--dz-muted)]">
              Roman Urdu spelling
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'both', title: 'Both', sub: 'āp / aap' },
                { id: 'marked', title: 'Marked', sub: 'tashrīf' },
                { id: 'plain', title: 'Plain', sub: 'tashreef' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeScriptMode(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition ${
                    scriptMode === opt.id
                      ? 'border-[var(--dz-primary)] bg-[var(--dz-primary-soft)] text-[var(--dz-primary)]'
                      : 'border-[var(--dz-border)] bg-[var(--dz-surface)] text-[var(--dz-muted)]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[var(--dz-text)]">{opt.title}</p>
                  <p className="text-[11px] opacity-80 mt-0.5 truncate">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-[var(--dz-border)]">
          <button
            type="button"
            onClick={onStartBeginner}
            className="dz-btn dz-btn-primary w-full py-3.5 text-sm"
          >
            Start from Unit 1
          </button>

          <button
            type="button"
            onClick={onSkipUnit1}
            className="dz-btn dz-btn-surface w-full py-3 text-sm text-[var(--dz-text)]"
          >
            I know basic ahvāl pursī (skip to Unit 2)
          </button>

          <button
            type="button"
            onClick={onTestOutUnit1}
            className="w-full py-2 text-xs font-medium text-[var(--dz-muted)] hover:text-[var(--dz-text)]"
          >
            Take a 6 question check for Unit 1
          </button>
        </div>
      </div>
    </div>
  );
}
