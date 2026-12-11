import React, {useState} from 'react';
import {Crown, Users} from 'lucide-react';
import {KnightAvatar} from '../components/Icons';
import {OnlinePlayer} from '../utils/dashboardLogic';

type FriendsTab = 'online' | 'friends' | 'requests';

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
  const [activeTab, setActiveTab] = useState<FriendsTab>('online');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">
          Игроки и друзья
        </h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Поиск игроков в сети и управление списком друзей.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'online', label: 'В сети (демо)'},
            {id: 'friends', label: 'Мои друзья'},
            {id: 'requests', label: 'Заявки'},
          ] as Array<{id: FriendsTab; label: string}>
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                  : 'bg-[#14161b] border-[#21242c] text-[#9ca3af] hover:text-[#f3f4f6]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'online' ? (
        <section
          aria-label="Список игроков"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] px-4 sm:px-5 py-2"
        >
          {players.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[13.5px] text-[#878e99]">
                Игроки по запросу «{searchQuery}» не найдены
              </p>
              <button
                type="button"
                onClick={onClearSearch}
                className="mt-2 text-[12.5px] font-medium text-[#55ab4b] hover:underline cursor-pointer"
              >
                Сбросить поиск
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#1d2027]">
              {players.map((player) => (
                <div
                  key={player.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {player.avatarUrl === 'knight-emblem' ? (
                      <KnightAvatar className="w-8 h-8" />
                    ) : (
                      <img
                        src={player.avatarUrl}
                        alt={player.name}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-[#2a2e38] shrink-0"
                      />
                    )}
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#4e9f45] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[13.5px] font-medium text-[#f3f4f6] truncate">
                      {player.name}
                    </span>
                    {player.isCrown && (
                      <Crown className="w-3.5 h-3.5 text-[#d8b454] shrink-0" strokeWidth={1.75} />
                    )}
                  </div>

                  <span className="text-[12px] text-[#7d8491] whitespace-nowrap">
                    Демо-профиль
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section
          aria-label="Пустой список друзей"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-8 text-center"
        >
          <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#7d8491] mx-auto">
            <Users className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
            {activeTab === 'friends' ? 'Список друзей пока пуст' : 'Входящих заявок нет'}
          </h2>
          <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[350px] mx-auto">
            Добавление друзей и синхронизация контактов станут доступны после подключения
            аккаунтов и базы данных.
          </p>
        </section>
      )}
    </div>
  );
};
