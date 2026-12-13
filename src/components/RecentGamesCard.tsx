import React, {useEffect, useMemo, useState} from 'react';
import {Bookmark, CheckCircle2, ChevronRight, Clock} from 'lucide-react';
import {
  ANALYSIS_SAVED_LIST_KEY,
  LOCAL_GAME_STORAGE_KEY,
  SavedAnalysisEntry,
  formatGameResultText,
  listSavedAnalyses,
  loadSavedLocalGame,
} from '../chess';
import {RECENT_GAMES, RecentGame} from '../utils/dashboardLogic';
import {Avatar, Badge, Card} from './ui';

export type RecentGameNavigationTarget =
  | {kind: 'local_game'}
  | {kind: 'saved'; savedId: string}
  | {kind: 'demo'; game: RecentGame};

type RowStatusKind = 'current_local' | 'finished_local' | 'saved' | 'demo';

interface DisplayGameRow {
  key: string;
  whiteName: string;
  whiteAvatarUrl: string;
  blackName: string;
  blackAvatarUrl: string;
  score: string;
  outcome: 'win' | 'loss' | 'draw' | 'neutral';
  statusKind: RowStatusKind;
  metaLabel: string;
  isDemo: boolean;
  target: RecentGameNavigationTarget;
}

interface RecentGamesCardProps {
  onSelectTarget: (target: RecentGameNavigationTarget) => void;
}

function getLocalGameScore(
  winner: 'w' | 'b' | 'draw' | null | undefined,
  movesCount: number
): {score: string; outcome: DisplayGameRow['outcome']} {
  if (winner === 'w') return {score: '1 - 0', outcome: 'win'};
  if (winner === 'b') return {score: '0 - 1', outcome: 'loss'};
  if (winner === 'draw') return {score: '½ - ½', outcome: 'draw'};
  return {
    score: movesCount > 0 ? `${Math.ceil(movesCount / 2)} х.` : '*',
    outcome: 'neutral',
  };
}

function formatShortAnalysisDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Разбор';
  return new Date(ts).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
  });
}

export const RecentGamesCard: React.FC<RecentGamesCardProps> = ({
  onSelectTarget,
}) => {
  const [localGame, setLocalGame] = useState(() => {
    const saved = loadSavedLocalGame();
    return saved.ok && saved.data.game.moves.length > 0 ? saved.data.game : null;
  });
  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysisEntry[]>(() =>
    listSavedAnalyses()
  );

  useEffect(() => {
    const sync = () => {
      const saved = loadSavedLocalGame();
      setLocalGame(
        saved.ok && saved.data.game.moves.length > 0 ? saved.data.game : null
      );
      setSavedAnalyses(listSavedAnalyses());
    };
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === LOCAL_GAME_STORAGE_KEY ||
        event.key === ANALYSIS_SAVED_LIST_KEY
      ) {
        sync();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const {rows, showingDemoFallback} = useMemo(() => {
    const realRows: DisplayGameRow[] = [];

    if (localGame) {
      const {score, outcome} = getLocalGameScore(
        localGame.winner,
        localGame.moves.length
      );
      realRows.push({
        key: `local-${localGame.id}`,
        whiteName: localGame.white.username,
        whiteAvatarUrl: localGame.white.avatarUrl || 'knight-emblem',
        blackName: localGame.black.username,
        blackAvatarUrl: localGame.black.avatarUrl || 'knight-emblem',
        score,
        outcome,
        statusKind: localGame.winner ? 'finished_local' : 'current_local',
        metaLabel: localGame.winner
          ? `Завершена · ${formatGameResultText(localGame)}`
          : `Текущая · ${localGame.timeControl.displayTime}`,
        isDemo: false,
        target: {kind: 'local_game'},
      });
    }

    for (const entry of savedAnalyses) {
      if (realRows.length >= 3) break;
      const meta = entry.session.metadata;
      const result = meta.result;
      const outcome: DisplayGameRow['outcome'] =
        result === '1-0'
          ? 'win'
          : result === '0-1'
            ? 'loss'
            : result === '1/2-1/2' || result === '½ - ½'
              ? 'draw'
              : 'neutral';
      realRows.push({
        key: `saved-${entry.id}`,
        whiteName: meta.white !== 'Не указан' ? meta.white : 'Белые',
        whiteAvatarUrl: 'knight-emblem',
        blackName: meta.black !== 'Не указан' ? meta.black : 'Чёрные',
        blackAvatarUrl: 'knight-emblem',
        score:
          result === '1-0'
            ? '1 - 0'
            : result === '0-1'
              ? '0 - 1'
              : result === '1/2-1/2'
                ? '½ - ½'
                : `${entry.session.moves.length} х.`,
        outcome,
        statusKind: 'saved',
        metaLabel: `Разбор · ${formatShortAnalysisDate(entry.savedAt)}`,
        isDemo: false,
        target: {kind: 'saved', savedId: entry.id},
      });
    }

    if (realRows.length > 0) {
      return {rows: realRows, showingDemoFallback: false};
    }

    const demoRows: DisplayGameRow[] = RECENT_GAMES.map((game) => ({
      key: `demo-${game.id}`,
      whiteName: game.whiteName,
      whiteAvatarUrl: game.whiteAvatarUrl,
      blackName: game.blackName,
      blackAvatarUrl: game.blackAvatarUrl,
      score: game.score,
      outcome: game.outcome,
      statusKind: 'demo',
      metaLabel: game.timeAgo,
      isDemo: true,
      target: {kind: 'demo', game},
    }));

    return {rows: demoRows, showingDemoFallback: true};
  }, [localGame, savedAnalyses]);

  return (
    <Card
      as="section"
      padding="md"
      aria-label="Последние партии"
      className="flex flex-col justify-between h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold text-text-primary tracking-[-0.01em] truncate">
            Последние партии
          </h2>
        </div>
        {showingDemoFallback && (
          <Badge variant="default" size="sm">
            Демо
          </Badge>
        )}
      </div>

      {/* Games List */}
      <div className="divide-y divide-border-divider">
        {rows.map((row) => {
          const scoreColor =
            row.outcome === 'win'
              ? 'text-success-text'
              : row.outcome === 'loss'
                ? 'text-[#f08b8b]'
                : 'text-text-secondary';

          const renderStatusContent = () => {
            if (row.statusKind === 'current_local') {
              return (
                <span className="inline-flex items-center gap-1.5 text-accent-text font-medium truncate">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                  />
                  <span className="truncate">{row.metaLabel}</span>
                </span>
              );
            }
            if (row.statusKind === 'saved') {
              return (
                <span className="inline-flex items-center gap-1 text-text-muted truncate">
                  <Bookmark className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{row.metaLabel}</span>
                </span>
              );
            }
            if (row.statusKind === 'finished_local') {
              return (
                <span className="inline-flex items-center gap-1 text-text-muted truncate">
                  <CheckCircle2
                    className="w-3 h-3 text-success-text shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{row.metaLabel}</span>
                </span>
              );
            }
            return <span className="text-text-muted truncate">{row.metaLabel}</span>;
          };

          return (
            <button
              key={row.key}
              type="button"
              onClick={() => onSelectTarget(row.target)}
              className="w-full py-2.5 text-left hover:bg-elevated rounded-control px-1.5 -mx-1.5 transition-colors cursor-pointer focus-ring"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2.5">
                {/* Left Player */}
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar src={row.whiteAvatarUrl} name={row.whiteName} size="sm" decorative />
                  <span className="text-[13px] font-medium text-text-primary truncate">
                    {row.whiteName}
                  </span>
                </div>

                {/* Score */}
                <div className={`text-[13px] font-semibold tabular-nums px-1.5 ${scoreColor}`}>
                  {row.score}
                </div>

                {/* Right Player */}
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar src={row.blackAvatarUrl} name={row.blackName} size="sm" decorative />
                  <span className="text-[13px] font-medium text-text-primary truncate">
                    {row.blackName}
                  </span>
                </div>

                {/* Desktop Status & Chevron */}
                <div className="flex items-center gap-1.5 text-[11.5px] whitespace-nowrap justify-end pl-1">
                  <span className="hidden sm:inline-flex max-w-[132px]">
                    {renderStatusContent()}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </div>
              </div>

              {/* Mobile Status Line (<640px) */}
              <div className="sm:hidden mt-1 pl-9 pr-5 flex items-center text-[11px] leading-tight">
                {renderStatusContent()}
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
};
