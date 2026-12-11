import {useEffect, useMemo, useState} from 'react';
import {Menu} from 'lucide-react';
import {Navigate, Route, Routes, useNavigate} from 'react-router-dom';
import {MobileBottomNav} from './components/MobileBottomNav';
import {Sidebar} from './components/Sidebar';
import {TopBar} from './components/TopBar';
import {AnalysisPage} from './pages/AnalysisPage';
import {FriendsPage} from './pages/FriendsPage';
import {HomePage} from './pages/HomePage';
import {MessagesPage} from './pages/MessagesPage';
import {PlayPage} from './pages/PlayPage';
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen bg-[#0c0d10] text-[#f1f3f5] flex overflow-x-hidden">
      {/* Desktop & Tablet Sidebar */}
      <div className="hidden md:flex md:sticky md:top-0 md:h-screen shrink-0">
        <Sidebar onLogoutClick={() => navigate('/settings')} />
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Меню навигации"
        >
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">
            <Sidebar
              onNavigate={() => setMobileMenuOpen(false)}
              onLogoutClick={() => navigate('/settings')}
            />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar with Mobile Menu Trigger */}
        <div className="flex items-center md:block border-b border-[#1a1d24]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Открыть меню"
            className="md:hidden ml-3 w-9 h-9 rounded-lg flex items-center justify-center text-[#9ca3af] hover:text-[#f1f3f5] hover:bg-[#171a20] shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <div className="flex-1 min-w-0">
            <TopBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              hasUnreadNotifications={hasUnreadNotifications}
              onNotificationsClick={() => setHasUnreadNotifications((prev) => !prev)}
              onProfileClick={() => navigate('/settings')}
            />
          </div>
        </div>

        {/* Routed Viewport */}
        <main className="flex-1 px-3.5 sm:px-6 pt-4 pb-[76px] md:pb-6">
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
            <Route
              path="/tournaments"
              element={
                <TournamentsPage
                  participantCount={participantCount}
                  tournamentJoined={tournamentJoined}
                  onToggleTournament={handleToggleTournament}
                />
              }
            />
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
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      {/* Dedicated Mobile Bottom Navigation */}
      <MobileBottomNav onOpenMenu={() => setMobileMenuOpen(true)} />
    </div>
  );
}
