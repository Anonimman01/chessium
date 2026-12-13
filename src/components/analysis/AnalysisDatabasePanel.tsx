import React, {useMemo, useState} from 'react';
import {ArrowLeft, BookOpen, Search, Trophy} from 'lucide-react';
import {ANALYSIS_DATABASE_ENTRIES, DatabaseGameEntry} from '../../chess';
import {Input} from '../ui';

export interface AnalysisDatabasePanelProps {
  onSelectEntry: (entry: DatabaseGameEntry) => void;
  onBack: () => void;
}

type DbFilter = 'all' | 'opening' | 'master';

export const AnalysisDatabasePanel: React.FC<AnalysisDatabasePanelProps> = ({
  onSelectEntry,
  onBack,
}) => {
  const [filter, setFilter] = useState<DbFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANALYSIS_DATABASE_ENTRIES.filter((entry) => {
      if (filter !== 'all' && entry.category !== filter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        (entry.eco && entry.eco.toLowerCase().includes(q))
      );
    });
  }, [filter, query]);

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
            База партий и дебютов
          </h2>
          <p className="text-[11.5px] text-text-muted truncate">
            Выберите дебют или партию мастера для разбора
          </p>
        </div>
      </div>

      <div className="p-3.5 border-b border-border-divider space-y-2.5 shrink-0">
        <Input
          label="Поиск по дебютам и партиям"
          hideLabel
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск по названию или ECO (напр. C84)..."
          leftIcon={<Search className="w-4 h-4" strokeWidth={1.75} />}
        />

        <div className="grid grid-cols-3 gap-1 p-1 rounded-control bg-sidebar border border-border-divider">
          {(
            [
              {id: 'all', label: 'Все'},
              {id: 'opening', label: 'Дебюты'},
              {id: 'master', label: 'Мастера'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`py-1.5 rounded-[6px] text-[12px] font-semibold cursor-pointer transition-colors whitespace-nowrap focus-ring ${
                filter === item.id
                  ? 'bg-elevated text-text-primary'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
        {filtered.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelectEntry(entry)}
            className="w-full text-left rounded-subcard bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong px-3.5 py-2.5 flex items-start gap-3 transition-colors cursor-pointer focus-ring"
          >
            <div
              aria-hidden="true"
              className="w-8 h-8 rounded-control bg-sidebar border border-border-divider flex items-center justify-center text-accent-text shrink-0 mt-0.5"
            >
              {entry.category === 'opening' ? (
                <BookOpen className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Trophy className="w-4 h-4 text-gold" strokeWidth={1.75} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold text-text-primary leading-snug">
                {entry.title}
              </div>
              <div className="text-[12px] text-text-muted leading-snug mt-0.5">
                {entry.subtitle}
              </div>
              <div className="flex items-center gap-2 text-[11.5px] text-text-secondary mt-1.5 font-mono tabular-nums">
                <span>{entry.category === 'opening' ? 'Дебют' : 'Партия мастера'}</span>
                {entry.eco && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>ECO {entry.eco}</span>
                  </>
                )}
                {entry.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{entry.year}</span>
                  </>
                )}
              </div>
            </div>
          </button>
        ))}

        {filtered.length === 0 && (
          <div className="py-10 text-center text-[13px] text-text-muted">
            Ничего не найдено по запросу «{query}».
          </div>
        )}
      </div>
    </div>
  );
};
