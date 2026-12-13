import React from 'react';
import {ArrowLeft, Bookmark, Trash2} from 'lucide-react';
import {SavedAnalysisEntry} from '../../chess';
import {Button, EmptyState} from '../ui';

export interface AnalysisSavedPanelProps {
  entries: SavedAnalysisEntry[];
  onLoadEntry: (entry: SavedAnalysisEntry) => void;
  onDeleteEntry: (id: string) => void;
  onBack: () => void;
}

function formatSavedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit', year: 'numeric'});
}

export const AnalysisSavedPanel: React.FC<AnalysisSavedPanelProps> = ({
  entries,
  onLoadEntry,
  onDeleteEntry,
  onBack,
}) => {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-4 py-3 border-b border-border-divider flex items-center gap-2.5 shrink-0 bg-sidebar/60">
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад в меню анализа"
          className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer transition-colors focus-ring shrink-0 touch-target"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-text-primary truncate">
            Сохранённые анализы
          </h2>
          <p className="text-[11.5px] text-text-muted truncate">
            Ваши локально сохранённые разборы партий
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {entries.length === 0 ? (
          <div className="h-full flex items-center justify-center py-8">
            <EmptyState
              headingAs="h3"
              icon={<Bookmark className="w-5 h-5 text-accent-text" strokeWidth={1.75} aria-hidden="true" />}
              title="Нет сохранённых анализов"
              description="Сделайте несколько ходов или загрузите PGN, затем нажмите «Сохранить» в панели разбора."
              action={
                <Button variant="secondary" size="sm" onClick={onBack}>
                  Вернуться к инструментам
                </Button>
              }
            />
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-subcard bg-elevated border border-border-subtle p-3 flex items-center justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => onLoadEntry(entry)}
                  className="min-w-0 flex-1 text-left cursor-pointer focus-ring rounded-control"
                >
                  <div className="text-[13.5px] font-semibold text-text-primary hover:text-accent-text transition-colors truncate">
                    {entry.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-text-muted mt-0.5 tabular-nums">
                    <span>{entry.movesCount} полуходов</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.result}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSavedDate(entry.savedAt)}</span>
                  </div>
                  {entry.openingName && (
                    <div className="text-[11.5px] text-text-secondary truncate mt-0.5">
                      {entry.openingName}
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Удалить анализ ${entry.title}`}
                  className="w-8 h-8 rounded-control bg-sidebar hover:bg-danger/15 border border-border-divider hover:border-danger/40 flex items-center justify-center text-text-muted hover:text-[#f08b8b] cursor-pointer transition-colors shrink-0 focus-ring touch-target"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
