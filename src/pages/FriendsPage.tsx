import React, {useState} from 'react';
import {Crown, Users} from 'lucide-react';
import {PageHeader} from '../components/layout';
import {Avatar, Card, EmptyState, Tabs} from '../components/ui';
import {OnlinePlayer} from '../utils/dashboardLogic';

type FriendsTab = 'online' | 'friends' | 'requests';

interface FriendsPageProps {
  players: OnlinePlayer[];
  searchQuery: string;
  onClearSearch: () => void;
}

const FRIENDS_TABS: Array<{id: FriendsTab; label: string}> = [
  {id: 'online', label: 'В сети'},
  {id: 'friends', label: 'Мои друзья'},
  {id: 'requests', label: 'Заявки'},
];

export const FriendsPage: React.FC<FriendsPageProps> = ({
  players,
  searchQuery,
  onClearSearch,
}) => {
  const [activeTab, setActiveTab] = useState<FriendsTab>('online');
  const trimmedSearch = searchQuery.trim();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Игроки и друзья"
        description="Поиск игроков в сети и управление списком друзей."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Друзья'}]}
      />

      <Tabs
        items={FRIENDS_TABS}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel="Разделы игроков"
      />

      {activeTab === 'online' ? (
        <Card as="section" noPadding aria-label="Список игроков" className="px-4 sm:px-5 py-2">
          {players.length === 0 ? (
            trimmedSearch ? (
              <div className="py-8 text-center">
                <p className="text-[13.5px] text-text-muted">
                  Игроки по запросу «{searchQuery}» не найдены
                </p>
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="touch-target mt-2 text-[12.5px] font-medium text-accent-text hover:underline cursor-pointer focus-ring rounded-sm"
                >
                  Сбросить поиск
                </button>
              </div>
            ) : (
              <div className="py-6">
                <EmptyState
                  icon={<Users className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                  title="Сейчас нет игроков в сети"
                  description="Список игроков в сети и приглашения появятся после подключения онлайн-матчмейкинга."
                />
              </div>
            )
          ) : (
            <div className="divide-y divide-border-divider">
              {players.map((player) => (
                <div
                  key={player.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={player.avatarUrl} name={player.name} size="md" />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[13.5px] font-medium text-text-primary truncate">
                      {player.name}
                    </span>
                    {player.isCrown && (
                      <Crown className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card as="section" aria-label="Пустой список друзей">
          <EmptyState
            icon={<Users className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title={activeTab === 'friends' ? 'Список друзей пока пуст' : 'Входящих заявок нет'}
            description="Добавление друзей и синхронизация контактов станут доступны после подключения аккаунтов и базы данных."
          />
        </Card>
      )}
    </div>
  );
};
