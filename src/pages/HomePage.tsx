import React from 'react';
import {useNavigate} from 'react-router-dom';
import {AnalyzeBannerCard} from '../components/AnalyzeBannerCard';
import {HeroBanner} from '../components/HeroBanner';
import {OnlinePlayersCard} from '../components/OnlinePlayersCard';
import {QuickStartCard} from '../components/QuickStartCard';
import {RatingCard} from '../components/RatingCard';
import {RecentGamesCard, RecentGameNavigationTarget} from '../components/RecentGamesCard';
import {TournamentCard} from '../components/TournamentCard';
import {
  HERO_SLIDES,
  HeroActionTarget,
  OnlinePlayer,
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
}

export const HomePage: React.FC<HomePageProps> = ({
  activeSlideIndex,
  onSelectSlide,
  selectedMode,
  onSelectMode,
  filteredOnlinePlayers,
  searchQuery,
  onClearSearch,
}) => {
  const navigate = useNavigate();

  const handleHeroAction = (target: HeroActionTarget) => {
    if (target === 'play') {
      navigate(`/play?mode=${selectedMode}`);
      return;
    }
    navigate(`/${target}`);
  };

  const handleSelectRecentTarget = (target: RecentGameNavigationTarget) => {
    if (target.kind === 'saved') {
      navigate(`/analysis?saved=${encodeURIComponent(target.savedId)}`);
      return;
    }
    if (target.kind === 'rated') {
      navigate(`/rating?pool=${encodeURIComponent(target.pool)}`);
      return;
    }
    navigate('/analysis');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)_300px] gap-3 sm:gap-4 items-stretch">
      {/* Row 1 Left+Center: Hero Banner */}
      <div className="order-1 md:order-none md:col-span-2 xl:col-span-2 xl:row-start-1 min-w-0">
        <HeroBanner
          slides={HERO_SLIDES}
          activeSlideIndex={activeSlideIndex}
          onSelectSlide={onSelectSlide}
          onAction={handleHeroAction}
        />
      </div>

      {/* Row 1+2 Right Column: Online Players + Local Tournaments */}
      <div className="order-4 md:order-none md:col-span-2 md:grid md:grid-cols-2 md:gap-4 xl:col-span-1 xl:col-start-3 xl:row-start-1 xl:row-span-2 xl:flex xl:flex-col flex flex-col gap-3 sm:gap-4 min-w-0">
        <OnlinePlayersCard
          players={filteredOnlinePlayers}
          searchQuery={searchQuery}
          onClearSearch={onClearSearch}
          onAllPlayersClick={() => navigate('/friends')}
          onSelectPlayer={(player) =>
            navigate(`/player/${encodeURIComponent(player.id)}`, {
              state: {
                opponentId: player.id,
                opponentName: player.name,
                username: player.username,
                avatarUrl: player.avatarUrl,
              },
            })
          }
          onChallengePlayer={(player) =>
            navigate(
              `/play?challengeTo=${encodeURIComponent(player.id)}&challengeName=${encodeURIComponent(player.name)}&mode=${encodeURIComponent(selectedMode)}`
            )
          }
          onWatchPlayer={(player) =>
            navigate(`/play?watchUser=${encodeURIComponent(player.id)}`)
          }
        />
        <TournamentCard onOpenTournaments={() => navigate('/tournaments')} />
      </div>

      {/* Row 2 Left: Quick Start */}
      <div className="order-2 md:order-none md:col-span-2 lg:col-span-1 xl:col-start-1 xl:row-start-2 flex min-w-0">
        <QuickStartCard
          selectedMode={selectedMode}
          onSelectMode={onSelectMode}
          onAllModesClick={() => navigate(`/play?mode=${selectedMode}`)}
        />
      </div>

      {/* Row 2 Center: Your Rating */}
      <div className="order-3 md:order-none md:col-span-2 lg:col-span-1 xl:col-start-2 xl:row-start-2 flex min-w-0">
        <RatingCard onAllRatingsClick={() => navigate('/rating')} />
      </div>

      {/* Row 3 Left: Recent Games */}
      <div className="order-5 md:order-none md:col-span-2 xl:col-span-1 xl:col-start-1 xl:row-start-3 min-w-0">
        <RecentGamesCard onSelectTarget={handleSelectRecentTarget} />
      </div>

      {/* Row 3 Center+Right: Analyze Your Games */}
      <div className="order-6 md:order-none md:col-span-2 xl:col-start-2 xl:col-span-2 xl:row-start-3 min-w-0">
        <AnalyzeBannerCard onAnalyzeClick={() => navigate('/analysis')} />
      </div>
    </div>
  );
};
