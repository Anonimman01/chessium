import React from 'react';
import {Eye, GitBranch, ListOrdered, Play, Trophy} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Tournament, TournamentMatch, TournamentMatchResult} from '../../chess';
import {Badge, Button, Card, EmptyState} from '../ui';

export interface TournamentStandingsProps {
  tournament: Tournament;
  currentUserId: string;
  isAdmin?: boolean;
  onPlayMatch?: (matchId: string) => void;
  onWatchMatch?: (matchId: string) => void;
  onRecordMatchResult?: (
    matchId: string,
    result: Exclude<TournamentMatchResult, 'bye'>
  ) => void;
}

function getPlayerName(tournament: Tournament, id: string | null): string {
  if (!id) return 'Ожидается';
  return tournament.participants.find((p) => p.id === id)?.displayName ?? 'Неизвестный игрок';
}

function formatMatchResult(match: TournamentMatch): string {
  if (match.isBye) return 'BYE';
  if (match.result === 'white_win') return '1–0';
  if (match.result === 'black_win') return '0–1';
  if (match.result === 'draw') return '½–½';
  return 'Не сыгран';
}

export const TournamentStandings: React.FC<TournamentStandingsProps> = ({
  tournament,
  currentUserId,
  isAdmin = false,
  onPlayMatch,
  onWatchMatch,
  onRecordMatchResult,
}) => {
  if (tournament.format === 'single_elimination') {
    return (
      <Card as="section" padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch
              className="w-4 h-4 text-text-muted shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="text-[15px] font-semibold text-text-primary">
              Турнирная сетка
            </h2>
          </div>
          {tournament.rounds.length > 0 && (
            <span className="text-[12px] text-text-muted tabular-nums">
              Раундов: {tournament.rounds.length}
            </span>
          )}
        </div>

        {tournament.result?.championName && (
          <div className="flex items-center gap-2.5 rounded-subcard bg-gold/10 border border-gold/30 px-3.5 py-2.5 text-[13px] text-gold">
            <Trophy className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Победитель турнира: <strong>{tournament.result.championName}</strong>
            </span>
          </div>
        )}

        {tournament.rounds.length === 0 ? (
          <EmptyState
            compact
            headingAs="h3"
            icon={<GitBranch className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
            title="Сетка ещё не сформирована"
            description="Пары и BYE-проходы будут рассчитаны автоматически при запуске турнира (нужно минимум 2 реальных участника)."
          />
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="flex items-stretch gap-4 min-w-max">
              {tournament.rounds.map((round) => (
                <div key={round.roundNumber} className="w-[240px] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-[12.5px] font-semibold text-text-secondary">
                      {round.name}
                    </h3>
                    <span className="text-[11px] font-mono text-text-muted tabular-nums">
                      Р{round.roundNumber}
                    </span>
                  </div>

                  <div className="flex flex-col justify-around gap-3 flex-1">
                    {round.matches.map((match) => {
                      const isParticipantInMatch =
                        match.whiteId === currentUserId ||
                        match.blackId === currentUserId;
                      const canPlayMatch =
                        Boolean(onPlayMatch) &&
                        tournament.status === 'in_progress' &&
                        !match.isBye &&
                        Boolean(match.whiteId && match.blackId) &&
                        match.result === null &&
                        isParticipantInMatch;
                      const canWatchMatch =
                        Boolean(onWatchMatch) &&
                        tournament.status === 'in_progress' &&
                        !match.isBye &&
                        Boolean(match.whiteId && match.blackId) &&
                        match.result === null &&
                        !isParticipantInMatch;

                      return (
                        <div
                          key={match.id}
                          className={`rounded-subcard bg-sidebar border overflow-hidden ${
                            canPlayMatch
                              ? 'border-border-accent'
                              : 'border-border-subtle'
                          }`}
                        >
                          <div className="flex items-center justify-between px-2.5 py-1.5 bg-elevated/60 border-b border-border-subtle text-[11px] text-text-muted">
                            <span className="font-mono tabular-nums">
                              Матч {match.matchIndex + 1}
                            </span>
                            <Badge variant={match.isBye ? 'info' : 'default'}>
                              {formatMatchResult(match)}
                            </Badge>
                          </div>
                          <div className="divide-y divide-border-subtle text-[12.5px]">
                            <div
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 ${
                                match.winnerId && match.winnerId === match.whiteId
                                  ? 'text-success-text font-semibold'
                                  : 'text-text-primary'
                              }`}
                            >
                              <span className="truncate">
                                {getPlayerName(tournament, match.whiteId)}
                              </span>
                              <span className="text-[10.5px] font-mono text-text-muted shrink-0">
                                Б
                              </span>
                            </div>
                            <div
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 ${
                                match.winnerId && match.winnerId === match.blackId
                                  ? 'text-success-text font-semibold'
                                  : match.isBye
                                    ? 'text-text-muted italic'
                                    : 'text-text-primary'
                              }`}
                            >
                              <span className="truncate">
                                {match.isBye
                                  ? 'Проход без игры'
                                  : getPlayerName(tournament, match.blackId)}
                              </span>
                              {!match.isBye && (
                                <span className="text-[10.5px] font-mono text-text-muted shrink-0">
                                  Ч
                                </span>
                              )}
                            </div>
                          </div>
                          {canPlayMatch && onPlayMatch && (
                            <div className="p-2 bg-accent-surface/30 border-t border-border-accent/50">
                              <Button
                                variant="primary"
                                size="sm"
                                fullWidth
                                onClick={() => onPlayMatch(match.id)}
                                leftIcon={
                                  <Play className="w-3.5 h-3.5" fill="currentColor" />
                                }
                              >
                                Играть онлайн
                              </Button>
                            </div>
                          )}
                          {canWatchMatch && onWatchMatch && (
                            <div className="p-2 bg-elevated/35 border-t border-border-subtle">
                              <Button
                                variant="subtle"
                                size="sm"
                                fullWidth
                                onClick={() => onWatchMatch(match.id)}
                                leftIcon={<Eye className="w-3.5 h-3.5" />}
                              >
                                Смотреть
                              </Button>
                            </div>
                          )}
                          {isAdmin &&
                            onRecordMatchResult &&
                            tournament.status === 'in_progress' &&
                            !match.isBye &&
                            match.whiteId &&
                            match.blackId &&
                            match.result === null && (
                              <div className="flex items-center justify-between gap-1 px-2 py-1.5 bg-elevated/40 border-t border-border-subtle">
                                <span className="text-[10.5px] text-text-muted">Результат:</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onRecordMatchResult(match.id, 'white_win')}
                                    className="min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded bg-elevated hover:bg-accent-surface border border-border-subtle text-[11px] font-mono text-text-primary cursor-pointer"
                                  >
                                    1–0
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRecordMatchResult(match.id, 'black_win')}
                                    className="min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded bg-elevated hover:bg-accent-surface border border-border-subtle text-[11px] font-mono text-text-primary cursor-pointer"
                                  >
                                    0–1
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    );
  }

  // Round Robin standings & schedule
  const hasStandings = tournament.standings.length > 0;
  const rows = hasStandings
    ? tournament.standings
    : tournament.participants.map((p, index) => ({
        rank: index + 1,
        participantId: p.id,
        displayName: p.displayName,
        username: p.username,
        avatarUrl: p.avatarUrl,
        points: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        gamesPlayed: 0,
      }));

  return (
    <Card as="section" padding="md" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ListOrdered
            className="w-4 h-4 text-text-muted shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-semibold text-text-primary">
            Турнирная таблица
          </h2>
        </div>
        <span className="text-[11.5px] text-text-muted">
          Победа 1 · Ничья 0.5 · Поражение 0 (не влияет на Elo)
        </span>
      </div>

      {tournament.result?.championName && (
        <div className="flex items-center gap-2.5 rounded-subcard bg-gold/10 border border-gold/30 px-3.5 py-2.5 text-[13px] text-gold">
          <Trophy className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Победитель турнира: <strong>{tournament.result.championName}</strong>
          </span>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          compact
          headingAs="h3"
          icon={<ListOrdered className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
          title="Таблица пока пуста"
          description="После регистрации участников здесь появятся места, очки и статистика партий."
        />
      ) : (
        <div className="overflow-x-auto border border-border-subtle rounded-subcard">
          <table className="w-full text-left border-collapse min-w-[520px]">
            <thead>
              <tr className="bg-sidebar border-b border-border-subtle text-[11.5px] font-medium text-text-muted uppercase tracking-wider">
                <th scope="col" className="py-2.5 px-3 w-[72px]">Место</th>
                <th scope="col" className="py-2.5 px-3">Игрок</th>
                <th scope="col" className="py-2.5 px-3 text-right w-[84px]">Очки</th>
                <th scope="col" className="py-2.5 px-3 text-right w-[84px]">Победы</th>
                <th scope="col" className="py-2.5 px-3 text-right w-[84px]">Ничьи</th>
                <th scope="col" className="py-2.5 px-3 text-right w-[96px]">Поражения</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-[13px]">
              {rows.map((row) => {
                const isCurrent = row.participantId === currentUserId;
                return (
                  <tr
                    key={row.participantId}
                    className={isCurrent ? 'bg-accent-surface/40' : 'bg-sidebar/30'}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-text-secondary">
                      {row.rank}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link
                          to={
                            isCurrent
                              ? '/profile'
                              : `/player/${encodeURIComponent(row.username || row.displayName)}`
                          }
                          state={
                            isCurrent
                              ? undefined
                              : {
                                  opponentId: row.participantId,
                                  opponentName: row.displayName,
                                  username: row.username,
                                  avatarUrl: row.avatarUrl,
                                }
                          }
                          className="font-medium text-text-primary hover:text-accent-text transition-colors truncate"
                        >
                          {row.displayName}
                        </Link>
                        {isCurrent && <Badge variant="success">Вы</Badge>}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-text-primary">
                      {row.points}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {row.wins}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {row.draws}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-secondary">
                      {row.losses}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && tournament.rounds.length === 0 && (
        <p className="text-[12px] text-text-muted leading-relaxed">
          Турнир ещё не запущен — пары круговой системы и начисление очков станут доступны
          после старта (минимум 2 реальных участника).
        </p>
      )}

      {tournament.rounds.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-border-subtle">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold text-text-primary">
              Расписание туров
            </h3>
            <span className="text-[12px] text-text-muted tabular-nums">
              Туров: {tournament.rounds.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tournament.rounds.map((round) => (
              <div
                key={round.roundNumber}
                className="rounded-subcard bg-sidebar border border-border-subtle overflow-hidden"
              >
                <div className="px-3 py-2 bg-elevated/60 border-b border-border-subtle text-[12px] font-semibold text-text-secondary">
                  {round.name}
                </div>
                <ul className="divide-y divide-border-subtle text-[12.5px]">
                  {round.matches.map((match) => {
                    const isParticipantInMatch =
                      match.whiteId === currentUserId ||
                      match.blackId === currentUserId;
                    const canPlayMatch =
                      Boolean(onPlayMatch) &&
                      tournament.status === 'in_progress' &&
                      !match.isBye &&
                      Boolean(match.whiteId && match.blackId) &&
                      match.result === null &&
                      isParticipantInMatch;
                    const canWatchMatch =
                      Boolean(onWatchMatch) &&
                      tournament.status === 'in_progress' &&
                      !match.isBye &&
                      Boolean(match.whiteId && match.blackId) &&
                      match.result === null &&
                      !isParticipantInMatch;

                    return (
                      <li
                        key={match.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <span className="flex-1 min-w-0 truncate text-text-primary">
                          {getPlayerName(tournament, match.whiteId)}{' '}
                          <span className="text-text-muted">vs</span>{' '}
                          {match.isBye ? (
                            <span className="text-text-muted italic">BYE</span>
                          ) : (
                            getPlayerName(tournament, match.blackId)
                          )}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {canPlayMatch && onPlayMatch && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onPlayMatch(match.id)}
                              leftIcon={
                                <Play className="w-3 h-3" fill="currentColor" />
                              }
                            >
                              Играть
                            </Button>
                          )}
                          {canWatchMatch && onWatchMatch && (
                            <Button
                              variant="subtle"
                              size="sm"
                              onClick={() => onWatchMatch(match.id)}
                              leftIcon={<Eye className="w-3 h-3" />}
                            >
                              Смотреть
                            </Button>
                          )}
                          {isAdmin &&
                          onRecordMatchResult &&
                          tournament.status === 'in_progress' &&
                          !match.isBye &&
                          match.whiteId &&
                          match.blackId &&
                          match.result === null ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onRecordMatchResult(match.id, 'white_win')}
                                className="min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded bg-elevated hover:bg-accent-surface border border-border-subtle text-[11px] font-mono text-text-primary cursor-pointer"
                              >
                                1–0
                              </button>
                              <button
                                type="button"
                                onClick={() => onRecordMatchResult(match.id, 'draw')}
                                className="min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded bg-elevated hover:bg-accent-surface border border-border-subtle text-[11px] font-mono text-text-primary cursor-pointer"
                              >
                                ½–½
                              </button>
                              <button
                                type="button"
                                onClick={() => onRecordMatchResult(match.id, 'black_win')}
                                className="min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded bg-elevated hover:bg-accent-surface border border-border-subtle text-[11px] font-mono text-text-primary cursor-pointer"
                              >
                                0–1
                              </button>
                            </div>
                          ) : !canPlayMatch && !canWatchMatch ? (
                            <Badge variant={match.isBye ? 'info' : 'default'}>
                              {formatMatchResult(match)}
                            </Badge>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
};
