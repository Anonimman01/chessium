import React, {useState} from 'react';
import {BarChart3} from 'lucide-react';
import {RatingCard} from '../components/RatingCard';
import {TimeControlCategory} from '../chess';

const RATING_CATEGORIES: Array<{id: TimeControlCategory; label: string; note: string}> = [
  {id: 'rapid', label: 'Rapid', note: 'Демонстрационный профиль (1287)'},
  {id: 'blitz', label: 'Blitz', note: 'Статистика пока не собрана'},
  {id: 'bullet', label: 'Bullet', note: 'Статистика пока не собрана'},
  {id: 'classical', label: 'Classical', note: 'Статистика пока не собрана'},
];

export const RatingPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<TimeControlCategory>('rapid');

  const activeCategory =
    RATING_CATEGORIES.find((c) => c.id === selectedCategory) ?? RATING_CATEGORIES[0];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">Рейтинг</h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Статистика по категориям контроля времени и глобальная таблица лидеров.
        </p>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {RATING_CATEGORIES.map((category) => {
          const isActive = selectedCategory === category.id;
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => setSelectedCategory(category.id)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#18221a] border-[#2d4831] text-[#f3f4f6]'
                  : 'bg-[#14161b] border-[#21242c] text-[#9ca3af] hover:text-[#f3f4f6]'
              }`}
            >
              {category.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-4 items-stretch">
        {selectedCategory === 'rapid' ? (
          <RatingCard onAllRatingsClick={() => {}} />
        ) : (
          <section
            aria-label={`Рейтинг ${activeCategory.label}`}
            className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-6 flex flex-col justify-center items-center text-center min-h-[220px]"
          >
            <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#7d8491]">
              <BarChart3 className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="mt-3 text-[15px] font-semibold text-[#f3f4f6]">
              {activeCategory.label}
            </div>
            <p className="mt-1 text-[12.5px] text-[#878e99]">{activeCategory.note}</p>
          </section>
        )}

        <section
          aria-label="Глобальный рейтинг игроков"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-6 flex flex-col justify-center items-center text-center min-h-[220px]"
        >
          <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#7d8491]">
            <BarChart3 className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
            Глобальная таблица лидеров пока пуста
          </h2>
          <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[360px] leading-relaxed">
            Рейтинговые списки всех игроков и история пересчётов Elo/Glicko-2 появятся после
            подключения базы данных и сервера партий.
          </p>
        </section>
      </div>
    </div>
  );
};
