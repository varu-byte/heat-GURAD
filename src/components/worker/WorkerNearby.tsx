import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Droplets,
  Filter,
  MapPin,
  Navigation,
  Search,
  Snowflake,
  Umbrella,
  Users,
} from 'lucide-react';
import { Language, ReliefPoint, ReliefType, ZoneDetail } from '../../types';
import { TRANSLATIONS } from '../../utils/translations';
import { calculateDistanceKmExact } from '../../services/location';
import { RELIEF_TOKENS } from '../../theme/tokens';
import { Card } from '../ui';

interface Props {
  reliefPoints: ReliefPoint[];
  zones: ZoneDetail[];
  selectedZoneId: string;
  userCoords: { lat: number; lng: number } | null;
  lang: Language;
}

export const WorkerNearby: React.FC<Props> = ({
  reliefPoints,
  zones,
  selectedZoneId,
  userCoords,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [filterType, setFilterType] = useState<'all' | ReliefType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const currentZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const baseLat = userCoords ? userCoords.lat : currentZone?.lat || 13.06;
  const baseLng = userCoords ? userCoords.lng : currentZone?.lng || 80.22;

  const pointsWithDistance = useMemo(() => {
    return reliefPoints.map((rp) => {
      const exactDist = calculateDistanceKmExact(baseLat, baseLng, rp.lat, rp.lng);
      return {
        ...rp,
        exact_distance_km: exactDist,
        distance_km: Math.round(exactDist * 10) / 10,
      };
    });
  }, [reliefPoints, baseLat, baseLng]);

  const filteredPoints = useMemo(() => {
    let list = [...pointsWithDistance];

    if (filterType !== 'all') {
      list = list.filter((p) => p.type === filterType);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.name_ta.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q) ||
          p.zone_id.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => a.exact_distance_km - b.exact_distance_km);
    return list;
  }, [pointsWithDistance, filterType, searchQuery]);

  const counts = useMemo(
    () => ({
      all: reliefPoints.length,
      shade: reliefPoints.filter((p) => p.type === 'shade').length,
      water: reliefPoints.filter((p) => p.type === 'water').length,
      cooling: reliefPoints.filter((p) => p.type === 'cooling').length,
    }),
    [reliefPoints]
  );

  const filterChips: Array<{
    id: 'all' | ReliefType;
    label: string;
    count: number;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      id: 'all',
      label: lang === 'ta' ? 'அனைத்தும்' : 'All',
      count: counts.all,
      icon: <Filter className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-[#1B2340] text-white border-[#1B2340] dark:bg-amber-400 dark:text-[#1B2340] dark:border-amber-400',
    },
    {
      id: 'shade',
      label: lang === 'ta' ? 'நிழல்' : 'Shade',
      count: counts.shade,
      icon: <Umbrella className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      id: 'water',
      label: lang === 'ta' ? 'குடிநீர்' : 'Water',
      count: counts.water,
      icon: <Droplets className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-sky-600 text-white border-sky-600',
    },
    {
      id: 'cooling',
      label: lang === 'ta' ? 'குளிர்' : 'Cooling',
      count: counts.cooling,
      icon: <Snowflake className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-indigo-600 text-white border-indigo-600',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-28 space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2.5">
            <Compass className="w-6 h-6 text-[#1B2340] dark:text-amber-300 shrink-0" strokeWidth={1.75} />
            <span>{t.nearbyTitle}</span>
          </h2>
          <p className="text-sm text-[var(--hg-text-muted)] mt-1">{t.nearbySubtitle}</p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[var(--hg-surface)] border border-[var(--hg-border)] text-[var(--hg-text-secondary)]">
          <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" strokeWidth={2} />
          <span>
            {userCoords
              ? lang === 'ta'
                ? 'உங்கள் இருப்பிடத்திலிருந்து தொலைவு'
                : 'Sorted from your location'
              : lang === 'ta'
                ? `${currentZone?.name_ta || ''} இலிருந்து தொலைவு`
                : `Sorted from ${currentZone?.name || 'Chennai'}`}
          </span>
        </span>
      </div>

      {/* Search & Filter Chips */}
      <Card padding="sm" className="space-y-3">
        <div className="relative">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--hg-text-muted)] pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={lang === 'ta' ? 'இடம் அல்லது முகவரியைத் தேடு' : 'Search nearby relief points'}
            placeholder={
              lang === 'ta'
                ? 'இடம், தெரு அல்லது அடையாளத்தைத் தேடு...'
                : 'Search shelter, water point, street or area...'
            }
            className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] text-base text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)]"
          />
        </div>

        <div
          role="group"
          aria-label={lang === 'ta' ? 'வகை வடிகட்டி' : 'Filter by category'}
          className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none"
        >
          {filterChips.map((chip) => {
            const active = filterType === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterType(chip.id)}
                aria-pressed={active}
                className={`min-h-[48px] px-4 rounded-xl text-sm font-bold border inline-flex items-center gap-2 shrink-0 transition cursor-pointer ${
                  active
                    ? chip.activeClass
                    : 'bg-[var(--hg-surface)] border-[var(--hg-border)] text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)] hover:text-[var(--hg-text)]'
                }`}
              >
                {chip.icon}
                <span>{chip.label}</span>
                <span className="text-xs opacity-80 tabular-nums">({chip.count})</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Relief Cards Grid */}
      {filteredPoints.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] flex items-center justify-center mx-auto">
            <MapPin className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-extrabold text-[var(--hg-text)]">
              {lang === 'ta'
                ? 'பொருந்தும் நிவாரண இடங்கள் இல்லை'
                : 'No relief points match your filter'}
            </h3>
            <p className="text-sm text-[var(--hg-text-muted)]">
              {lang === 'ta'
                ? 'வேறு வடிகட்டியைத் தேர்வு செய்யவும் அல்லது தேடலை நீக்கவும்.'
                : 'Try clearing your search or switching back to all shade, water, and cooling locations.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilterType('all');
              setSearchQuery('');
            }}
            className="min-h-[48px] px-5 rounded-xl bg-[#1B2340] text-white dark:bg-amber-400 dark:text-[#1B2340] text-sm font-extrabold cursor-pointer transition"
          >
            {lang === 'ta' ? 'வடிகட்டியை மீட்டமை' : 'Show all relief points'}
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPoints.map((point) => {
            const token = RELIEF_TOKENS[point.type];
            const typeIcon =
              point.type === 'water' ? (
                <Droplets className="w-5 h-5" strokeWidth={1.75} />
              ) : point.type === 'shade' ? (
                <Umbrella className="w-5 h-5" strokeWidth={1.75} />
              ) : (
                <Snowflake className="w-5 h-5" strokeWidth={1.75} />
              );

            const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;

            return (
              <Card
                key={point.id}
                as="article"
                className="flex flex-col justify-between gap-4 hover:border-[var(--hg-border-strong)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 ${token.iconBgClass}`}
                        aria-hidden="true"
                      >
                        {typeIcon}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${token.badgeClass}`}
                          >
                            {lang === 'ta' ? token.labelTa : token.labelEn}
                          </span>
                          {point.verified && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                              {t.verifiedGCC}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-extrabold text-[var(--hg-text)] leading-snug mt-1">
                          {lang === 'ta' ? point.name_ta : point.name}
                        </h3>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <span className="text-xl font-extrabold text-[var(--hg-text)] block leading-none">
                        {point.distance_km} km
                      </span>
                      <span className="text-xs text-[var(--hg-text-muted)]">{t.distanceAway}</span>
                    </div>
                  </div>

                  <p className="text-sm text-[var(--hg-text-secondary)] leading-relaxed">
                    {lang === 'ta' ? point.address_ta : point.address}
                  </p>

                  {point.facilities && point.facilities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {point.facilities.map((fac, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-[var(--hg-surface-muted)] text-xs font-semibold text-[var(--hg-text-secondary)]"
                        >
                          {fac}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--hg-border)]">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hg-text-muted)]">
                    <Users className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span>
                      {t.capacity}: {point.capacity} {t.people}
                    </span>
                  </span>

                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${t.directions} to ${point.name}`}
                    className="min-h-[48px] px-4 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] dark:hover:bg-amber-300 text-white text-sm font-extrabold inline-flex items-center gap-2 transition"
                  >
                    <Navigation className="w-4 h-4 shrink-0" strokeWidth={2} />
                    <span>{t.directions}</span>
                  </a>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
