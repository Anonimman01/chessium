import {useEffect, useMemo, useRef, useState} from 'react';
import {Route, Routes, useLocation, useNavigate} from 'react-router-dom';
import {TOURNAMENTS_UPDATED_EVENT, Tournament} from './chess';
import {MobileBottomNav} from './components/MobileBottomNav';
import {MobileMoreMenu} from './components/MobileMoreMenu';
import {Sidebar} from './components/Sidebar';
import {TopBar} from './components/TopBar';
import {PageContainer} from './components/layout';
import {NotificationToastHost} from './components/notifications/NotificationToastHost';
import {OfflineIndicator} from './components/pwa';
import {AdminCrmPage} from './pages/AdminCrmPage';
import {AnalysisPage} from './pages/AnalysisPage';
import {FriendsPage} from './pages/FriendsPage';
import {HomePage} from './pages/HomePage';
import {LearnPage} from './pages/LearnPage';
import {MessagesPage} from './pages/MessagesPage';
import {NotFoundPage} from './pages/NotFoundPage';
import {PlayPage} from './pages/PlayPage';
import {PlayerProfilePage} from './pages/PlayerProfilePage';
import {PrivacyPage} from './pages/PrivacyPage';
import {ProfilePage} from './pages/ProfilePage';
import {PuzzlesPage} from './pages/PuzzlesPage';
import {RatingPage} from './pages/RatingPage';
import {SettingsPage} from './pages/SettingsPage';
import {TermsPage} from './pages/TermsPage';
import {TournamentsPage} from './pages/TournamentsPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/auth';
import {useAuth} from './contexts/AuthContext';
import {
  useOnlinePlayers,
  usePlayerProfile,
  usePresenceHeartbeat,
  useUiPreferences,
} from './hooks';
import {fetchSharedTournaments} from './lib/supabase/adminService';
import {
  sendRealtimeChallengeDeclined,
  subscribeUserAlerts,
} from './lib/supabase/challengeService';
import {supabase} from './lib/supabase/client';
import {
  TimeControlId,
  filterOnlinePlayers,
} from './utils/dashboardLogic';
import {
  ChessiumNotificationItem,
  detectTournamentNotificationEvents,
  loadSeenTournamentEventKeys,
  markAllNotificationsRead,
  pushNotificationItem,
  saveSeenTournamentEventKeys,
  subscribeNotificationFeed,
} from './utils/notificationCenter';
import {showBackgroundChessNotification} from './utils/pushNotifications';
import {applyRouteSeo} from './utils/routeSeo';

export default function App() {
  const navigate = useNavigate();
  const {pathname} = useLocation();
  const {authStatus, user, isConfigured, signOut} = useAuth();
  const ownProfile = usePlayerProfile();
  const {uiPrefs} = useUiPreferences();
  usePresenceHeartbeat();
  const liveOnlinePlayers = useOnlinePlayers(user?.id);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadFeedCount, setUnreadFeedCount] = useState(0);
  const [seenFallbackNotice, setSeenFallbackNotice] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('chessium.notifications_seen.v1') === '1';
    } catch {
      return false;
    }
  });
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [selectedMode, setSelectedMode] = useState<TimeControlId>('bullet');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [tabletSidebarExpanded, setTabletSidebarExpanded] = useState(false);
  const [isDesktopWidth, setIsDesktopWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const shellRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const prevTournamentsMapRef = useRef<Map<string, Tournament>>(new Map());
  const uiPrefsRef = useRef(uiPrefs);
  uiPrefsRef.current = uiPrefs;

  const filteredOnlinePlayers = useMemo(
    () => filterOnlinePlayers(liveOnlinePlayers, searchQuery),
    [liveOnlinePlayers, searchQuery]
  );

  useEffect(() => {
    return subscribeNotificationFeed((items) => {
      setUnreadFeedCount(items.filter((item) => !item.read).length);
    });
  }, []);

  // Subscribe to real-time incoming game challenges & declines
  useEffect(() => {
    if (authStatus !== 'authenticated' || !user || !isConfigured || !supabase) {
      return;
    }

    return subscribeUserAlerts(supabase, user.id, {
      onGameChallenge: (challenge) => {
        if (!uiPrefsRef.current.notifyGames) return;
        const item = pushNotificationItem(
          {
            id: challenge.id,
            kind: 'challenge',
            title: `Вызов на партию от ${challenge.challengerName}`,
            body: `Контроль: ${challenge.timeLabel}. Комната #${challenge.roomId}`,
            createdAt: challenge.createdAt,
            actionUrl: `/play?room=${encodeURIComponent(challenge.roomId)}`,
            actionLabel: 'Принять вызов',
            challenge,
          },
          {showToast: true, autoDismissMs: 25_000}
        );

        if (typeof document !== 'undefined' && document.hidden) {
          void showBackgroundChessNotification({
            title: item.title,
            body: item.body,
            url: item.actionUrl,
            tag: `chessium-challenge-${challenge.roomId}`,
          });
        }
      },
      onChallengeDeclined: ({roomId, declinerName}) => {
        if (!uiPrefsRef.current.notifyGames) return;
        pushNotificationItem(
          {
            id: `chg-declined-${roomId}-${Date.now()}`,
            kind: 'system',
            title: 'Вызов отклонён',
            body: `${declinerName} сейчас не может принять вызов в комнату #${roomId}.`,
            createdAt: new Date().toISOString(),
          },
          {showToast: true, autoDismissMs: 6500}
        );
      },
    });
  }, [authStatus, user, isConfigured]);

  // Watch shared tournaments for new pairings and final tournament results
  useEffect(() => {
    if (authStatus !== 'authenticated' || !user || !isConfigured || !supabase) {
      prevTournamentsMapRef.current = new Map();
      return;
    }

    const client = supabase;
    const userId = user.id;
    let disposed = false;

    const checkTournaments = async () => {
      if (disposed) return;
      const res = await fetchSharedTournaments(client);
      if (disposed || !res.ok) return;

      const seenKeys = loadSeenTournamentEventKeys(userId);
      const detected = detectTournamentNotificationEvents({
        prevById: prevTournamentsMapRef.current,
        nextTournaments: res.data,
        currentUserId: userId,
        seenKeys,
      });

      const nextMap = new Map<string, Tournament>();
      for (const item of res.data) {
        nextMap.set(item.id, item);
      }
      prevTournamentsMapRef.current = nextMap;

      if (detected.length > 0) {
        for (const evt of detected) {
          seenKeys.add(evt.eventKey);
        }
        saveSeenTournamentEventKeys(userId, seenKeys);

        if (uiPrefsRef.current.notifyTournaments) {
          for (const evt of detected) {
            pushNotificationItem(evt.notification, {
              showToast: true,
              autoDismissMs: 12_000,
            });
            if (typeof document !== 'undefined' && document.hidden) {
              void showBackgroundChessNotification({
                title: evt.notification.title,
                body: evt.notification.body,
                url: evt.notification.actionUrl,
                tag: evt.notification.id,
              });
            }
          }
        }
      }
    };

    void checkTournaments();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkTournaments();
      }
    }, 15_000);

    const handleTournamentEvent = () => {
      void checkTournaments();
    };
    window.addEventListener(TOURNAMENTS_UPDATED_EVENT, handleTournamentEvent);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener(TOURNAMENTS_UPDATED_EVENT, handleTournamentEvent);
    };
  }, [authStatus, user, isConfigured]);

  // Sync desktop breakpoint and collapse tablet expansion when crossing lg
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const tabletOrDesktopQuery = window.matchMedia('(min-width: 768px)');

    const handleDesktopChange = () => {
      setIsDesktopWidth(desktopQuery.matches);
      if (desktopQuery.matches) {
        setTabletSidebarExpanded(false);
      }
    };

    const handleTabletOrDesktopChange = () => {
      if (tabletOrDesktopQuery.matches) {
        setMobileMoreOpen(false);
      }
    };

    handleDesktopChange();
    handleTabletOrDesktopChange();

    desktopQuery.addEventListener('change', handleDesktopChange);
    tabletOrDesktopQuery.addEventListener('change', handleTabletOrDesktopChange);
    return () => {
      desktopQuery.removeEventListener('change', handleDesktopChange);
      tabletOrDesktopQuery.removeEventListener('change', handleTabletOrDesktopChange);
    };
  }, []);

  // Sync route SEO metadata, scroll to top, and close mobile/tablet navigation overlays on route changes
  useEffect(() => {
    applyRouteSeo(pathname);
    setMobileMoreOpen(false);
    setTabletSidebarExpanded(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [pathname]);

  // Collapse expanded tablet sidebar on Escape
  useEffect(() => {
    if (isDesktopWidth || !tabletSidebarExpanded) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTabletSidebarExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDesktopWidth, tabletSidebarExpanded]);

  useEffect(() => {
    const el = shellRef.current as (HTMLDivElement & {inert: boolean}) | null;
    if (el) {
      el.inert = mobileMoreOpen;
    }
  }, [mobileMoreOpen]);

  // Handle push notification click deep links posted by the Service Worker
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {type?: string; url?: string} | null;
      if (data?.type === 'CHESSIUM_NOTIFICATION_CLICK' && typeof data.url === 'string') {
        const target = data.url.trim();
        if (target.startsWith('/') && !target.startsWith('//')) {
          navigate(target);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [navigate]);

  const handleDeclineChallenge = (item: ChessiumNotificationItem) => {
    if (!item.challenge || !isConfigured || !supabase) return;
    const declinerName =
      ownProfile?.displayName ||
      ownProfile?.username ||
      user?.email?.split('@')[0] ||
      'Соперник';
    void sendRealtimeChallengeDeclined(supabase, {
      challengerId: item.challenge.challengerId,
      roomId: item.challenge.roomId,
      declinerName,
    });
  };

  const sidebarCompact = !isDesktopWidth && !tabletSidebarExpanded;
  const hasUnreadNotifications = unreadFeedCount > 0 || !seenFallbackNotice;

  return (
    <div className="min-h-screen bg-canvas text-text-primary flex overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3.5 focus:py-2 focus:rounded-control focus:bg-accent focus:text-[#0C0D10] focus:text-[13px] focus:font-semibold focus:shadow-lg"
      >
        Перейти к основному содержимому
      </a>

      {/* Main App Shell (inert when Mobile More Menu is open) */}
      <div ref={shellRef} className="flex flex-1 min-w-0">
        {/* Desktop & Tablet Sidebar */}
        <div className="hidden md:flex md:sticky md:top-0 md:h-screen shrink-0">
          <Sidebar
            compact={sidebarCompact}
            onToggleCompact={
              !isDesktopWidth ? () => setTabletSidebarExpanded((prev) => !prev) : undefined
            }
            onNavigate={
              !isDesktopWidth && tabletSidebarExpanded
                ? () => setTabletSidebarExpanded(false)
                : undefined
            }
            onSearchShortcut={() => {
              const input = document.getElementById('player-search-input') as HTMLInputElement | null;
              input?.focus();
            }}
            onLogoutClick={() => {
              if (authStatus === 'authenticated') {
                void signOut();
              } else {
                navigate('/register');
              }
            }}
          />
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            hasUnreadNotifications={hasUnreadNotifications}
            onMarkNotificationsRead={() => {
              markAllNotificationsRead();
              setSeenFallbackNotice(true);
              try {
                window.localStorage.setItem('chessium.notifications_seen.v1', '1');
              } catch {
                // ignore storage errors
              }
            }}
            onProfileClick={() => navigate('/profile')}
            onNavigate={(path) => navigate(path)}
          />

          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 px-2 sm:px-6 lg:px-8 pt-2.5 sm:pt-5 pb-[calc(68px+env(safe-area-inset-bottom))] md:pb-8 focus:outline-none"
          >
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
                    />
                  }
                />
                <Route path="/play" element={<PlayPage />} />
                <Route path="/learn" element={<LearnPage />} />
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
                <Route path="/profile/:identifier" element={<PlayerProfilePage />} />
                <Route path="/player" element={<PlayerProfilePage />} />
                <Route path="/player/:identifier" element={<PlayerProfilePage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/admin" element={<AdminCrmPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="*" element={<NotFoundPage />} />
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
        onLogoutClick={() => {
          if (authStatus === 'authenticated') {
            void signOut();
          } else {
            navigate('/register');
          }
        }}
        returnFocusRef={moreButtonRef}
      />

      <NotificationToastHost
        onNavigate={(url) => {
          if (url.startsWith('/') && !url.startsWith('//')) {
            navigate(url);
          }
        }}
        onDeclineChallenge={handleDeclineChallenge}
      />

      <OfflineIndicator />
    </div>
  );
}

