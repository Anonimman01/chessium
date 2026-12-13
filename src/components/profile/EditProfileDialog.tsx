import React, {useEffect, useRef, useState} from 'react';
import {Check, X} from 'lucide-react';
import {
  PROFILE_AVATAR_OPTIONS,
  PROFILE_CONSTRAINTS,
  PlayerProfile,
  ProfileValidationErrors,
  applyProfileUpdate,
} from '../../chess';
import {useDialogAccessibility} from '../../hooks';
import {validateCloudProfileUpdate} from '../../lib/supabase/authValidation';
import {Avatar, Button, Input} from '../ui';

export interface EditProfileSaveResult {
  ok: boolean;
  error?: string;
  fieldErrors?: ProfileValidationErrors;
}

export interface EditProfileDialogProps {
  open: boolean;
  profile: PlayerProfile;
  mode?: 'local' | 'cloud';
  onClose: () => void;
  onSave: (
    updated: PlayerProfile
  ) => Promise<EditProfileSaveResult | boolean> | EditProfileSaveResult | boolean;
}

export const EditProfileDialog: React.FC<EditProfileDialogProps> = ({
  open,
  profile,
  mode = 'local',
  onClose,
  onSave,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarUrl(profile.avatarUrl);
    setErrors({});
    setSaveError(null);
    setSaving(false);
  }, [open, profile]);

  useDialogAccessibility({
    open,
    onClose,
    dialogRef,
    initialFocusRef: nameInputRef,
  });

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    let nextProfile: PlayerProfile;

    if (mode === 'cloud') {
      const validation = validateCloudProfileUpdate({
        displayName,
        username,
        bio,
        avatarUrl,
      });
      if (!validation.ok) {
        setErrors(validation.errors);
        return;
      }
      nextProfile = {
        ...profile,
        ...validation.normalized,
        updatedAt: new Date().toISOString(),
      };
    } else {
      const result = applyProfileUpdate(profile, {
        displayName,
        username,
        bio,
        avatarUrl,
      });
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      nextProfile = result.profile;
    }

    setErrors({});
    setSaving(true);
    const rawResult = await onSave(nextProfile);
    setSaving(false);

    const normalized: EditProfileSaveResult =
      typeof rawResult === 'boolean' ? {ok: rawResult} : rawResult;

    if (!normalized.ok) {
      if (normalized.fieldErrors) {
        setErrors(normalized.fieldErrors);
      }
      setSaveError(
        normalized.error ??
          (mode === 'cloud'
            ? 'Не удалось сохранить изменения профиля.'
            : 'Не удалось сохранить профиль: локальное хранилище недоступно или переполнено.')
      );
      return;
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/75 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-profile-title"
        className="w-full max-w-[480px] rounded-card bg-surface border border-border-strong shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle">
          <h2
            id="edit-profile-title"
            className="text-[16px] font-semibold text-text-primary"
          >
            Редактировать профиль
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Закрыть окно редактирования"
            className="touch-target w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-[#222630] transition-colors cursor-pointer focus-ring disabled:opacity-50"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div>
            <p className="mb-2 text-[12.5px] font-medium text-text-secondary">
              Аватар Chessium
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PROFILE_AVATAR_OPTIONS.map((option) => {
                const selected = avatarUrl === option.src;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={saving}
                    aria-pressed={selected}
                    aria-label={`Выбрать аватар ${option.label}`}
                    onClick={() => setAvatarUrl(option.src)}
                    className={`relative flex flex-col items-center gap-1 p-2 rounded-subcard border transition-colors cursor-pointer focus-ring ${
                      selected
                        ? 'bg-accent-surface border-border-accent'
                        : 'bg-sidebar border-border-subtle hover:border-border-strong hover:bg-elevated'
                    }`}
                  >
                    <Avatar src={option.src} name={option.label} size="lg" />
                    <span className="text-[10.5px] text-text-muted truncate w-full text-center">
                      {option.label}
                    </span>
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 w-4 h-4 rounded-full bg-accent text-[#0C0D10] flex items-center justify-center"
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {errors.avatarUrl && (
              <p role="alert" className="mt-1.5 text-[12px] text-[#f08b8b]">
                {errors.avatarUrl}
              </p>
            )}
          </div>

          <Input
            ref={nameInputRef}
            id="profile-display-name-input"
            label="Отображаемое имя"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={PROFILE_CONSTRAINTS.displayNameMax}
            error={errors.displayName}
            disabled={saving}
            placeholder="Например, Alex"
          />

          <Input
            id="profile-username-input"
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={PROFILE_CONSTRAINTS.usernameMax}
            error={errors.username}
            disabled={saving}
            helperText="Латинские буквы, цифры, подчёркивание или дефис"
            placeholder="chessplayer"
          />

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="profile-bio-input"
                className="text-[12.5px] font-medium text-text-secondary"
              >
                Описание профиля
              </label>
              <span className="text-[11.5px] font-mono text-text-muted tabular-nums">
                {bio.length}/{PROFILE_CONSTRAINTS.bioMax}
              </span>
            </div>
            <textarea
              id="profile-bio-input"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={PROFILE_CONSTRAINTS.bioMax}
              rows={3}
              disabled={saving}
              aria-invalid={Boolean(errors.bio) || undefined}
              aria-describedby={errors.bio ? 'profile-bio-error' : undefined}
              placeholder="Коротко о вашем стиле игры или целях..."
              className={`w-full rounded-control bg-surface border px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted transition-colors duration-150 focus:outline-none resize-none disabled:opacity-50 ${
                errors.bio
                  ? 'border-danger focus:border-danger focus:ring-2 focus:ring-danger/25'
                  : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-2 focus:ring-accent/25'
              }`}
            />
            {errors.bio && (
              <p id="profile-bio-error" role="alert" className="mt-1.5 text-[12px] text-[#f08b8b]">
                {errors.bio}
              </p>
            )}
          </div>

          {saveError && (
            <p
              role="alert"
              className="rounded-control bg-danger/10 border border-danger/30 px-3 py-2 text-[12.5px] text-[#f08b8b]"
            >
              {saveError}
            </p>
          )}

          <p className="text-[11.5px] text-text-muted leading-relaxed">
            {mode === 'cloud'
              ? 'Изменения профиля сохраняются в вашем аккаунте Chessium.'
              : 'Изменения сохраняются только локально в этом браузере.'}
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              Отмена
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Сохранить
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
