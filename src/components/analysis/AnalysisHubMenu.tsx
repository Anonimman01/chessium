import React from 'react';
import {ChevronRight, History, SlidersHorizontal, Upload} from 'lucide-react';

export interface AnalysisHubMenuProps {
  savedCount: number;
  hasLocalGame: boolean;
  hasPreviousSession: boolean;
  hasActiveMoves: boolean;
  onSelectSetup: () => void;
  onSelectNewAnalysis: () => void;
  onOpenImportPgn: () => void;
  onLoadLocalGame: () => void;
  onSelectDatabase: () => void;
  onSelectSavedAnalyses: () => void;
  onSelectPositionTools: () => void;
  onLoadPrevious: () => void;
  onReturnToActiveMoves: () => void;
}

const SetupBoardIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
    <rect x="3" y="4" width="26" height="26" rx="4" fill="#eeeed2" />
    <rect x="3" y="4" width="13" height="13" rx="2" fill="#769656" />
    <rect x="16" y="17" width="13" height="13" rx="2" fill="#769656" />
    <g transform="translate(15, 6) rotate(35 9 9)">
      <rect x="6" y="2" width="6" height="16" rx="1.5" fill="#d8b454" stroke="#1b1e24" strokeWidth="1.2" />
      <polygon points="6,18 12,18 9,23" fill="#f3f4f6" stroke="#1b1e24" strokeWidth="1" />
    </g>
  </svg>
);

const MagnifierBoardIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
    <circle cx="15" cy="15" r="11" fill="#89b4e8" stroke="#e5eef9" strokeWidth="2.5" />
    <rect x="9" y="9" width="6" height="6" fill="#3a6aa8" rx="0.5" />
    <rect x="15" y="15" width="6" height="6" fill="#3a6aa8" rx="0.5" />
    <rect x="15" y="9" width="6" height="6" fill="#dce9f9" rx="0.5" />
    <rect x="9" y="15" width="6" height="6" fill="#dce9f9" rx="0.5" />
    <line x1="23.5" y1="23.5" x2="32" y2="32" stroke="#9aa3b2" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const CollectionsBoardIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
    <rect x="5" y="8" width="20" height="20" rx="3" fill="#5e9c46" />
    <rect x="5" y="8" width="10" height="10" rx="1.5" fill="#eeeed2" />
    <rect x="15" y="18" width="10" height="10" rx="1.5" fill="#eeeed2" />
    <rect x="12" y="4" width="19" height="19" rx="3" fill="#e5e7eb" stroke="#222730" strokeWidth="1.2" />
    <rect x="12" y="4" width="9.5" height="9.5" rx="1.5" fill="#6ab04c" />
    <rect x="21.5" y="13.5" width="9.5" height="9.5" rx="1.5" fill="#6ab04c" />
  </svg>
);

const DatabaseCompassIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
    <circle cx="18" cy="18" r="13" fill="#f1f3f5" stroke="#5b6474" strokeWidth="2" />
    <polygon points="18,8 21.5,18 18,16 14.5,18" fill="#d45757" />
    <polygon points="18,28 21.5,18 18,20 14.5,18" fill="#6c7587" />
    <circle cx="18" cy="18" r="2" fill="#1e222a" />
  </svg>
);

const SavedClipboardIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
    <rect x="6" y="7" width="24" height="24" rx="3.5" fill="#9c7347" stroke="#232730" strokeWidth="1.2" />
    <rect x="12" y="4" width="12" height="5" rx="1.5" fill="#cbd5e1" />
    <rect x="10" y="12" width="8" height="8" fill="#e6cfad" />
    <rect x="18" y="20" width="8" height="8" fill="#e6cfad" />
    <path d="M12 26 L24 14 M24 14 H17 M24 14 V21" stroke="#f5c451" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const AnalysisHubMenu: React.FC<AnalysisHubMenuProps> = ({
  savedCount,
  hasLocalGame,
  hasPreviousSession,
  hasActiveMoves,
  onSelectSetup,
  onSelectNewAnalysis,
  onOpenImportPgn,
  onLoadLocalGame,
  onSelectDatabase,
  onSelectSavedAnalyses,
  onSelectPositionTools,
  onLoadPrevious,
  onReturnToActiveMoves,
}) => {
  const menuItems = [
    {
      id: 'setup',
      title: 'Задать позицию',
      description: 'Начни анализ с любой позиции или FEN',
      icon: <SetupBoardIcon />,
      onClick: onSelectSetup,
    },
    {
      id: 'new',
      title: 'Новый анализ',
      description: 'Начать с новой доски и оценки ходов',
      icon: <MagnifierBoardIcon />,
      onClick: onSelectNewAnalysis,
    },
    {
      id: 'import',
      title: 'Импорт PGN и партии',
      description: hasLocalGame
        ? 'Загрузи PGN или недавнюю партию из раздела «Играть»'
        : 'Загрузи файл PGN или вставь нотацию партии',
      icon: <CollectionsBoardIcon />,
      onClick: onOpenImportPgn,
    },
    {
      id: 'database',
      title: 'База партий и дебютов',
      description: 'Открывай популярные дебюты и партии мастеров',
      icon: <DatabaseCompassIcon />,
      onClick: onSelectDatabase,
    },
    {
      id: 'saved',
      title: 'Сохранённые анализы',
      description:
        savedCount > 0
          ? `Просматривай ранее сохранённые анализы (${savedCount})`
          : 'Просматривай ранее сохранённые анализы',
      icon: <SavedClipboardIcon />,
      onClick: onSelectSavedAnalyses,
    },
  ];

  const canLoadPrevious = hasPreviousSession || hasLocalGame;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header matching Chess.com "Анализ" title bar */}
      <div className="px-4 py-3.5 border-b border-border-divider flex items-center justify-between gap-2 shrink-0 bg-sidebar/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="7" fill="#7aa6dc" stroke="#dce8f8" strokeWidth="1.8" />
            <rect x="7" y="7" width="3.5" height="3.5" fill="#2e5994" />
            <rect x="10.5" y="10.5" width="3.5" height="3.5" fill="#2e5994" />
            <line x1="15.8" y1="15.8" x2="21" y2="21" stroke="#9aa3b2" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <h2 className="text-[15px] font-semibold text-text-primary truncate">Анализ</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasActiveMoves && (
            <button
              type="button"
              onClick={onReturnToActiveMoves}
              className="px-2.5 py-1 rounded-control bg-accent-surface hover:bg-accent-surface-hover border border-border-accent text-[12px] font-semibold text-accent-text cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-ring touch-target"
            >
              К разбору
            </button>
          )}
          <button
            type="button"
            onClick={onSelectPositionTools}
            title="Позиция и FEN"
            aria-label="Позиция и FEN"
            className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring touch-target"
          >
            <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Stack of Chess.com-style Action Cards */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className="w-full text-left rounded-subcard bg-elevated hover:bg-[#222630] active:scale-[0.995] border border-border-subtle hover:border-border-strong px-3.5 py-3 flex items-center gap-3.5 transition-all cursor-pointer group focus-ring"
          >
            <div className="w-10 h-10 rounded-control bg-sidebar/90 border border-border-divider flex items-center justify-center shrink-0">
              {item.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold text-text-primary group-hover:text-white leading-snug">
                {item.title}
              </div>
              <div className="text-[12px] text-text-muted leading-snug mt-0.5 line-clamp-2">
                {item.description}
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-text-muted group-hover:text-text-secondary shrink-0 transition-transform group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        ))}

        {hasLocalGame && (
          <button
            type="button"
            onClick={onLoadLocalGame}
            className="w-full text-left rounded-subcard bg-accent-surface/60 hover:bg-accent-surface border border-border-accent px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer focus-ring"
          >
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-accent-text">
                Последняя партия из «Играть»
              </div>
              <div className="text-[11.5px] text-text-secondary">
                Открыть локальную партию в режиме анализа
              </div>
            </div>
            <Upload className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom Footer matching Chess.com "Загрузить предыдущий" */}
      <div className="px-4 py-2.5 border-t border-border-divider bg-sidebar/70 flex items-center justify-center shrink-0">
        <button
          type="button"
          onClick={onLoadPrevious}
          disabled={!canLoadPrevious}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-control text-[12.5px] font-medium transition-colors whitespace-nowrap focus-ring text-text-secondary hover:text-text-primary hover:bg-elevated cursor-pointer disabled:opacity-45 disabled:pointer-events-none touch-target"
        >
          <History className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Загрузить предыдущий</span>
        </button>
      </div>
    </div>
  );
};
