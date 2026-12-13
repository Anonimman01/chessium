import React from 'react';
import {Activity, Flame, Trophy} from 'lucide-react';
import {Card} from '../ui';

export interface RatingStatsCardProps {
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  winRate: number;
  currentWinStreak: number;
  bestWinStreak: number;
}

export const RatingStatsCard: React.FC<RatingStatsCardProps> = ({
  wins,
  losses,
  draws,
  gamesPlayed,
  winRate,
  currentWinStreak,
  bestWinStreak,
}) => {
  const hasGames = gamesPlayed > 0;
  const winPct = hasGames ? (wins / gamesPlayed) * 100 : 0;
  const drawPct = hasGames ? (draws / gamesPlayed) * 100 : 0;
  const lossPct = hasGames ? (losses / gamesPlayed) * 100 : 0;

  return (
    <Card
      as="section"
      aria-label="Статистика рейтинговых партий"
      padding="md"
      className="flex flex-col justify-between gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary">
            Статистика партий
          </h2>
        </div>
        <span className="text-[12px] text-text-muted tabular-nums">
          Всего: <span className="text-text-secondary font-medium">{gamesPlayed}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted">Победы</p>
          <p
            data-testid="stats-wins"
            className={`mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight ${
              wins > 0 ? 'text-success-text' : 'text-text-primary'
            }`}
          >
            {wins}
          </p>
        </div>

        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted">Поражения</p>
          <p
            data-testid="stats-losses"
            className={`mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight ${
              losses > 0 ? 'text-[#f08b8b]' : 'text-text-primary'
            }`}
          >
            {losses}
          </p>
        </div>

        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted">Ничьи</p>
          <p
            data-testid="stats-draws"
            className="mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight text-text-primary"
          >
            {draws}
          </p>
        </div>

        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted">% побед</p>
          <p
            data-testid="stats-winrate"
            className="mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight text-text-primary"
          >
            {hasGames ? `${winRate}%` : '—'}
          </p>
        </div>

        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
            <span>Серия побед</span>
          </p>
          <p className="mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight text-text-primary">
            {currentWinStreak}
          </p>
        </div>

        <div className="rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5">
          <p className="text-[11.5px] text-text-muted flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} aria-hidden="true" />
            <span>Лучшая серия</span>
          </p>
          <p className="mt-1 text-[20px] font-semibold font-mono tabular-nums leading-tight text-text-primary">
            {bestWinStreak}
          </p>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div
          className="h-2 w-full rounded-full bg-elevated overflow-hidden flex"
          aria-label={
            hasGames
              ? `Распределение результатов: побед ${Math.round(winPct)}%, ничьих ${Math.round(drawPct)}%, поражений ${Math.round(lossPct)}%`
              : 'Нет сыгранных рейтинговых партий'
          }
        >
          {hasGames && (
            <>
              {winPct > 0 && (
                <div
                  style={{width: `${winPct}%`}}
                  className="bg-success h-full transition-all duration-300"
                />
              )}
              {drawPct > 0 && (
                <div
                  style={{width: `${drawPct}%`}}
                  className="bg-text-muted/60 h-full transition-all duration-300"
                />
              )}
              {lossPct > 0 && (
                <div
                  style={{width: `${lossPct}%`}}
                  className="bg-danger h-full transition-all duration-300"
                />
              )}
            </>
          )}
        </div>

        {hasGames ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-text-muted tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
              Победы {Math.round(winPct)}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-text-muted/60" aria-hidden="true" />
              Ничьи {Math.round(drawPct)}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-danger" aria-hidden="true" />
              Поражения {Math.round(lossPct)}%
            </span>
          </div>
        ) : (
          <p className="text-[12px] text-text-muted">
            Статистика появится после первой рейтинговой партии в выбранной категории.
          </p>
        )}
      </div>
    </Card>
  );
};
