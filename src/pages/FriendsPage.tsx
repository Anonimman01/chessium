import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Crown,
  Plus,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {Link} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {Avatar, Button, Card, EmptyState, Input, Tabs} from '../components/ui';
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
  const [activeTab, setActiveTab] = useState<FriendsTab>('all');
  const [contacts, setContacts] = useState<FriendContact[]>(() => loadFriendsList());
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [newFriendName, setNewFriendName] = useState('');
  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  useEffect(() => {
    saveFriendsList(contacts);
  }, [contacts]);

  // Merge any real live players passed from App without duplicates
  const mergedContacts = useMemo(() => {
    const map = new Map<string, FriendContact>();
    for (const c of contacts) {
      map.set(c.name.toLowerCase(), c);
    }
    for (const p of players) {
      const key = p.name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: p.id,
          name: p.name,
          avatarUrl: p.avatarUrl,
          isOnline: p.isOnline,
          lastSeenLabel: p.isOnline ? 'Онлайн' : 'Оффлайн',
          isCrown: p.isCrown,
          relation: 'friend',
        });
      }
    }
    return [...map.values()];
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

  const handleAddByUsername = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFriendName.trim();
    if (!trimmed) return;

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
        lastSeenLabel: 'Добавлен вручную',
        relation: 'friend',
      };
      setContacts((prev) => [created, ...prev]);
      setAddFeedback(`Игрок ${trimmed} добавлен в друзья.`);
    }
    setNewFriendName('');
    setAddPanelOpen(false);
  };

  const trimmedSearch = searchQuery.trim();

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <PageHeader
        title="Друзья"
        description="Ваши друзья и заявки"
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
            Добавить друга
          </Button>
        }
      />

      {addPanelOpen && (
        <Card as="section" padding="md" aria-label="Добавить друга по имени">
          <form
            onSubmit={handleAddByUsername}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <Input
              label="Никнейм игрока"
              value={newFriendName}
              onChange={(e) => setNewFriendName(e.target.value)}
              placeholder="Введите никнейм игрока"
              leftIcon={<UserPlus className="w-4 h-4" strokeWidth={1.75} />}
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
        {/* Left Card: Friends List */}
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
                  description="Нажмите «Добавить друга», чтобы сохранить контакт игрока, или пригласите друга в онлайн-партию по ссылке в разделе «Играть»."
                />
              </div>
            )
          ) : (
            <div className="divide-y divide-border-divider">
              {visibleContacts.map((player) => (
                <div
                  key={player.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-elevated/35 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Link
                      to={`/player/${encodeURIComponent(player.name)}`}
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
                          to={`/player/${encodeURIComponent(player.name)}`}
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
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleRemoveContact(player.id)}
                        title="Удалить из друзей"
                      >
                        Удалить
                      </Button>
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
              Активные друзья ({activeFriends.length})
            </h2>
          </div>

          {activeFriends.length === 0 ? (
            <p className="text-[12.5px] text-text-muted leading-relaxed">
              Сейчас никого из друзей нет в сети.
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeFriends.map((friend) => (
                <Link
                  key={friend.id}
                  to={`/player/${encodeURIComponent(friend.name)}`}
                  state={{friendContact: friend}}
                  className="flex items-center gap-3 p-1.5 -mx-1.5 rounded-subcard hover:bg-elevated/45 transition-colors focus-ring"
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
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
