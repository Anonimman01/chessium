import React from 'react';
import {AnalysisGameMetadata, STANDARD_INITIAL_FEN} from '../../chess';

export interface AnalysisGameInfoTabProps {
  metadata: AnalysisGameMetadata;
  movesCount: number;
  variationsCount?: number;
}

export const AnalysisGameInfoTab: React.FC<AnalysisGameInfoTabProps> = ({
  metadata,
  movesCount,
  variationsCount = 0,
}) => {
  const isStandardStart = metadata.initialFen === STANDARD_INITIAL_FEN;

  const rows: Array<{label: string; value: string; mono?: boolean}> = [
    {label: 'Белые', value: metadata.white},
    {label: 'Чёрные', value: metadata.black},
    {label: 'Результат', value: metadata.result},
    {label: 'Дата партии', value: metadata.date},
    {label: 'Контроль времени', value: metadata.timeControl},
    {label: 'Полуходов в основной линии', value: String(movesCount), mono: true},
    ...(variationsCount > 0
      ? [{label: 'Вариантов разбора', value: String(variationsCount), mono: true}]
      : []),
    {
      label: 'Начальная позиция',
      value: isStandardStart ? 'Стандартная' : metadata.initialFen,
      mono: !isStandardStart,
    },
    {label: 'Источник партии', value: metadata.sourceLabel},
  ];

  if (metadata.event) {
    rows.splice(4, 0, {label: 'Событие', value: metadata.event});
  }
  if (metadata.site) {
    rows.splice(metadata.event ? 5 : 4, 0, {label: 'Площадка', value: metadata.site});
  }

  return (
    <div role="region" aria-label="Информация о партии" className="divide-y divide-border-divider">
      {rows.map((row) => (
        <div
          key={row.label}
          className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-4 text-[13px]"
        >
          <span className="text-text-muted shrink-0">{row.label}</span>
          <span
            className={`text-right text-text-primary break-all ${
              row.mono ? 'font-mono text-[12px] tabular-nums' : 'font-medium'
            }`}
          >
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
};
