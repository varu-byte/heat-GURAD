import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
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
      activeClass: 'bg-[var(--hg-action-bg)]',
    },
    {
      id: 'shade',
      label: lang === 'ta' ? 'நிழல்' : 'Shade',
      count: counts.shade,
      icon: <Umbrella className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-[#15803D]',
    },
    {
      id: 'water',
      label: lang === 'ta' ? 'குடிநீர்' : 'Water',
      count: counts.water,
      icon: <Droplets className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-[#0369A1]',
    },
    {
      id: 'cooling',
      label: lang === 'ta' ? 'குளிர்' : 'Cooling',
      count: counts.cooling,
      icon: <Snowflake className="w-4 h-4" strokeWidth={1.75} />,
      activeClass: 'bg-[#0B3B3C] dark:bg-[#135052]',
    },
  ];

  const closestSpot = !searchQuery.trim() && filteredPoints.length > 0 ? filteredPoints[0] : null;
  const remainingSpots = closestSpot ? filteredPoints.slice(1) : filteredPoints;

  return (
    <div
      className="max-w-5xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8"
      style={{ paddingBottom: 'calc(7.5rem + env(safe-area-inset-bottom))' }}
    >
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--hg-text)] flex items-center gap-2.5">
            <Compass className="w-6 h-6 text-[#D95D39] dark:text-[#F28F5E] shrink-0" strokeWidth={1.85} aria-hidden="true" />
            <span>{t.nearbyTitle}</span>
          </h2>
          <p className="text-sm text-[var(--hg-text-muted)] mt-1">
            {userCoords
              ? lang === 'ta'
                ? 'உங்கள் இருப்பிடத்திலிருந்து தொலைவு வாரியாக வரிசைப்படுத்தப்பட்டது'
                : 'Sorted by distance from your location'
              : lang === 'ta'
                ? `${currentZone?.name_ta || ''} இலிருந்து தொலைவு வாரியாக வரிசைப்படுத்தப்பட்டது`
                : `Sorted by distance from ${currentZone?.name || 'Chennai'}`}
          </p>
        </div>
      </div>

      {/* Single Clear Focal Point: Closest Spot to You */}
      {closestSpot && (() => {
        const token = RELIEF_TOKENS[closestSpot.type];
        const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${closestSpot.lat},${closestSpot.lng}`;
        return (
          <section
            aria-label={lang === 'ta' ? 'மிக அருகிலுள்ள நிவாரண இடம்' : 'Closest relief spot'}
            className="rounded-[14px] p-5 sm:p-6 bg-[#0B3B3C] text-white shadow-sm border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
          >
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#F7A57B]">
                <span className="uppercase tracking-wider">
                  {lang === 'ta' ? 'மிக அருகிலுள்ள இடம்' : 'Closest to you'}
                </span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span className="text-teal-100">{lang === 'ta' ? token.labelTa : token.labelEn}</span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span className="tabular-nums text-white font-extrabold">
                  {closestSpot.distance_km} km {t.distanceAway}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                {lang === 'ta' ? closestSpot.name_ta : closestSpot.name}
              </h3>
              <p className="text-sm text-teal-100/85 leading-relaxed">
                {lang === 'ta' ? closestSpot.address_ta : closestSpot.address}
              </p>
            </div>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t.directions} to ${closestSpot.name}`}
              className="w-full sm:w-auto min-h-[52px] px-5 rounded-[10px] bg-[#D95D39] hover:bg-[#B84726] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition active:scale-[0.99] shadow-xs"
            >
              <Navigation className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>{t.directions}</span>
            </a>
          </section>
        );
      })()}

      {/* Search & Gliding Filter Chips */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--hg-text-muted)] pointer-events-none"
            strokeWidth={1.75}
            aria-hidden="true"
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
            className="w-full min-h-[48px] pl-11 pr-4 rounded-[12px] bg-[var(--hg-surface)] border border-[var(--hg-border)] text-base text-[var(--hg-text)] placeholder:text-[var(--hg-text-muted)]"
          />
        </div>

        <div
          role="group"
          aria-label={lang === 'ta' ? 'வகை வடிகட்டி' : 'Filter by category'}
          className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none"
        >
          {filterChips.map((chip) => {
            const active = filterType === chip.id;
            const activeTextClass =
              chip.id === 'all' ? 'text-[var(--hg-action-text)]' : 'text-white';
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterType(chip.id)}
                aria-pressed={active}
                className={`relative min-h-[46px] px-4 rounded-[10px] text-sm font-bold border inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
                  active
                    ? `${activeTextClass} border-transparent`
                    : 'bg-[var(--hg-surface)] border-[var(--hg-border)] text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)] hover:text-[var(--hg-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hg-nearby-filter-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-[9px] ${chip.activeClass} shadow-xs`}
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  {chip.icon}
                  <span>{chip.label}</span>
                  <span className="text-xs opacity-80 tabular-nums">({chip.count})</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Relief Cards Grid */}
      {filteredPoints.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="h-14 w-14 rounded-[12px] bg-[var(--hg-surface-muted)] text-[var(--hg-text-muted)] flex items-center justify-center mx-auto">
            <MapPin className="w-7 h-7" strokeWidth={1.75} aria-hidden="true" />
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
            className="min-h-[48px] px-5 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold cursor-pointer transition"
          >
            {lang === 'ta' ? 'வடிகட்டியை மீட்டமை' : 'Show all relief points'}
          </button>
        </Card>
      ) : (
        <div key={filterType} className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {remainingSpots.map((point, idx) => {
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
              <motion.div
                key={point.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(idx * 0.025, 0.16),
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <Card
                  as="article"
                  className="h-full flex flex-col justify-between gap-4 hover:border-[var(--hg-border-strong)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`h-10 w-10 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5 ${token.iconBgClass}`}
                          aria-hidden="true"
                        >
                          {typeIcon}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--hg-text-muted)]">
                            <span>{lang === 'ta' ? token.labelTa : token.labelEn}</span>
                            {point.verified && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                                  {t.verifiedGCC}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="text-base font-extrabold text-[var(--hg-text)] leading-snug mt-0.5">
                            {lang === 'ta' ? point.name_ta : point.name}
                          </h3>
                        </div>
                      </div>

                      <span className="text-base sm:text-lg font-extrabold text-[var(--hg-text)] tabular-nums shrink-0">
                        {point.distance_km} km
                      </span>
                    </div>

                    <p className="text-sm text-[var(--hg-text-secondary)] leading-relaxed">
                      {lang === 'ta' ? point.address_ta : point.address}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--hg-border)]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hg-text-muted)]">
                      <Users className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {t.capacity}: {point.capacity} {t.people}
                      </span>
                    </span>

                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${t.directions} to ${point.name}`}
                      className="min-h-[46px] px-4 rounded-[10px] bg-[var(--hg-action-bg)] hover:bg-[var(--hg-action-hover)] text-[var(--hg-action-text)] text-sm font-extrabold inline-flex items-center gap-2 transition active:scale-[0.98]"
                    >
                      <Navigation className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>{t.directions}</span>
                    </a>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
