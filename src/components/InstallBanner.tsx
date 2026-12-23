import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallBannerProps {
  dismissed: boolean;
  onDismiss: () => void;
}

export function InstallBanner({ dismissed, onDismiss }: InstallBannerProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua);
    const webkit = /WebKit/.test(ua);
    const notOther = !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
    if (ios && webkit && notOther) setIsIosSafari(true);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (dismissed || (!deferredPrompt && !isIosSafari)) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setDeferredPrompt(null);
      onDismiss();
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 pt-3">
      <div className="rounded-lg border border-[var(--dz-border)] bg-[var(--dz-surface)] px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="text-xs text-[var(--dz-muted)] leading-snug">
          {isIosSafari ? (
            <>Add to Home Screen in Safari: tap <span className="font-semibold text-[var(--dz-text)]">Share</span>, then <span className="font-semibold text-[var(--dz-text)]">Add to Home Screen</span>.</>
          ) : (
            <button type="button" onClick={handleInstall} className="font-semibold text-[var(--dz-primary)] underline underline-offset-2">
              Install DusraZabaan to your home screen
            </button>
          )}
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-[var(--dz-muted)] p-1 shrink-0">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
