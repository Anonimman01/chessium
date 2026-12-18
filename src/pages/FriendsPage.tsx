import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Crown,
  Eye,
  Loader2,
  Plus,
  Search,
  Swords,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {Link, useNavigate} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {Avatar, Button, Card, EmptyState, Input, Tabs} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {supabase} from '../lib/supabase/client';
import {
  CloudPlayerSearchHit,
  searchPublicProfiles,
} from '../lib/supabase/profileService';
import {isValidUuid} from '../lib/supabase/ratingService';
import {OnlinePlayer} from '../utils/dashboardLogic';
import {
  FriendContact,
  loadFriendsList,
  saveFriendsList,
} from '../utils/socialStorage';

type FriendsTab = 'all' | 'online' | 'requests';

interface FriendsPageProps {
  players: OnlinePlayer[];
  searchQuery: string;
  onClearSearch: () => void;
}

export const FriendsPage: React.FC<FriendsPageProps> = ({
  players,
  searchQuery,
  onClearSearch,
}) => {
  const navigate = useNavigate();
  const {user, isConfigured} = useAuth();
  const [activeTab, setActiveTab] = useState<FriendsTab>('all');
  const [contacts, setContacts] = useState<FriendContact[]>(() => loadFriendsList());
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [newFriendName, setNewFriendName] = useState('');
  const [addFeedback, setAddFeedback] = useState<string | null>(null);
  const [cloudSearchLoading, setCloudSearchLoading] = useState(false);
  const [cloudSearchError, setCloudSearchError] = useState<string | null>(null);
  const [cloudResults, setCloudResults] = useState<CloudPlayerSearchHit[]>([]);

  useEffect(() => {
    saveFriendsList(contacts);
  }, [contacts]);

  // Live Supabase player search inside "Добавить друга"
  useEffect(() => {
    const clean = newFriendName.trim().replace(/^@+/, '');
    if (!addPanelOpen || !isConfigured || !supabase || clean.length < 2) {
      setCloudResults([]);
      setCloudSearchError(null);
      setCloudSearchLoading(false);
      return;
    }

    let cancelled = false;
    setCloudSearchLoading(true);
    setCloudSearchError(null);

    const timer = window.setTimeout(() => {
      void searchPublicProfiles(supabase!, clean, 10).then((res) => {
        if (cancelled) return;
        setCloudSearchLoading(false);
        if (!res.ok) {
          setCloudResults([]);
          setCloudSearchError(res.error);
          return;
        }
        setCloudResults(
          res.players.filter((hit) => !user?.id || hit.id !== user.id)
        );
      });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addPanelOpen, newFriendName, isConfigured, user?.id]);

  // Merge live Supabase Realtime presence into saved contacts + online players list
  const mergedContacts = useMemo(() => {
    const onlineById = new Map<string, OnlinePlayer>();
    const onlineByName = new Map<string, OnlinePlayer>();
    for (const p of players) {
      onlineById.set(p.id.toLowerCase(), p);
      onlineByName.set(p.name.toLowerCase(), p);
    }

    const resultMap = new Map<string, FriendContact>();
    for (const c of contacts) {
      const liveMatch =
        onlineById.get(c.id.toLowerCase()) ??
        onlineByName.get(c.name.toLowerCase());
      const next: FriendContact = liveMatch
        ? {
            ...c,
            id: isValidUuid(c.id) ? c.id : liveMatch.id,
            avatarUrl: liveMatch.avatarUrl || c.avatarUrl,
            isOnline: true,
            isInGame: liveMatch.activity === 'in_game',
            lastSeenLabel:
              liveMatch.activity === 'in_game' ? 'В партии' : 'Сейчас в сети',
          }
        : {
            ...c,
            isOnline: false,
            isInGame: false,
          };
      resultMap.set(next.id.toLowerCase(), next);
    }

    for (const p of players) {
      const idKey = p.id.toLowerCase();
      const alreadyByName = Array.from(resultMap.values()).some(
        (existing) => existing.name.toLowerCase() === p.name.toLowerCase()
      );
      if (!resultMap.has(idKey) && !alreadyByName) {
        resultMap.set(idKey, {
          id: p.id,
          name: p.name,
          avatarUrl: p.avatarUrl,
          isOnline: true,
          isInGame: p.activity === 'in_game',
          lastSeenLabel:
            p.activity === 'in_game' ? 'В партии · онлайн' : 'В сети на сайте',
          isCrown: p.isCrown,
          relation: 'friend',
        });
      }
    }

    return [...resultMap.values()];
  }, [contacts, players]);

  const counts = useMemo(() => {
    const nonRequests = mergedContacts.filter((c) => c.relation !== 'incoming_request');
    const online = nonRequests.filter((c) => c.isOnline);
    const requests = mergedContacts.filter((c) => c.relation === 'incoming_request');
    return {
      all: nonRequests.length,
      online: online.length,
      requests: requests.length,
    };
  }, [mergedContacts]);

  const activeFriends = useMemo(
    () => mergedContacts.filter((c) => c.relation === 'friend' && c.isOnline),
    [mergedContacts]
  );

  const visibleContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedContacts.filter((c) => {
      if (activeTab === 'requests' && c.relation !== 'incoming_request') return false;
      if (activeTab === 'all' && c.relation === 'incoming_request') return false;
      if (activeTab === 'online' && (c.relation === 'incoming_request' || !c.isOnline)) {
        return false;
      }
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mergedContacts, activeTab, searchQuery]);

  const handleAcceptRequest = (contactId: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? {...c, relation: 'friend'} : c))
    );
  };

  const handleRemoveContact = (contactId: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== contactId));
  };

  const addCloudPlayer = (hit: CloudPlayerSearchHit) => {
    setContacts((prev) => {
      const filtered = prev.filter(
        (c) =>
          c.id.toLowerCase() !== hit.id.toLowerCase() &&
          c.name.toLowerCase() !== hit.username.toLowerCase() &&
          c.name.toLowerCase() !== hit.displayName.toLowerCase()
      );
      const isCurrentlyOnline = players.some(
        (p) => p.id.toLowerCase() === hit.id.toLowerCase()
      );
      const entry: FriendContact = {
        id: hit.id,
        name: hit.displayName || hit.username,
        avatarUrl: hit.avatarUrl,
        isOnline: isCurrentlyOnline,
        lastSeenLabel: isCurrentlyOnline ? 'Сейчас в сети' : `@${hit.username}`,
        relation: 'friend',
      };
      return [entry, ...filtered];
    });
    setAddFeedback(`Игрок ${hit.displayName} (@${hit.username}) добавлен в друзья.`);
    setNewFriendName('');
    setCloudResults([]);
    setAddPanelOpen(false);
  };

  const handleAddByUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFriendName.trim().replace(/^@+/, '');
    if (!trimmed) return;

    if (cloudResults.length > 0) {
      const exact = cloudResults.find(
        (r) =>
          r.username.toLowerCase() === trimmed.toLowerCase() ||
          r.displayName.toLowerCase() === trimmed.toLowerCase()
      );
      if (exact) {
        addCloudPlayer(exact);
        return;
      }
    }

    const existing = contacts.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === existing.id ? {...c, relation: 'friend'} : c
        )
      );
      setAddFeedback(`Игрок ${existing.name} добавлен в друзья.`);
    } else {
      const created: FriendContact = {
        id: `friend-${Date.now()}`,
        name: trimmed,
        avatarUrl: '/assets/chessium/avatar-player.png',
        isOnline: false,
        lastSeenLabel: 'Добавлен по никнейму',
        relation: 'friend',
      };
      setContacts((prev) => [created, ...prev]);
      setAddFeedback(`Игрок ${trimmed} добавлен в список друзей.`);
    }
    setNewFriendName('');
    setAddPanelOpen(false);
  };

  const handleChallengeFriend = (player: FriendContact) => {
    if (isValidUuid(player.id)) {
      navigate(
        `/play?challengeTo=${encodeURIComponent(player.id)}&challengeName=${encodeURIComponent(player.name)}`
      );
    } else {
      navigate('/play');
    }
  };

  const handleWatchFriend = (player: FriendContact) => {
    if (isValidUuid(player.id)) {
      navigate(`/play?watchUser=${encodeURIComponent(player.id)}`);
    }
  };

  const trimmedSearch = searchQuery.trim();

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Друзья и игроки"
        description="Игроки в сети, поиск по Chessium и быстрый вызов на партию"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <Users className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Друзья'}]}
        action={
          <Button
            variant="subtle"
            size="md"
            onClick={() => {
              setAddFeedback(null);
              setAddPanelOpen((prev) => !prev);
            }}
            leftIcon={<Plus className="w-4 h-4" strokeWidth={2} />}
          >
            Найти игрока
          </Button>
        }
      />

      {addPanelOpen && (
        <Card as="section" padding="md" aria-label="Найти и добавить игрока" className="space-y-3">
          <form
            onSubmit={handleAddByUsername}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <Input
              label="Поиск по никнейму или имени в Chessium"
              value={newFriendName}
              onChange={(e) => setNewFriendName(e.target.value)}
              placeholder="Начните вводить никнейм (от 2 символов)"
              leftIcon={<Search className="w-4 h-4" strokeWidth={1.75} />}
              className="bg-sidebar"
              containerClassName="flex-1"
            />
            <div className="flex items-center gap-2 shrink-0">
              <Button type="submit" variant="primary" size="md" disabled={!newFriendName.trim()}>
                Добавить
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setAddPanelOpen(false)}
              >
                Отмена
              </Button>
            </div>
          </form>

          {cloudSearchLoading && (
            <div className="flex items-center gap-2 text-[12.5px] text-text-muted">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-text" />
              <span>Поиск игроков в Chessium...</span>
            </div>
          )}

          {cloudSearchError && (
            <p className="text-[12px] text-[#f08b8b]">{cloudSearchError}</p>
          )}

          {!cloudSearchLoading && cloudResults.length > 0 && (
            <div className="rounded-subcard bg-sidebar border border-border-subtle divide-y divide-border-divider overflow-hidden">
              {cloudResults.map((hit) => {
                const isLive = players.some(
                  (p) => p.id.toLowerCase() === hit.id.toLowerCase()
                );
                return (
                  <div
                    key={hit.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <Link
                      to={`/player/${encodeURIComponent(hit.id)}`}
                      className="flex items-center gap-2.5 min-w-0 flex-1 focus-ring rounded-sm"
                    >
                      <Avatar
                        src={hit.avatarUrl}
                        name={hit.displayName}
                        size="sm"
                        isOnline={isLive}
                      />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-text-primary truncate">
                          {hit.displayName}
                        </div>
                        <div className="text-[11.5px] text-text-muted font-mono truncate">
                          @{hit.username}
                        </div>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        onClick={() => addCloudPlayer(hit)}
                        leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                      >
                        В друзья
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/play?challengeTo=${encodeURIComponent(hit.id)}&challengeName=${encodeURIComponent(hit.displayName)}`
                          )
                        }
                        leftIcon={<Swords className="w-3.5 h-3.5" />}
                      >
                        Вызвать
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {addFeedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-subcard bg-accent-surface/70 border border-border-accent px-3.5 py-2 text-[13px] text-accent-text"
        >
          <span>{addFeedback}</span>
          <button
            type="button"
            onClick={() => setAddFeedback(null)}
            aria-label="Закрыть уведомление"
            className="text-accent-text/80 hover:text-accent-text cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <Tabs
        items={[
          {id: 'all', label: 'Все', count: counts.all},
          {id: 'online', label: 'Онлайн', count: counts.online},
          {id: 'requests', label: 'Заявки', count: counts.requests},
        ]}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel="Фильтры друзей"
        variant="segmented"
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_300px] gap-3 sm:gap-4 items-start">
        {/* Left Card: Friends & Online Players List */}
        <Card
          as="section"
          noPadding
          aria-label="Список друзей"
          className="overflow-hidden"
        >
          {visibleContacts.length === 0 ? (
            trimmedSearch ? (
              <div className="py-12 px-5 text-center">
                <p className="text-[14px] text-text-muted">
                  Игроки по запросу «{searchQuery}» не найдены
                </p>
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="touch-target mt-2.5 text-[13px] font-medium text-accent-text hover:underline cursor-pointer focus-ring rounded-sm"
                >
                  Сбросить поиск
                </button>
              </div>
            ) : (
              <div className="py-10 px-5">
                <EmptyState
                  icon={<Users className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                  title={
                    activeTab === 'requests'
                      ? 'Входящих заявок нет'
                      : activeTab === 'online'
                        ? 'Сейчас нет друзей онлайн'
                        : 'Список друзей пуст'
                  }
                  description="Нажмите «Найти игрока», чтобы найти соперника по никнейму в Chessium и вызвать на партию."
                />
              </div>
            )
          ) : (
            <div className="divide-y divide-border-divider">
              {visibleContacts.map((player) => (
                <div
                  key={player.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-elevated/35 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <Link
                      to={`/player/${encodeURIComponent(isValidUuid(player.id) ? player.id : player.name)}`}
                      state={{friendContact: player}}
                      aria-label={`Профиль игрока ${player.name}`}
                      className="shrink-0 rounded-full focus-ring"
                    >
                      <Avatar
                        src={player.avatarUrl}
                        name={player.name}
                        size="lg"
                        isOnline={player.isOnline}
                        className="w-10 h-10"
                      />
                    </Link>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Link
                          to={`/player/${encodeURIComponent(isValidUuid(player.id) ? player.id : player.name)}`}
                          state={{friendContact: player}}
                          className="text-[14.5px] font-semibold text-text-primary hover:text-accent-text transition-colors truncate"
                        >
                          {player.name}
                        </Link>
                        {player.isCrown && (
                          <Crown
                            className="w-3.5 h-3.5 text-accent shrink-0"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-text-muted">
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            player.isOnline ? 'bg-accent' : 'bg-text-muted/60'
                          }`}
                        />
                        <span className="truncate">{player.lastSeenLabel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {player.relation === 'friend' && (
                      <>
                        {player.isInGame && isValidUuid(player.id) && (
                          <Button
                            variant="subtle"
                            size="sm"
                            onClick={() => handleWatchFriend(player)}
                            leftIcon={<Eye className="w-3.5 h-3.5" strokeWidth={1.85} />}
                          >
                            Смотреть
                          </Button>
                        )}
                        {isValidUuid(player.id) && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleChallengeFriend(player)}
                            leftIcon={<Swords className="w-3.5 h-3.5" strokeWidth={1.85} />}
                          >
                            Вызвать
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleRemoveContact(player.id)}
                          title="Удалить из друзей"
                        >
                          Удалить
                        </Button>
                      </>
                    )}

                    {player.relation === 'incoming_request' && (
                      <>
                        <Button
                          variant="subtle"
                          size="sm"
                          onClick={() => handleAcceptRequest(player.id)}
                          leftIcon={<Check className="w-3.5 h-3.5" strokeWidth={2} />}
                        >
                          Принять
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveContact(player.id)}
                          aria-label={`Отклонить заявку от ${player.name}`}
                        >
                          <X className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right Card: Активные друзья */}
        <Card
          as="section"
          padding="lg"
          aria-label="Активные друзья"
          className="space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-accent shrink-0" strokeWidth={2} aria-hidden="true" />
            <h2 className="text-[15px] font-semibold text-text-primary">
              В сети сейчас ({activeFriends.length})
            </h2>
          </div>

          {activeFriends.length === 0 ? (
            <p className="text-[12.5px] text-text-muted leading-relaxed">
              Сейчас никого из друзей нет в сети.
            </p>
          ) : (
            <div className="space-y-2">
              {activeFriends.map((friend) => (
                <div
                  key={friend.id}
                  className="flex items-center justify-between gap-2 p-1.5 -mx-1.5 rounded-subcard hover:bg-elevated/45 transition-colors"
                >
                  <Link
                    to={`/player/${encodeURIComponent(isValidUuid(friend.id) ? friend.id : friend.name)}`}
                    state={{friendContact: friend}}
                    className="flex items-center gap-3 min-w-0 flex-1 focus-ring rounded-subcard"
                  >
                    <Avatar
                      src={friend.avatarUrl}
                      name={friend.name}
                      size="md"
                      isOnline={true}
                    />
                    <span className="text-[14px] font-medium text-text-primary hover:text-accent-text truncate">
                      {friend.name}
                    </span>
                  </Link>
                  {isValidUuid(friend.id) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {friend.isInGame && (
                        <button
                          type="button"
                          onClick={() => handleWatchFriend(friend)}
                          title={`Смотреть партию ${friend.name}`}
                          aria-label={`Смотреть партию ${friend.name}`}
                          className="w-8 h-8 rounded-control flex items-center justify-center text-accent-text hover:bg-accent-surface transition-colors cursor-pointer shrink-0 focus-ring touch-target"
                        >
                          <Eye className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleChallengeFriend(friend)}
                        title={`Вызвать ${friend.name} на партию`}
                        aria-label={`Вызвать ${friend.name} на партию`}
                        className="w-8 h-8 rounded-control flex items-center justify-center text-text-secondary hover:text-accent-text hover:bg-accent-surface transition-colors cursor-pointer shrink-0 focus-ring touch-target"
                      >
                        <Swords className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

