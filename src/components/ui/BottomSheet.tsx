import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerBadge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerBadge,
  children,
  className = '',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={title || 'Location details'}
      className={`hg-glass hg-sheet-enter rounded-t-[20px] sm:rounded-[20px] p-5 max-h-[72vh] overflow-y-auto scrollbar-thin transition-[background-color,border-color,box-shadow] duration-200 ${className}`.trim()}
    >
      {/* Mobile drag handle indicator */}
      <div className="w-10 h-1.5 rounded-full bg-[var(--hg-border-strong)] mx-auto mb-3 sm:hidden" aria-hidden="true" />

      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0 space-y-1">
          {subtitle && (
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--hg-text-muted)]">
              {subtitle}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {title && (
              <h2 className="text-lg font-extrabold text-[var(--hg-text)] leading-snug">
                {title}
              </h2>
            )}
            {headerBadge}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="min-h-[48px] min-w-[48px] -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)] transition cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" strokeWidth={1.75} />
        </button>
      </div>

      {children}
    </div>
  );
};
