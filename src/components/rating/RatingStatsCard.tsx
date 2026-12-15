import React from 'react';
import {
  BarChart3,
  Crown,
  Flame,
  Scale,
  Star,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {Card} from '../ui';

export interface RatingStatsCardProps {
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  winRate: number;
  currentWinStreak: number;
  bestWinStreak: number;
  peakRating: number | null;
}

export const RatingStatsCard: React.FC<RatingStatsCardProps> = ({
  wins,
  losses,
  draws,
  gamesPlayed,
  winRate,
  currentWinStreak,
  bestWinStreak,
  peakRating,
}) => {
  const hasGames = gamesPlayed > 0;
  const winPct = hasGames ? (wins / gamesPlayed) * 100 : 0;
  const drawPct = hasGames ? (draws / gamesPlayed) * 100 : 0;
  const lossPct = hasGames ? (losses / gamesPlayed) * 100 : 0;

  return (
    <Card
      as="section"
      aria-label="Статистика рейтинговых партий"
      padding="lg"
      className="flex flex-col justify-between gap-3.5 sm:gap-4 p-4 sm:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
          <h2 className="text-[15.5px] font-semibold text-text-primary">Статистика</h2>
        </div>
        <span className="text-[12px] text-text-muted tabular-nums">
          Всего: <span className="text-text-secondary font-medium">{gamesPlayed}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span>Победы</span>
          </p>
          <p
            data-testid="stats-wins"
            className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary"
          >
            {wins}
          </p>
        </div>

        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-danger shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span>Поражения</span>
          </p>
          <p
            data-testid="stats-losses"
            className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary"
          >
            {losses}
          </p>
        </div>

        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span>Ничьи</span>
          </p>
          <p
            data-testid="stats-draws"
            className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary"
          >
            {draws}
          </p>
        </div>

        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-accent shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span>% побед</span>
          </p>
          <p
            data-testid="stats-winrate"
            className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary"
          >
            {hasGames ? `${winRate}%` : '—'}
          </p>
        </div>

        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-text-secondary shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span className="truncate">Серия побед</span>
          </p>
          <p
            title={`Текущая серия: ${currentWinStreak}, лучшая: ${bestWinStreak}`}
            className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary"
          >
            {bestWinStreak}
          </p>
        </div>

        <div className="rounded-subcard bg-elevated/60 border border-border-subtle px-2.5 sm:px-3.5 py-2.5 sm:py-3">
          <p className="text-[11.5px] sm:text-[12px] text-text-muted flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span className="truncate">Лучший рейтинг</span>
          </p>
          <p className="mt-1.5 sm:mt-2 text-[19px] sm:text-[22px] font-bold font-mono tabular-nums leading-none text-text-primary">
            {peakRating !== null ? peakRating : '—'}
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
            <span>Победы {Math.round(winPct)}%</span>
            <span>Ничьи {Math.round(drawPct)}%</span>
            <span>Поражения {Math.round(lossPct)}%</span>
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
