import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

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
    if (ios && webkit && notOther) {
      setIsIosSafari(true);
    }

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
    <div className="mx-3.5 mt-3 rounded-2xl border-2 border-teal-200 dark:border-teal-800 bg-teal-50/90 dark:bg-teal-950/50 p-3 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-[var(--dz-primary)] text-white flex items-center justify-center shrink-0">
        {isIosSafari ? <Share className="w-4 h-4" /> : <Download className="w-4 h-4" />}
      </div>
      <div className="flex-1 text-xs leading-relaxed">
        <p className="font-extrabold text-[var(--dz-text)]">Install DusraZabaan as an app</p>
        {isIosSafari ? (
          <p className="text-[var(--dz-muted)] mt-0.5">
            In Safari, tap <span className="font-bold">Share</span> → <span className="font-bold">Add to Home Screen</span> for full-screen offline use.
          </p>
        ) : (
          <div className="flex items-center gap-2 mt-1.5">
            <button
              type="button"
              onClick={handleInstall}
              className="px-3 py-1 rounded-lg bg-[var(--dz-primary)] text-white font-extrabold text-[11px]"
            >
              Install Now
            </button>
            <span className="text-[11px] text-[var(--dz-muted)]">Works offline on your phone</span>
          </div>
        )}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-[var(--dz-muted)] p-1">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
