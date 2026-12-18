import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  Search,
  Swords,
  UserPlus,
  UserRoundSearch,
} from 'lucide-react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  AnalysisSessionState,
  DEFAULT_RATING_CONFIG,
  LeaderboardRow,
  PlayerProfile,
  ProfileStatsScope,
  RatingPool,
  RatingStoreState,
  RecentPlayedGameRecord,
  buildProfileRatingOverview,
  buildProfileRecentGameItems,
  buildProfileStatsSummary,
  createEmptyPuzzleStats,
  createEmptyRatingStore,
  loadRatingStore,
  saveLastAnalysisSession,
} from '../chess';
import {PageHeader} from '../components/layout';
import {
  ProfileAchievements,
  ProfileGameViewerModal,
  ProfileHeader,
  ProfileRatingSection,
  ProfileRecentGames,
  ProfileStatsSection,
} from '../components/profile';
import {Button, Card, EmptyState, Input} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {useOnlinePlayers} from '../hooks';
import {supabase} from '../lib/supabase/client';
import {fetchPublicPlayerProfile} from '../lib/supabase/profileService';
import {isValidUuid, loadCloudRatingCache} from '../lib/supabase/ratingService';
import {loadCloudRecentGamesCache} from '../lib/supabase/recentGamesService';
import {ONLINE_PLAYERS} from '../utils/dashboardLogic';
import {
  FriendContact,
  loadFriendsList,
  saveFriendsList,
} from '../utils/socialStorage';

interface PublicPlayerLocationState {
  leaderboardRow?: LeaderboardRow;
  pool?: RatingPool;
  friendContact?: FriendContact;
  opponentId?: string;
  opponentName?: string;
  opponentRating?: number | null;
  username?: string;
  avatarUrl?: string | null;
}

function buildFallbackPlayerData(
  identifier: string,
  state: PublicPlayerLocationState | null,
  ownUserId: string | null,
  ownAuthStatus: string,
  friends: readonly FriendContact[]
): {
  playerId: string;
  profile: PlayerProfile;
  lastSeenAt: string | null;
  isOnline: boolean;
  badgeLabel: string;
  ratingStore: RatingStoreState;
  recentGames: RecentPlayedGameRecord[];
} | null {
  const clean = identifier.trim().replace(/^@/, '');
  const lower = clean.toLowerCase();

  const ratingScopeKey =
    ownAuthStatus === 'authenticated' && ownUserId ? `user:${ownUserId}` : 'guest';
  const ownRatingStore =
    ownAuthStatus === 'authenticated' && ownUserId
      ? loadCloudRatingCache(ownUserId) ?? createEmptyRatingStore()
      : loadRatingStore(undefined, ratingScopeKey);
  const ownRecentReplays =
    ownAuthStatus === 'authenticated' && ownUserId
      ? loadCloudRecentGamesCache(ownUserId)
      : [];

  const matchedFriend = friends.find(
    (f) => f.id.toLowerCase() === lower || f.name.toLowerCase() === lower
  );
  const matchedOnline = ONLINE_PLAYERS.find(
    (p) => p.id.toLowerCase() === lower || p.name.toLowerCase() === lower
  );
  const matchedHistory = ownRatingStore.history.filter(
    (h) =>
      h.opponentId.toLowerCase() === lower ||
      h.opponentUsername.toLowerCase() === lower
  );
  const matchedReplays = ownRecentReplays.filter(
    (r) =>
      r.opponentId?.toLowerCase() === lower ||
      r.opponentUsername.toLowerCase() === lower
  );

  const lbRow = state?.leaderboardRow;
  const hasAnySignal = Boolean(
    lbRow ||
      state?.friendContact ||
      state?.opponentName ||
      state?.username ||
      matchedFriend ||
      matchedOnline ||
      matchedHistory.length > 0 ||
      matchedReplays.length > 0
  );

  if (!hasAnySignal) {
    return null;
  }

  const resolvedId =
    lbRow?.playerId ||
    state?.opponentId ||
    matchedFriend?.id ||
    matchedOnline?.id ||
    clean;
  const resolvedUsername =
    lbRow?.username ||
    state?.username ||
    matchedFriend?.name ||
    matchedOnline?.name ||
    state?.opponentName ||
    clean;
  const resolvedDisplayName =
    state?.opponentName ||
    lbRow?.username ||
    matchedFriend?.name ||
    matchedOnline?.name ||
    resolvedUsername;
  const resolvedAvatar =
    lbRow?.avatarUrl ||
    state?.avatarUrl ||
    state?.friendContact?.avatarUrl ||
    matchedFriend?.avatarUrl ||
    matchedOnline?.avatarUrl ||
    '/assets/chessium/avatar-player.png';

  const store = createEmptyRatingStore();
  if (lbRow && state?.pool) {
    const draws = typeof lbRow.draws === 'number' ? lbRow.draws : 0;
    const losses =
      typeof lbRow.losses === 'number'
        ? lbRow.losses
        : Math.max(0, lbRow.gamesPlayed - lbRow.wins - draws);
    store.profiles[state.pool] = {
      pool: state.pool,
      currentRating: lbRow.rating,
      initialRating: DEFAULT_RATING_CONFIG.initialRating,
      peakRating: lbRow.rating,
      wins: lbRow.wins,
      losses,
      draws,
      gamesPlayed: lbRow.gamesPlayed,
      currentWinStreak: 0,
      bestWinStreak: lbRow.wins > 0 ? 1 : 0,
      lastUpdatedAt: null,
    };
  } else if (state?.opponentRating && state.opponentRating > 0) {
    const pool = state.pool ?? matchedHistory[0]?.pool ?? 'blitz';
    store.profiles[pool] = {
      pool,
      currentRating: state.opponentRating,
      initialRating: DEFAULT_RATING_CONFIG.initialRating,
      peakRating: state.opponentRating,
      wins: 0,
      losses: 0,
      draws: 0,
      gamesPlayed: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      lastUpdatedAt: null,
    };
  } else if (matchedHistory.length > 0) {
    const latest = matchedHistory[0];
    store.profiles[latest.pool] = {
      pool: latest.pool,
      currentRating: latest.opponentRating,
      initialRating: DEFAULT_RATING_CONFIG.initialRating,
      peakRating: latest.opponentRating,
      wins: 0,
      losses: 0,
      draws: 0,
      gamesPlayed: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      lastUpdatedAt: latest.playedAt,
    };
  }

  return {
    playerId: resolvedId,
    profile: {
      username: resolvedUsername,
      displayName: resolvedDisplayName,
      bio: '',
      avatarUrl: resolvedAvatar,
      registeredAt: null,
      updatedAt: null,
    },
    lastSeenAt: null,
    isOnline: Boolean(matchedFriend?.isOnline || matchedOnline?.isOnline),
    badgeLabel: lbRow ? 'Рейтинг Chessium' : 'Игрок',
    ratingStore: store,
    recentGames: matchedReplays.map((rec) => ({
      ...rec,
      result:
        rec.result === 'win' ? 'loss' : rec.result === 'loss' ? 'win' : 'draw',
      playerColor: rec.playerColor === 'w' ? 'b' : 'w',
    })),
  };
}

export const PlayerProfilePage: React.FC = () => {
  const {identifier} = useParams<{identifier?: string}>();
  const location = useLocation();
  const navigate = useNavigate();
  const {authStatus, user, profile: ownProfileRow, isConfigured} = useAuth();
  const onlinePlayers = useOnlinePlayers(user?.id);

  const decodedIdentifier = useMemo(() => {
    if (!identifier) return '';
    try {
      return decodeURIComponent(identifier).trim();
    } catch {
      return identifier.trim();
    }
  }, [identifier]);

  const locationState = (location.state as PublicPlayerLocationState | null) ?? null;

  const isUuidIdentifier = isValidUuid(decodedIdentifier);

  const isOwnAccount = useMemo(() => {
    if (!decodedIdentifier) return false;
    const lower = decodedIdentifier.replace(/^@/, '').toLowerCase();
    if (user?.id && user.id.toLowerCase() === lower) return true;
    if (
      locationState?.leaderboardRow?.playerId &&
      user?.id &&
      locationState.leaderboardRow.playerId.toLowerCase() === user.id.toLowerCase()
    ) {
      return true;
    }
    if (ownProfileRow?.username && ownProfileRow.username.toLowerCase() === lower) {
      return true;
    }
    return false;
  }, [decodedIdentifier, locationState?.leaderboardRow?.playerId, user?.id, ownProfileRow?.username]);

  const initialLookupValue = !isUuidIdentifier
    ? decodedIdentifier
    : (locationState?.leaderboardRow?.username ??
        locationState?.opponentName ??
        locationState?.username ??
        '');

  const [lookupInput, setLookupInput] = useState(initialLookupValue);
  const [loading, setLoading] = useState(Boolean(decodedIdentifier));
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [playerData, setPlayerData] = useState<{
    playerId: string;
    profile: PlayerProfile;
    lastSeenAt: string | null;
    isOnline: boolean;
    badgeLabel: string;
    ratingStore: RatingStoreState;
    recentGames: RecentPlayedGameRecord[];
  } | null>(null);

  const [friends, setFriends] = useState<FriendContact[]>(() => loadFriendsList());
  const [statsScope, setStatsScope] = useState<ProfileStatsScope>('all');
  const [selectedReplay, setSelectedReplay] = useState<RecentPlayedGameRecord | null>(
    null
  );

  useEffect(() => {
    setLookupInput(
      !isUuidIdentifier
        ? decodedIdentifier
        : (locationState?.leaderboardRow?.username ??
            locationState?.opponentName ??
            locationState?.username ??
            '')
    );
  }, [
    decodedIdentifier,
    isUuidIdentifier,
    locationState?.leaderboardRow?.username,
    locationState?.opponentName,
    locationState?.username,
  ]);

  useEffect(() => {
    if (!decodedIdentifier || isOwnAccount) {
      setLoading(false);
      setPlayerData(null);
      setFetchError(null);
      return;
    }

    let cancelled = false;
    setFetchError(null);

    const currentFriends = loadFriendsList();
    const fallback = buildFallbackPlayerData(
      decodedIdentifier,
      locationState,
      user?.id ?? null,
      authStatus,
      currentFriends
    );

    if (fallback) {
      // Render available player card immediately instead of blocking on network round-trips
      setPlayerData(fallback);
      setLoading(false);
    } else {
      setPlayerData(null);
      setLoading(true);
    }

    const resolvePlayer = async () => {
      if (isConfigured && supabase) {
        const lookupTarget =
          locationState?.leaderboardRow?.playerId ||
          locationState?.opponentId ||
          decodedIdentifier;
        const res = await fetchPublicPlayerProfile(supabase, lookupTarget);
        if (cancelled) return;
        if (res.ok && res.data) {
          setPlayerData({
            playerId: res.data.playerId,
            profile: res.data.profile,
            lastSeenAt: res.data.lastSeenAt,
            isOnline: fallback?.isOnline ?? false,
            badgeLabel: 'Аккаунт Chessium',
            ratingStore: res.data.ratingStore,
            recentGames: res.data.recentGames,
          });
          setLoading(false);
          return;
        }
        if (!res.ok && !fallback) {
          setFetchError(res.error);
        }
      }

      if (!cancelled) {
        setLoading(false);
      }
    };

    void resolvePlayer();
    return () => {
      cancelled = true;
    };
  }, [
    decodedIdentifier,
    isOwnAccount,
    isConfigured,
    locationState,
    user?.id,
    authStatus,
  ]);

  const isFriend = useMemo(() => {
    if (!playerData) return false;
    const idLower = playerData.playerId.toLowerCase();
    const userLower = playerData.profile.username.toLowerCase();
    const dispLower = playerData.profile.displayName.toLowerCase();
    return friends.some(
      (f) =>
        f.relation === 'friend' &&
        (f.id.toLowerCase() === idLower ||
          f.name.toLowerCase() === userLower ||
          f.name.toLowerCase() === dispLower)
    );
  }, [friends, playerData]);

  const handleToggleFriend = () => {
    if (!playerData) return;
    const idLower = playerData.playerId.toLowerCase();
    const userLower = playerData.profile.username.toLowerCase();
    const dispLower = playerData.profile.displayName.toLowerCase();

    let updated: FriendContact[];
    if (isFriend) {
      updated = friends.filter(
        (f) =>
          f.id.toLowerCase() !== idLower &&
          f.name.toLowerCase() !== userLower &&
          f.name.toLowerCase() !== dispLower
      );
    } else {
      const nextContact: FriendContact = {
        id: playerData.playerId || `friend-${Date.now()}`,
        name: playerData.profile.username || playerData.profile.displayName,
        avatarUrl: playerData.profile.avatarUrl,
        isOnline: playerData.isOnline,
        lastSeenLabel: playerData.isOnline ? 'Онлайн' : 'Добавлен из профиля',
        relation: 'friend',
      };
      updated = [nextContact, ...friends];
    }
    setFriends(updated);
    saveFriendsList(updated);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lookupInput.trim().replace(/^@/, '');
    if (!clean) return;
    navigate(`/player/${encodeURIComponent(clean)}`);
  };

  const ratingOverview = useMemo(
    () =>
      playerData
        ? buildProfileRatingOverview(playerData.ratingStore)
        : buildProfileRatingOverview(createEmptyRatingStore()),
    [playerData]
  );

  const primaryRating = useMemo(() => {
    const rated = ratingOverview.filter((item) => item.hasRating);
    if (rated.length === 0) return null;
    return [...rated].sort((a, b) => b.gamesPlayed - a.gamesPlayed)[0] ?? null;
  }, [ratingOverview]);

  const statsSummary = useMemo(
    () =>
      playerData
        ? buildProfileStatsSummary(playerData.ratingStore, statsScope)
        : buildProfileStatsSummary(createEmptyRatingStore(), statsScope),
    [playerData, statsScope]
  );

  const recentGames = useMemo(
    () =>
      playerData
        ? buildProfileRecentGameItems(
            playerData.ratingStore,
            playerData.recentGames,
            15
          )
        : [],
    [playerData]
  );

  const emptyPuzzleStats = useMemo(() => createEmptyPuzzleStats(), []);

  const handleOpenReplayInAnalysis = useCallback(
    (session: AnalysisSessionState) => {
      const scopeKey = user?.id ? `user:${user.id}` : 'guest';
      saveLastAnalysisSession(session, scopeKey);
      setSelectedReplay(null);
      navigate('/analysis?source=last');
    },
    [user?.id, navigate]
  );

  if (isOwnAccount) {
    return <Navigate to="/profile" replace />;
  }

  const knownDisplayName =
    playerData?.profile.displayName ||
    locationState?.leaderboardRow?.username ||
    locationState?.opponentName ||
    locationState?.username ||
    locationState?.friendContact?.name ||
    (!isUuidIdentifier ? decodedIdentifier : '');

  const safeNotFoundLabel = knownDisplayName || 'Указанный игрок';

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title={
          knownDisplayName
            ? knownDisplayName
            : decodedIdentifier
              ? 'Профиль игрока'
              : 'Поиск игрока'
        }
        description="Просмотр рейтинга, статистики и достижений других игроков Chessium."
        breadcrumbs={[
          {label: 'Главная', to: '/'},
          {label: 'Рейтинг', to: '/rating'},
          {
            label: playerData
              ? `@${playerData.profile.username}`
              : knownDisplayName || 'Игрок',
          },
        ]}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(-1)}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />}
          >
            Назад
          </Button>
        }
      />

      {/* Quick Username Lookup */}
      <Card as="section" padding="md" aria-label="Поиск профиля игрока">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row sm:items-end gap-2"
        >
          <Input
            label="Найти игрока по никнейму"
            size="sm"
            placeholder="Введите никнейм игрока, например AnnaChess"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            leftIcon={<Search className="w-4 h-4" strokeWidth={1.75} />}
            className="bg-sidebar"
            containerClassName="flex-1"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!lookupInput.trim()}
            className="sm:self-end shrink-0"
          >
            Открыть профиль
          </Button>
        </form>
      </Card>

      {loading ? (
        <Card padding="lg" className="text-[13px] text-text-muted">
          Загрузка профиля игрока...
        </Card>
      ) : !decodedIdentifier ? (
        <Card padding="lg" className="space-y-4">
          <EmptyState
            icon={<UserRoundSearch className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title="Выберите или найдите игрока"
            description="Введите никнейм в поиске выше или откройте профиль любого соперника из таблицы лидеров, списка друзей или недавних партий."
          />
          {friends.length > 0 && (
            <div className="pt-3 border-t border-border-divider">
              <div className="text-[12.5px] font-medium text-text-secondary mb-2">
                Ваши друзья:
              </div>
              <div className="flex flex-wrap gap-2">
                {friends.slice(0, 8).map((friend) => (
                  <Link
                    key={friend.id}
                    to={`/player/${encodeURIComponent(friend.name)}`}
                    state={{friendContact: friend}}
                    className="px-3 py-1.5 rounded-control bg-sidebar border border-border-subtle hover:border-border-accent hover:text-accent-text text-[12.5px] font-medium text-text-primary transition-colors"
                  >
                    {friend.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      ) : !playerData ? (
        <Card padding="lg">
          <EmptyState
            icon={<UserRoundSearch className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title={
              isUuidIdentifier && !knownDisplayName
                ? 'Профиль игрока не найден'
                : `Игрок «${safeNotFoundLabel}» не найден`
            }
            description={
              fetchError
                ? fetchError
                : 'Проверьте правильность никнейма или выберите игрока из таблицы лидеров.'
            }
            action={
              <Link
                to="/rating"
                className="text-[13px] font-medium text-accent-text hover:underline"
              >
                Открыть таблицу лидеров
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <ProfileHeader
            profile={playerData.profile}
            isOwnProfile={false}
            isOnline={
              playerData.isOnline ||
              onlinePlayers.some(
                (p) => p.id.toLowerCase() === playerData.playerId.toLowerCase()
              )
            }
            badgeLabel={playerData.badgeLabel}
            lastSeenAt={playerData.lastSeenAt}
            primaryRating={primaryRating}
            customActions={
              <>
                {onlinePlayers.some(
                  (p) =>
                    p.id.toLowerCase() === playerData.playerId.toLowerCase() &&
                    p.activity === 'in_game'
                ) &&
                  isValidUuid(playerData.playerId) && (
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() =>
                        navigate(`/play?watchUser=${encodeURIComponent(playerData.playerId)}`)
                      }
                      leftIcon={<Eye className="w-3.5 h-3.5" strokeWidth={1.75} />}
                    >
                      Смотреть партию
                    </Button>
                  )}
                <Button
                  variant={isFriend ? 'secondary' : 'subtle'}
                  size="sm"
                  onClick={handleToggleFriend}
                  leftIcon={
                    isFriend ? (
                      <Check className="w-3.5 h-3.5 text-success-text" strokeWidth={2} />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )
                  }
                >
                  {isFriend ? 'В друзьях' : 'Добавить в друзья'}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (isValidUuid(playerData.playerId)) {
                      const targetName =
                        playerData.profile.displayName || playerData.profile.username;
                      navigate(
                        `/play?challengeTo=${encodeURIComponent(playerData.playerId)}&challengeName=${encodeURIComponent(targetName)}`
                      );
                    } else {
                      navigate('/play');
                    }
                  }}
                  leftIcon={<Swords className="w-3.5 h-3.5" strokeWidth={1.75} />}
                >
                  Вызвать на партию
                </Button>
              </>
            }
          />

          <ProfileRatingSection ratings={ratingOverview} />

          <ProfileStatsSection
            scope={statsScope}
            onScopeChange={setStatsScope}
            stats={statsSummary}
            puzzleStats={emptyPuzzleStats}
          />

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] gap-3 sm:gap-4 items-start">
            <ProfileRecentGames
              games={recentGames}
              emptyAction={null}
              onViewGame={(record) => setSelectedReplay(record)}
            />
            <ProfileAchievements
              ratingStore={playerData.ratingStore}
              puzzleStats={emptyPuzzleStats}
            />
          </div>

          <ProfileGameViewerModal
            game={selectedReplay}
            onClose={() => setSelectedReplay(null)}
            onOpenInAnalysis={handleOpenReplayInAnalysis}
          />
        </>
      )}
    </div>
  );
};
