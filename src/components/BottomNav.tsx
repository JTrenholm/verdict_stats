import React from 'react';
import {
  Activity,
  FolderArchive,
  Grid2x2,
  Scale,
  SlidersVertical,
} from 'lucide-react';
import type { NavTab } from '../types';

interface BottomNavProps {
  activeTab: NavTab;
  casesCount: number;
  onSelectTab: (tab: NavTab) => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'bayes', label: 'BAYES', Icon: Scale },
  { id: 'weights', label: 'WEIGHTS', Icon: SlidersVertical },
  { id: 'sim', label: 'SIM', Icon: Activity },
  { id: 'doe', label: 'DOE', Icon: Grid2x2 },
  { id: 'cases', label: 'CASES', Icon: FolderArchive },
];

export default function BottomNav({
  activeTab,
  casesCount,
  onSelectTab,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Primary module navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-sm border-t border-[#262626] pb-safe"
    >
      <div role="tablist" className="max-w-md mx-auto grid grid-cols-5 h-16">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={
                id === 'cases' && casesCount > 0
                  ? `${label} (${casesCount} saved)`
                  : label
              }
              onClick={() => onSelectTab(id)}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white ${
                isActive ? 'text-white' : 'text-[#666666] hover:text-[#A3A3A3]'
              }`}
            >
              {/* Crisp top active hairline indicator */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-3 right-3 h-[2px] bg-white"
                />
              )}

              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className="w-[18px] h-[18px]"
                  strokeWidth={isActive ? 2 : 1.35}
                />
                {id === 'cases' && casesCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute -top-1.5 -right-3 text-[9px] font-mono font-bold tabular-nums px-1 leading-tight ${
                      isActive
                        ? 'bg-white text-black'
                        : 'bg-[#262626] text-[#A3A3A3]'
                    }`}
                  >
                    {casesCount > 99 ? '99+' : casesCount}
                  </span>
                )}
              </span>

              <span
                className={`text-[10px] font-mono uppercase tracking-[0.08em] leading-none whitespace-nowrap ${
                  isActive ? 'font-bold text-white' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
