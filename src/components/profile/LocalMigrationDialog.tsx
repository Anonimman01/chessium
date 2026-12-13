import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  CloudUpload,
  Puzzle,
  RefreshCw,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {useAuth} from '../../contexts/AuthContext';
import {useDialogAccessibility} from '../../hooks';
import {supabase} from '../../lib/supabase/client';
import type {ProfileRow} from '../../lib/supabase/database.types';
import {
  type MigrationResult,
  detectMigratableLocalData,
  dismissMigrationForAccount,
  runLocalToCloudMigration,
} from '../../lib/supabase/migrationService';
import {Button} from '../ui';

export interface LocalMigrationDialogProps {
  open: boolean;
  userId: string;
  cloudProfile: ProfileRow;
  onClose: () => void;
  onCompleted?: (result: MigrationResult) => void;
  onDismissed?: () => void;
}

export const LocalMigrationDialog: React.FC<LocalMigrationDialogProps> = ({
  open,
  userId,
  cloudProfile,
  onClose,
  onCompleted,
  onDismissed,
}) => {
  const {refreshProfile} = useAuth();
  const dialogRef = useRef<HTMLDivElement>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);

  const snapshot = useMemo(
    () => (open ? detectMigratableLocalData() : detectMigratableLocalData()),
    [open]
  );

  const [applyLocalProfile, setApplyLocalProfile] = useState(false);
  const [applyLocalSettings, setApplyLocalSettings] = useState(
    snapshot.hasCustomSettings
  );
  const [uploadSavedAnalyses, setUploadSavedAnalyses] = useState(
    snapshot.savedAnalysesCount > 0
  );
  const [uploadPuzzleStats, setUploadPuzzleStats] = useState(
    snapshot.hasPuzzleStats
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MigrationResult | null>(null);

  useEffect(() => {
    if (!open) return;
    const fresh = detectMigratableLocalData();
    setApplyLocalProfile(false);
    setApplyLocalSettings(fresh.hasCustomSettings);
    setUploadSavedAnalyses(fresh.savedAnalysesCount > 0);
    setUploadPuzzleStats(fresh.hasPuzzleStats);
    setRunning(false);
    setError(null);
    setResult(null);
  }, [open, userId]);

  useDialogAccessibility({
    open,
    onClose: () => {
      if (!running) onClose();
    },
    dialogRef,
    initialFocusRef: startButtonRef,
  });

  if (!open) return null;

  const hasSelectedOption =
    (snapshot.hasCustomProfile && applyLocalProfile) ||
    (snapshot.hasCustomSettings && applyLocalSettings) ||
    (snapshot.savedAnalysesCount > 0 && uploadSavedAnalyses) ||
    (snapshot.hasPuzzleStats && uploadPuzzleStats);

  const handleMigrate = async () => {
    if (!supabase) {
      setError('Серверное подключение не настроено.');
      return;
    }

    setRunning(true);
    setError(null);

    const migrationRes = await runLocalToCloudMigration({
      client: supabase,
      userId,
      cloudProfile,
      options: {
        applyLocalProfile,
        applyLocalSettings,
        uploadSavedAnalyses,
        uploadPuzzleStats,
      },
    });

    setRunning(false);

    if (!migrationRes.ok) {
      setError(
        migrationRes.error ??
          'Не удалось завершить перенос данных. Резервная копия сохранена в браузере.'
      );
      return;
    }

    setResult(migrationRes);
    await refreshProfile();
    onCompleted?.(migrationRes);
  };

  const handleDismiss = () => {
    dismissMigrationForAccount(userId);
    onDismissed?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/75 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="local-migration-title"
        className="w-full max-w-[520px] rounded-card bg-surface border border-border-strong shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-2 min-w-0">
            <CloudUpload
              className="w-4 h-4 text-accent-text shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2
              id="local-migration-title"
              className="text-[16px] font-semibold text-text-primary truncate"
            >
              Перенос локальных данных в аккаунт
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            aria-label="Закрыть окно переноса данных"
            className="touch-target w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-[#222630] transition-colors cursor-pointer focus-ring disabled:opacity-50"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {result?.ok ? (
            <div className="space-y-4">
              <div className="rounded-subcard bg-success-surface border border-border-success p-3.5 flex items-start gap-2.5 text-[13px] text-success-text">
                <CheckCircle2
                  className="w-4 h-4 mt-0.5 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="font-semibold">
                    Локальные данные перенесены в облако
                  </div>
                  <p className="text-[12px] text-text-secondary">
                    Данные привязаны к аккаунту @{cloudProfile.username}. Исходные
                    локальные данные и резервная копия сохранены в браузере.
                  </p>
                </div>
              </div>

              <div className="rounded-subcard bg-elevated border border-border-subtle p-3.5 space-y-1.5 text-[12.5px] text-text-secondary">
                <div>
                  Профиль:{' '}
                  <strong className="text-text-primary">
                    {result.migratedProfile ? 'обновлён' : 'сохранён облачный'}
                  </strong>
                </div>
                <div>
                  Настройки доски:{' '}
                  <strong className="text-text-primary">
                    {result.migratedPreferences ? 'синхронизированы' : 'без изменений'}
                  </strong>
                </div>
                <div>
                  Сохранённые анализы:{' '}
                  <strong className="text-text-primary tabular-nums">
                    {result.migratedAnalysesCount}
                  </strong>
                </div>
                <div>
                  Решено задач в облаке:{' '}
                  <strong className="text-text-primary tabular-nums">
                    {result.migratedPuzzleSolvedCount}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-border-subtle">
                <Button variant="primary" size="sm" onClick={onClose}>
                  Готово
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-[13px] text-text-secondary leading-relaxed">
                В этом браузере найдены ваши локальные данные. Выберите, какие разделы
                привязать к аккаунту{' '}
                <strong className="text-text-primary">
                  @{cloudProfile.username}
                </strong>
                .
              </p>

              <div className="space-y-2">
                {snapshot.hasCustomSettings && (
                  <label className="flex items-start gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle cursor-pointer hover:border-border-strong transition-colors">
                    <input
                      type="checkbox"
                      checked={applyLocalSettings}
                      disabled={running}
                      onChange={(e) => setApplyLocalSettings(e.target.checked)}
                      className="mt-0.5 rounded border-border-strong bg-sidebar text-accent focus-ring"
                    />
                    <Settings
                      className="w-4 h-4 text-accent-text mt-0.5 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-text-primary">
                        Настройки доски и управления
                      </div>
                      <div className="text-[12px] text-text-muted">
                        Тема доски, звук, подсказки возможных ходов и подтверждение хода
                      </div>
                    </div>
                  </label>
                )}

                {snapshot.savedAnalysesCount > 0 && (
                  <label className="flex items-start gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle cursor-pointer hover:border-border-strong transition-colors">
                    <input
                      type="checkbox"
                      checked={uploadSavedAnalyses}
                      disabled={running}
                      onChange={(e) => setUploadSavedAnalyses(e.target.checked)}
                      className="mt-0.5 rounded border-border-strong bg-sidebar text-accent focus-ring"
                    />
                    <Bookmark
                      className="w-4 h-4 text-accent-text mt-0.5 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-text-primary">
                        Сохранённые анализы ({snapshot.savedAnalysesCount})
                      </div>
                      <div className="text-[12px] text-text-muted">
                        Партии, разобранные позиции и варианты без создания дубликатов
                      </div>
                    </div>
                  </label>
                )}

                {snapshot.hasPuzzleStats && (
                  <label className="flex items-start gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle cursor-pointer hover:border-border-strong transition-colors">
                    <input
                      type="checkbox"
                      checked={uploadPuzzleStats}
                      disabled={running}
                      onChange={(e) => setUploadPuzzleStats(e.target.checked)}
                      className="mt-0.5 rounded border-border-strong bg-sidebar text-accent focus-ring"
                    />
                    <Puzzle
                      className="w-4 h-4 text-accent-text mt-0.5 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-text-primary">
                        Статистика и история задач
                      </div>
                      <div className="text-[12px] text-text-muted">
                        Решено задач: {snapshot.puzzleStats.totalSolved}, очки:{' '}
                        {snapshot.puzzleStats.sessionPoints}, лучшая серия:{' '}
                        {snapshot.puzzleStats.bestStreak}
                      </div>
                    </div>
                  </label>
                )}

                {snapshot.hasCustomProfile && (
                  <label className="flex items-start gap-3 p-3 rounded-subcard bg-elevated border border-border-subtle cursor-pointer hover:border-border-strong transition-colors">
                    <input
                      type="checkbox"
                      checked={applyLocalProfile}
                      disabled={running}
                      onChange={(e) => setApplyLocalProfile(e.target.checked)}
                      className="mt-0.5 rounded border-border-strong bg-sidebar text-accent focus-ring"
                    />
                    <User
                      className="w-4 h-4 text-gold mt-0.5 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-text-primary">
                        Обновить имя, bio и аватар из локального профиля
                      </div>
                      <div className="text-[12px] text-text-muted">
                        Локальное имя: «{snapshot.profile.displayName}» (@
                        {snapshot.profile.username})
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <div className="rounded-subcard bg-sidebar border border-border-divider px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-text-muted">
                <ShieldCheck
                  className="w-4 h-4 text-success-text mt-0.5 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  Перед загрузкой автоматически создаётся резервная копия в
                  браузере, а исходные локальные данные остаются нетронутыми.
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-subcard bg-danger/10 border border-danger/30 px-3.5 py-2.5 flex items-start gap-2 text-[12.5px] text-[#f08b8b]"
                >
                  <AlertCircle
                    className="w-4 h-4 mt-0.5 shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDismiss}
                  disabled={running}
                >
                  Пропустить
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onClose}
                    disabled={running}
                  >
                    Позже
                  </Button>
                  <Button
                    ref={startButtonRef}
                    variant="primary"
                    size="sm"
                    loading={running}
                    disabled={!hasSelectedOption}
                    onClick={handleMigrate}
                    leftIcon={
                      error ? (
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )
                    }
                  >
                    {error ? 'Повторить перенос' : 'Перенести в облако'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
