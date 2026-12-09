import { FlaskConical } from 'lucide-react';
import type { AppSection } from '../types/bihotz';
import type { Translations } from '../i18n/translations';

interface TopBarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  isDemoMode: boolean;
  onToggleDemoMode: () => void;
  hasActiveDossier: boolean;
  t: Translations;
}

export function TopBar({
  activeSection,
  onSelectSection,
  isDemoMode,
  onToggleDemoMode,
  hasActiveDossier,
  t,
}: TopBarProps) {
  const navItems: Array<{ id: AppSection; label: string }> = [
    { id: 'workflow', label: t.nav.newProcedure },
    { id: 'history', label: t.nav.history },
    { id: 'settings', label: t.nav.settings },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#DCE4E7]">
      <div className="max-w-[1480px] mx-auto px-4 sm:px-8 min-h-16 flex flex-wrap items-center justify-between gap-3">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('workflow')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2"
          aria-label="BIHOTZ"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="24" height="24" rx="6" fill="#0F5E63" />
            <path
              d="M6.5 14.5H10.2L12.1 10.2L14.8 18.2L16.9 13.1L18.4 14.5H21.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-[20px] font-bold tracking-tight text-[#0F5E63] whitespace-nowrap shrink-0">
            GIKUS
          </span>
        </button>

        {/* Zone 2: Exactly 3 clean single-line text links */}
        <nav className="flex items-center gap-4 sm:gap-8" aria-label="Navegación principal">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative h-16 px-1 text-[15px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#0F5E63]'
                    : 'text-[#4B5E65] hover:text-[#111D21]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[#0F5E63]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single clear primary/mode button */}
        {activeSection === 'settings' && <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleDemoMode}
            disabled={hasActiveDossier}
            title={
              hasActiveDossier
                ? 'Finaliza o descarta la tramitación activa para cambiar de modo'
                : undefined
            }
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
              isDemoMode
                ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B] hover:bg-[#FDE68A]'
                : 'bg-white text-[#0F5E63] border-[#B2D7D8] hover:bg-[#EFF7F7]'
            } disabled:opacity-50`}
          >
            <FlaskConical className="w-4 h-4 shrink-0" />
            <span>{isDemoMode ? t.nav.exitDemoMode : t.nav.demoMode}</span>
          </button>
        </div>}
      </div>
    </header>
  );
}
