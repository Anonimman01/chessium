import {useEffect, useMemo, useRef, useState} from 'react';
import {Navigate, Route, Routes, useNavigate} from 'react-router-dom';
import {MobileBottomNav} from './components/MobileBottomNav';
import {MobileMoreMenu} from './components/MobileMoreMenu';
import {Sidebar} from './components/Sidebar';
import {TopBar} from './components/TopBar';
import {PageContainer} from './components/layout';
import {AnalysisPage} from './pages/AnalysisPage';
import {FriendsPage} from './pages/FriendsPage';
import {HomePage} from './pages/HomePage';
import {MessagesPage} from './pages/MessagesPage';
import {PlayPage} from './pages/PlayPage';
import {ProfilePage} from './pages/ProfilePage';
import {PuzzlesPage} from './pages/PuzzlesPage';
import {RatingPage} from './pages/RatingPage';
import {SettingsPage} from './pages/SettingsPage';
import {TournamentsPage} from './pages/TournamentsPage';
import {
  ONLINE_PLAYERS,
  TimeControlId,
  filterOnlinePlayers,
  toggleTournamentParticipation,
} from './utils/dashboardLogic';

export default function App() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [selectedMode, setSelectedMode] = useState<TimeControlId>('bullet');
  const [tournamentJoined, setTournamentJoined] = useState(false);
  const [participantCount, setParticipantCount] = useState(1246);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [tabletSidebarExpanded, setTabletSidebarExpanded] = useState(false);
  const [isDesktopWidth, setIsDesktopWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const shellRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const filteredOnlinePlayers = useMemo(
    () => filterOnlinePlayers(ONLINE_PLAYERS, searchQuery),
    [searchQuery]
  );

  const handleToggleTournament = () => {
    const next = toggleTournamentParticipation(tournamentJoined, 1246);
    setTournamentJoined(next.joined);
    setParticipantCount(next.count);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const handleChange = () => {
      setIsDesktopWidth(mediaQuery.matches);
      if (mediaQuery.matches) {
        setTabletSidebarExpanded(false);
      }
    };
    handleChange();
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const el = shellRef.current as (HTMLDivElement & {inert: boolean}) | null;
    if (el) {
      el.inert = mobileMoreOpen;
    }
  }, [mobileMoreOpen]);

  const sidebarCompact = !isDesktopWidth && !tabletSidebarExpanded;

  return (
    <div className="min-h-screen bg-canvas text-text-primary flex overflow-x-hidden">
      {/* Main App Shell (inert when Mobile More Menu is open) */}
      <div ref={shellRef} className="flex flex-1 min-w-0">
        {/* Desktop & Tablet Sidebar */}
        <div className="hidden md:flex md:sticky md:top-0 md:h-screen shrink-0">
          <Sidebar
            compact={sidebarCompact}
            onToggleCompact={
              !isDesktopWidth ? () => setTabletSidebarExpanded((prev) => !prev) : undefined
            }
            onSearchShortcut={() => {
              const input = document.getElementById('player-search-input') as HTMLInputElement | null;
              input?.focus();
            }}
            onLogoutClick={() => navigate('/settings')}
          />
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            hasUnreadNotifications={hasUnreadNotifications}
            onNotificationsClick={() => setHasUnreadNotifications((prev) => !prev)}
            onProfileClick={() => navigate('/settings')}
            onNavigate={(path) => navigate(path)}
          />

          <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-8">
            <PageContainer>
              <Routes>
                <Route
                  path="/"
                  element={
                    <HomePage
                      activeSlideIndex={activeSlideIndex}
                      onSelectSlide={setActiveSlideIndex}
                      selectedMode={selectedMode}
                      onSelectMode={setSelectedMode}
                      filteredOnlinePlayers={filteredOnlinePlayers}
                      searchQuery={searchQuery}
                      onClearSearch={() => setSearchQuery('')}
                      participantCount={participantCount}
                      tournamentJoined={tournamentJoined}
                      onToggleTournament={handleToggleTournament}
                    />
                  }
                />
                <Route path="/play" element={<PlayPage />} />
                <Route path="/puzzles" element={<PuzzlesPage />} />
                <Route path="/tournaments" element={<TournamentsPage />} />
                <Route path="/rating" element={<RatingPage />} />
                <Route path="/analysis" element={<AnalysisPage />} />
                <Route
                  path="/friends"
                  element={
                    <FriendsPage
                      players={filteredOnlinePlayers}
                      searchQuery={searchQuery}
                      onClearSearch={() => setSearchQuery('')}
                    />
                  }
                />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </PageContainer>
          </main>
        </div>

        {/* Dedicated Mobile Bottom Navigation */}
        <MobileBottomNav
          isMoreOpen={mobileMoreOpen}
          onOpenMore={() => setMobileMoreOpen(true)}
          moreButtonRef={moreButtonRef}
        />
      </div>

      {/* Accessible Mobile More Menu */}
      <MobileMoreMenu
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        onLogoutClick={() => navigate('/settings')}
        returnFocusRef={moreButtonRef}
      />
    </div>
  );
}
