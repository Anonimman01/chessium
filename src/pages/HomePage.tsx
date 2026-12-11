import React from 'react';
import {useNavigate} from 'react-router-dom';
import {AnalyzeBannerCard} from '../components/AnalyzeBannerCard';
import {HeroBanner} from '../components/HeroBanner';
import {OnlinePlayersCard} from '../components/OnlinePlayersCard';
import {QuickStartCard} from '../components/QuickStartCard';
import {RatingCard} from '../components/RatingCard';
import {RecentGamesCard} from '../components/RecentGamesCard';
import {TournamentCard} from '../components/TournamentCard';
import {
  HERO_SLIDES,
  OnlinePlayer,
  RecentGame,
  TimeControlId,
} from '../utils/dashboardLogic';

interface HomePageProps {
  activeSlideIndex: number;
  onSelectSlide: (index: number) => void;
  selectedMode: TimeControlId;
  onSelectMode: (mode: TimeControlId) => void;
  filteredOnlinePlayers: OnlinePlayer[];
  searchQuery: string;
  onClearSearch: () => void;
  participantCount: number;
  tournamentJoined: boolean;
  onToggleTournament: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  activeSlideIndex,
  onSelectSlide,
  selectedMode,
  onSelectMode,
  filteredOnlinePlayers,
  searchQuery,
  onClearSearch,
  participantCount,
  tournamentJoined,
  onToggleTournament,
}) => {
  const navigate = useNavigate();

  const handleSelectGame = (game: RecentGame) => {
    navigate(`/analysis?game=${encodeURIComponent(game.id)}`);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)_300px] gap-4 items-stretch">
      {/* Row 1 Left+Center: Hero Banner */}
      <div className="md:col-span-2 xl:col-span-2 xl:row-start-1 min-w-0">
        <HeroBanner
          slides={HERO_SLIDES}
          activeSlideIndex={activeSlideIndex}
          onSelectSlide={onSelectSlide}
          onStartGame={() => navigate(`/play?mode=${selectedMode}`)}
          onTrainClick={() => navigate('/puzzles')}
        />
      </div>

      {/* Row 1+2 Right Column: Online Players + Weekly Tournament */}
      <div className="md:col-span-2 md:grid md:grid-cols-2 md:gap-4 xl:col-span-1 xl:col-start-3 xl:row-start-1 xl:row-span-2 xl:flex xl:flex-col flex flex-col gap-4 min-w-0">
        <OnlinePlayersCard
          players={filteredOnlinePlayers}
          totalOnlineCount={842}
          searchQuery={searchQuery}
          onClearSearch={onClearSearch}
          onAllPlayersClick={() => navigate('/friends')}
          onSelectPlayer={() => navigate('/friends')}
        />
        <TournamentCard
          participantCount={participantCount}
          joined={tournamentJoined}
          onToggleJoin={onToggleTournament}
        />
      </div>

      {/* Row 2 Left: Quick Start */}
      <div className="md:col-span-2 lg:col-span-1 xl:col-start-1 xl:row-start-2 flex min-w-0">
        <QuickStartCard
          selectedMode={selectedMode}
          onSelectMode={onSelectMode}
          onAllModesClick={() => navigate('/play')}
        />
      </div>

      {/* Row 2 Center: Your Rating */}
      <div className="md:col-span-2 lg:col-span-1 xl:col-start-2 xl:row-start-2 flex min-w-0">
        <RatingCard onAllRatingsClick={() => navigate('/rating')} />
      </div>

      {/* Row 3 Left: Recent Games */}
      <div className="md:col-span-2 xl:col-span-1 xl:col-start-1 xl:row-start-3 min-w-0">
        <RecentGamesCard onSelectGame={handleSelectGame} />
      </div>

      {/* Row 3 Center+Right: Analyze Your Games */}
      <div className="md:col-span-2 xl:col-start-2 xl:col-span-2 xl:row-start-3 min-w-0">
        <AnalyzeBannerCard onAnalyzeClick={() => navigate('/analysis')} />
      </div>
    </div>
  );
};
