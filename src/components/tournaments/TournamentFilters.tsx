import React from 'react';
import {
  TOURNAMENT_FORMAT_META,
  TournamentFilterFormat,
  TournamentFilterStatus,
} from '../../chess';
import {Select, TabItem, Tabs} from '../ui';

export interface TournamentFiltersProps {
  statusFilter: TournamentFilterStatus;
  onStatusFilterChange: (value: TournamentFilterStatus) => void;
  formatFilter: TournamentFilterFormat;
  onFormatFilterChange: (value: TournamentFilterFormat) => void;
  counts: Record<TournamentFilterStatus, number>;
}

export const TournamentFilters: React.FC<TournamentFiltersProps> = ({
  statusFilter,
  onStatusFilterChange,
  formatFilter,
  onFormatFilterChange,
  counts,
}) => {
  const tabItems: Array<TabItem<TournamentFilterStatus>> = [
    {id: 'all', label: 'Все', count: counts.all},
    {id: 'registration', label: 'Регистрация', count: counts.registration},
    {id: 'upcoming', label: 'Предстоящие', count: counts.upcoming},
    {id: 'in_progress', label: 'В процессе', count: counts.in_progress},
    {id: 'completed', label: 'Завершённые', count: counts.completed},
    {id: 'mine', label: 'Мои турниры', count: counts.mine},
  ];

  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
      <div className="min-w-0">
        <Tabs
          items={tabItems}
          value={statusFilter}
          onChange={onStatusFilterChange}
          ariaLabel="Фильтр турниров по статусу"
          variant="surface"
          scrollableOnMobile
        />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label
          htmlFor="tournament-format-filter"
          className="text-[12px] font-medium text-text-muted whitespace-nowrap"
        >
          Формат
        </label>
        <Select
          id="tournament-format-filter"
          size="sm"
          containerClassName="flex-1 sm:flex-none sm:w-auto sm:min-w-[168px]"
          value={formatFilter}
          onChange={(e) => onFormatFilterChange(e.target.value as TournamentFilterFormat)}
        >
          <option value="all">Все форматы</option>
          {TOURNAMENT_FORMAT_META.map((meta) => (
            <option key={meta.id} value={meta.id}>
              {meta.supportedLocally ? meta.label : `${meta.label} (скоро)`}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
};
