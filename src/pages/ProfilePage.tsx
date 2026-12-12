import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {
  PROFILE_STORAGE_KEY,
  PROFILE_UPDATED_EVENT,
  PUZZLE_STATS_STORAGE_KEY,
  PlayerProfile,
  ProfileStatsScope,
  PuzzleStats,
  RATING_STORAGE_KEY,
  RatingStoreState,
  buildProfileRatingOverview,
  buildProfileStatsSummary,
  getRecentRatedGames,
  loadPlayerProfile,
  loadPuzzleStats,
  loadRatingStore,
  savePlayerProfile,
} from '../chess';
import {PageHeader} from '../components/layout';
import {
  EditProfileDialog,
  ProfileAchievements,
  ProfileHeader,
  ProfileRatingSection,
  ProfileRecentGames,
  ProfileStatsSection,
} from '../components/profile';

export const ProfilePage: React.FC = () => {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [ratingStore, setRatingStore] = useState<RatingStoreState>(() =>
    loadRatingStore()
  );
  const [puzzleStats, setPuzzleStats] = useState<PuzzleStats>(() =>
    loadPuzzleStats()
  );
  const [statsScope, setStatsScope] = useState<ProfileStatsScope>('all');
  const [editOpen, setEditOpen] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === PROFILE_STORAGE_KEY || e.key === null) {
        setProfile(loadPlayerProfile());
      }
      if (e.key === RATING_STORAGE_KEY || e.key === null) {
        setRatingStore(loadRatingStore());
      }
      if (e.key === PUZZLE_STATS_STORAGE_KEY || e.key === null) {
        setPuzzleStats(loadPuzzleStats());
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = window.setTimeout(() => setSaveNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveNotice]);

  const ratingOverview = useMemo(
    () => buildProfileRatingOverview(ratingStore),
    [ratingStore]
  );

  const statsSummary = useMemo(
    () => buildProfileStatsSummary(ratingStore, statsScope),
    [ratingStore, statsScope]
  );

  const recentGames = useMemo(
    () => getRecentRatedGames(ratingStore, 10),
    [ratingStore]
  );

  const handleSaveProfile = (updated: PlayerProfile): boolean => {
    const ok = savePlayerProfile(updated);
    if (!ok) return false;
    setProfile(updated);
    setSaveNotice('Профиль сохранён локально');
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    return true;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Профиль игрока"
        description="Локальный профиль Chessium, рейтинги по категориям и доступная история партий."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Профиль'}]}
      />

      {saveNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>{saveNotice}</span>
        </div>
      )}

      <ProfileHeader profile={profile} onEditClick={() => setEditOpen(true)} />

      <ProfileRatingSection ratings={ratingOverview} />

      <ProfileStatsSection
        scope={statsScope}
        onScopeChange={setStatsScope}
        stats={statsSummary}
        puzzleStats={puzzleStats}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] gap-4 items-start">
        <ProfileRecentGames games={recentGames} />
        <ProfileAchievements />
      </div>

      <EditProfileDialog
        open={editOpen}
        profile={profile}
        onClose={() => setEditOpen(false)}
        onSave={handleSaveProfile}
      />
    </div>
  );
};
