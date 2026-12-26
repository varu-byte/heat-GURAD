import React from 'react';
import { motion } from 'motion/react';
import { Bell, Compass, Home, Map, Route } from 'lucide-react';
import { Language } from '../../types';
import { TRANSLATIONS } from '../../utils/translations';

export type WorkerTab = 'home' | 'map' | 'coolroute' | 'nearby' | 'alerts';

interface Props {
  activeTab: WorkerTab;
  setActiveTab: (tab: WorkerTab) => void;
  lang: Language;
  alertsCount?: number;
}

export const BottomNav: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  lang,
  alertsCount = 0,
}) => {
  const t = TRANSLATIONS[lang];

  const tabs: Array<{
    id: WorkerTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'home',
      label: t.tabHome,
      shortLabel: lang === 'ta' ? 'முகப்பு' : 'Home',
      icon: <Home className="w-5 h-5" strokeWidth={1.85} />,
    },
    {
      id: 'map',
      label: t.tabMap,
      shortLabel: lang === 'ta' ? 'வரைபடம்' : 'Map',
      icon: <Map className="w-5 h-5" strokeWidth={1.85} />,
    },
    {
      id: 'coolroute',
      label: t.tabCoolRoute,
      shortLabel: lang === 'ta' ? 'வழி' : 'Route',
      icon: <Route className="w-5 h-5" strokeWidth={1.85} />,
    },
    {
      id: 'nearby',
      label: t.tabNearby,
      shortLabel: lang === 'ta' ? 'நிழல்' : 'Nearby',
      icon: <Compass className="w-5 h-5" strokeWidth={1.85} />,
    },
    {
      id: 'alerts',
      label: t.tabAlerts,
      shortLabel: lang === 'ta' ? 'எச்சரிக்கை' : 'Alerts',
      icon: <Bell className="w-5 h-5" strokeWidth={1.85} />,
      badge: alertsCount,
    },
  ];

  return (
    <nav
      aria-label={lang === 'ta' ? 'முதன்மை வழிசெலுத்தல்' : 'Primary navigation'}
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 hg-glass border-t border-[var(--hg-border-strong)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-5 gap-1 px-1.5 py-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-w-0 min-h-[52px] px-1 py-1.5 rounded-[10px] transition-colors duration-150 cursor-pointer active:scale-[0.97] ${
                isActive
                  ? 'text-[var(--hg-action-text)] font-extrabold'
                  : 'text-[var(--hg-text-secondary)] hover:bg-[var(--hg-surface-muted)] hover:text-[var(--hg-text)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="hg-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-[10px] bg-[var(--hg-action-bg)] shadow-xs"
                  aria-hidden="true"
                />
              )}
              <div className="relative z-10 shrink-0">
                {tab.icon}
                {tab.badge && tab.badge > 0 ? (
                  <span
                    aria-label={`${tab.badge} extreme alerts`}
                    className="absolute -top-1.5 -right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[11px] font-extrabold text-white ring-2 ring-[var(--hg-surface)]"
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={`relative z-10 text-[10px] sm:text-[11px] mt-1 leading-tight text-center w-full truncate ${
                  isActive ? 'text-[var(--hg-action-text)]' : ''
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
