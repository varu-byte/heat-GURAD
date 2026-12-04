import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface Props {
  lang: 'en' | 'ta';
}

export const PWAInstallButton: React.FC<Props> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-[#1B2340] shadow-xs hover:bg-amber-300 transition cursor-pointer"
        title="Install Chennai Heat Guard App"
      >
        <Download className="w-4 h-4 shrink-0" strokeWidth={2} />
        <span>{lang === 'ta' ? 'செயலி நிறுவு' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/15 px-4 py-2 text-sm font-bold text-amber-200 hover:bg-amber-400/25 transition cursor-pointer"
        >
          <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{lang === 'ta' ? 'iOS நிறுவல்' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10162B]/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-[20px] bg-[var(--hg-surface)] p-6 shadow-2xl border border-[var(--hg-border-strong)] text-[var(--hg-text)]">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--hg-surface-muted)] text-[#1B2340] dark:text-amber-300">
                  <Smartphone className="h-6 w-6" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[var(--hg-text)]">
                    {lang === 'ta' ? 'ஐபோனில் நிறுவ' : 'Install on iPhone / iPad'}
                  </h3>
                  <p className="text-xs text-[var(--hg-text-muted)]">Chennai Heat Guard PWA</p>
                </div>
              </div>
              <div className="mt-4 space-y-2.5 text-sm text-[var(--hg-text-secondary)] leading-relaxed bg-[var(--hg-surface-muted)] p-4 rounded-2xl border border-[var(--hg-border)]">
                <p>
                  1. Tap the <strong>Share</strong> button in Safari.
                </p>
                <p>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </p>
                <p>3. Tap <strong>Add</strong> for instant offline access.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[48px] rounded-xl bg-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold hover:opacity-95 transition cursor-pointer"
              >
                {lang === 'ta' ? 'சரி, புரிந்தது' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
