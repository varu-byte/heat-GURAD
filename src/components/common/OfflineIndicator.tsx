import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

interface Props {
  lang: 'en' | 'ta';
}

export const OfflineIndicator: React.FC<Props> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 flex items-center gap-3 rounded-2xl bg-[#1B2340] text-white px-4 py-3 text-sm font-semibold shadow-2xl border border-amber-400/50"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
        <WifiOff className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="font-bold text-amber-200 text-xs uppercase tracking-wider">
          {lang === 'ta' ? 'ஆஃப்லைன் நிலை' : 'Offline Mode'}
        </p>
        <p className="text-sm leading-snug text-slate-100">
          {lang === 'ta'
            ? 'கடைசியாக சேமிக்கப்பட்ட வெப்பத் தகவல்கள் காட்டப்படுகின்றன.'
            : 'Showing last cached heat readings and relief spots.'}
        </p>
      </div>
    </div>
  );
};
