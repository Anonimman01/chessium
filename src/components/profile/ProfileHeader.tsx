import React from 'react';
import {Calendar, Pencil, ShieldCheck, Trophy} from 'lucide-react';
import {PlayerProfile, ProfileRatingPoolOverview} from '../../chess';
import {Avatar, Badge, Button, Card} from '../ui';

export interface ProfileHeaderProps {
  profile: PlayerProfile;
  isAuthenticated?: boolean;
  isOwnProfile?: boolean;
  badgeLabel?: string;
  isOnline?: boolean;
  lastSeenAt?: string | null;
  primaryRating?: ProfileRatingPoolOverview | null;
  onEditClick?: () => void;
  customActions?: React.ReactNode;
}

function formatRegistrationDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatLastSeen(iso: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const diffMin = Math.floor((Date.now() - ms) / 60_000);
  if (diffMin < 5) return 'В сети недавно';
  if (diffMin < 60) return `Был(а) ${diffMin} мин. назад`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Был(а) ${diffHours} ч. назад`;
  return `Был(а) ${formatRegistrationDate(iso) ?? 'недавно'}`;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  profile,
  isAuthenticated = false,
  isOwnProfile = true,
  badgeLabel,
  isOnline,
  lastSeenAt = null,
  primaryRating = null,
  onEditClick,
  customActions,
}) => {
  const formattedRegistered = profile.registeredAt
    ? formatRegistrationDate(profile.registeredAt)
    : null;
  const lastSeenLabel = lastSeenAt ? formatLastSeen(lastSeenAt) : null;
  const onlineDot =
    typeof isOnline === 'boolean' ? isOnline : isOwnProfile ? isAuthenticated : false;
  const resolvedBadge =
    badgeLabel ??
    (isOwnProfile
      ? isAuthenticated
        ? 'Аккаунт Chessium'
        : 'Локальный профиль'
      : 'Профиль игрока');

  return (
    <Card
      as="section"
      aria-label="Основная информация профиля"
      padding="lg"
      className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5 sm:gap-4 p-4 sm:p-6"
    >
      <div className="flex items-start gap-3 sm:gap-4 min-w-0">
        <Avatar
          src={profile.avatarUrl}
          name={profile.displayName}
          size="xl"
          isOnline={onlineDot}
          className="w-[56px] h-[56px] sm:w-[72px] sm:h-[72px]"
        />

        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              data-testid="profile-display-name"
              className="text-[18px] sm:text-[22px] font-semibold tracking-tight text-text-primary leading-tight break-words"
            >
              {profile.displayName}
            </h2>
            <Badge
              variant={isAuthenticated || !isOwnProfile ? 'success' : 'default'}
              size="sm"
              icon={<ShieldCheck className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
            >
              {resolvedBadge}
            </Badge>
            {primaryRating && primaryRating.hasRating && primaryRating.currentRating !== null && (
              <Badge
                variant="warning"
                size="sm"
                icon={<Trophy className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
              >
                <span className="font-mono tabular-nums">
                  {primaryRating.currentRating} Elo · {primaryRating.label}
                </span>
              </Badge>
            )}
          </div>

          <p
            data-testid="profile-username"
            className="text-[13px] font-mono text-text-muted"
          >
            @{profile.username}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-muted">
            <span>Игрок Chessium</span>
            {formattedRegistered && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>На Chessium с {formattedRegistered}</span>
              </span>
            )}
            {!isOwnProfile && lastSeenLabel && (
              <span>· {lastSeenLabel}</span>
            )}
          </div>

          {profile.bio && (
            <p
              data-testid="profile-bio"
              className="pt-1 text-[13.5px] text-text-secondary leading-relaxed max-w-[60ch] whitespace-pre-line break-words"
            >
              {profile.bio}
            </p>
          )}
        </div>
      </div>

      {customActions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pt-0.5">
          {customActions}
        </div>
      ) : isOwnProfile && onEditClick ? (
        <div className="shrink-0 sm:pt-0.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={onEditClick}
            leftIcon={<Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Редактировать профиль
          </Button>
        </div>
      ) : null}
    </Card>
  );
};
