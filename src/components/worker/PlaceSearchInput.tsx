import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GeocodePlaceResult, searchChennaiPlaces } from '../../services/intelligenceApi';
import { Loader2, MapPin, Search, X } from 'lucide-react';

export interface PlaceOption {
  id: string;
  label: string;
  group: string;
  lat: number;
  lng: number;
}

interface Props {
  id: string;
  label: string;
  placeholder: string;
  value: { id: string; lat: number; lng: number; label: string };
  localOptions: PlaceOption[];
  onSelect: (choice: { id: string; lat: number; lng: number; label: string }) => void;
  isPickingOnMap: boolean;
  onTogglePickOnMap: () => void;
}

export const PlaceSearchInput: React.FC<Props> = ({
  id,
  label,
  placeholder,
  value,
  localOptions,
  onSelect,
  isPickingOnMap,
  onTogglePickOnMap,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(value.label);
  const [isOpen, setIsOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [remoteResults, setRemoteResults] = useState<GeocodePlaceResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setQuery(value.label);
    setIsDirty(false);
  }, [value.id, value.label, value.lat, value.lng]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery(value.label);
        setIsDirty(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [value.label]);

  const filteredLocal = useMemo(() => {
    const q = isDirty ? query.trim().toLowerCase() : '';
    if (!q) return localOptions.slice(0, 10);
    return localOptions
      .filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) || opt.group.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [localOptions, query, isDirty]);

  useEffect(() => {
    if (!isOpen || !isDirty) {
      setRemoteResults([]);
      setSearching(false);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      searchChennaiPlaces(trimmed, controller.signal)
        .then((res) => setRemoteResults(res))
        .catch(() => setRemoteResults([]))
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, isDirty]);

  const handleChoose = (choice: { id: string; lat: number; lng: number; label: string }) => {
    onSelect(choice);
    setQuery(choice.label);
    setIsDirty(false);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-extrabold uppercase tracking-wider text-[var(--hg-text-muted)]"
        >
          {label}
        </label>
        <button
          type="button"
          onClick={onTogglePickOnMap}
          className={`text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
            isPickingOnMap
              ? 'text-red-600 dark:text-red-400 underline'
              : 'text-[#1B2340] dark:text-amber-300 hover:underline'
          }`}
        >
          {isPickingOnMap ? 'Tap map to set...' : 'Pick on map'}
        </button>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-[var(--hg-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsDirty(true);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              setQuery(value.label);
              setIsDirty(false);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (remoteResults[0]) {
                handleChoose({
                  id: remoteResults[0].id,
                  lat: remoteResults[0].lat,
                  lng: remoteResults[0].lng,
                  label: remoteResults[0].label,
                });
              } else if (filteredLocal[0]) {
                handleChoose(filteredLocal[0]);
              }
            }
          }}
          className="w-full min-h-[48px] rounded-xl border border-[var(--hg-border)] bg-[var(--hg-surface-muted)] pl-10 pr-10 py-2 text-sm font-semibold text-[var(--hg-text)] placeholder:font-normal placeholder:text-[var(--hg-text-muted)]"
        />

        {searching ? (
          <Loader2 className="w-4 h-4 text-amber-500 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        ) : (
          query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setIsDirty(true);
                setIsOpen(true);
              }}
              aria-label={`Clear ${label}`}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--hg-text-muted)] hover:text-[var(--hg-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-64 overflow-y-auto rounded-2xl bg-[var(--hg-surface)] border border-[var(--hg-border-strong)] shadow-2xl divide-y divide-[var(--hg-border)]">
          {remoteResults.length > 0 && (
            <div>
              <div className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--hg-text-muted)] bg-[var(--hg-surface-muted)]">
                Streets &amp; Landmarks (Chennai)
              </div>
              {remoteResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    handleChoose({
                      id: item.id,
                      lat: item.lat,
                      lng: item.lng,
                      label: item.label,
                    })
                  }
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-left hover:bg-[var(--hg-surface-muted)] transition flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[var(--hg-text)] truncate">
                      {item.label}
                    </span>
                    <span className="block text-xs text-[var(--hg-text-muted)] truncate">
                      {item.sublabel}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {filteredLocal.length > 0 && (
            <div>
              <div className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--hg-text-muted)] bg-[var(--hg-surface-muted)]">
                {isDirty && query.trim()
                  ? 'Matching Zones & Relief Spots'
                  : 'Quick Picks — Zones & Relief Spots'}
              </div>
              {filteredLocal.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChoose(opt)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 text-left hover:bg-[var(--hg-surface-muted)] transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[var(--hg-text)] truncate">
                    {opt.label}
                  </span>
                  <span className="text-xs text-[var(--hg-text-muted)] whitespace-nowrap shrink-0">
                    {opt.group}
                  </span>
                </button>
              ))}
            </div>
          )}

          {!searching && filteredLocal.length === 0 && remoteResults.length === 0 && (
            <div className="px-4 py-3 text-sm text-[var(--hg-text-muted)]">
              No places found for &ldquo;{query}&rdquo;. Try another Chennai street or tap Pick on map.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
