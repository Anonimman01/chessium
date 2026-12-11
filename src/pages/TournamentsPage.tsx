import React, {useState} from 'react';
import {Trophy} from 'lucide-react';
import {TournamentCard} from '../components/TournamentCard';

type TournamentTab = 'active' | 'upcoming' | 'finished';

interface TournamentsPageProps {
  participantCount: number;
  tournamentJoined: boolean;
  onToggleTournament: () => void;
}

export const TournamentsPage: React.FC<TournamentsPageProps> = ({
  participantCount,
  tournamentJoined,
  onToggleTournament,
}) => {
  const [activeTab, setActiveTab] = useState<TournamentTab>('active');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">
          Турниры
        </h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Еженедельные соревнования и статус регистрации.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'active', label: 'Активные'},
            {id: 'upcoming', label: 'Предстоящие'},
            {id: 'finished', label: 'Завершённые'},
          ] as Array<{id: TournamentTab; label: string}>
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

      {activeTab === 'active' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[340px_minmax(0,1fr)] gap-4 items-stretch">
          <TournamentCard
            participantCount={participantCount}
            joined={tournamentJoined}
            onToggleJoin={onToggleTournament}
          />

          <section
            aria-label="Сетка и расписание турнира"
            className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-6 flex flex-col justify-center items-center text-center"
          >
            <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#d8b454]">
              <Trophy className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
              Таблица лидеров и паринги недоступны
            </h2>
            <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[360px] leading-relaxed">
              Список туров и живая турнирная таблица будут загружаться после подключения серверного
              сервиса турниров.
            </p>
          </section>
        </div>
      ) : (
        <section
          aria-label="Список турниров"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-8 text-center"
        >
          <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#7d8491] mx-auto">
            <Trophy className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
            {activeTab === 'upcoming'
              ? 'Предстоящих турниров пока нет'
              : 'Архив завершённых турниров пуст'}
          </h2>
          <p className="mt-1.5 text-[12.5px] text-[#878e99]">
            Расписание соревнований появится после подключения серверной части.
          </p>
        </section>
      )}
    </div>
  );
};
