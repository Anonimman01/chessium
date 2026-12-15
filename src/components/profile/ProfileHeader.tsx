import React from 'react';
import {Calendar, Pencil, ShieldCheck, Trophy} from 'lucide-react';
import {PlayerProfile, ProfileRatingPoolOverview} from '../../chess';
import {Avatar, Badge, Button, Card} from '../ui';

export interface ProfileHeaderProps {
  profile: PlayerProfile;
  isAuthenticated?: boolean;
  primaryRating?: ProfileRatingPoolOverview | null;
  onEditClick: () => void;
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

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  profile,
  isAuthenticated = false,
  primaryRating = null,
  onEditClick,
}) => {
  const formattedRegistered = profile.registeredAt
    ? formatRegistrationDate(profile.registeredAt)
    : null;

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
          isOnline={isAuthenticated}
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
              variant={isAuthenticated ? 'success' : 'default'}
              size="sm"
              icon={<ShieldCheck className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
            >
              {isAuthenticated ? 'Аккаунт Chessium' : 'Локальный профиль'}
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
    </Card>
  );
};
