import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, X} from 'lucide-react';
import {
  TOURNAMENT_CONSTRAINTS,
  TOURNAMENT_FORMAT_META,
  TOURNAMENT_TIME_CONTROLS,
  Tournament,
  TournamentFormat,
  TournamentValidationErrors,
  createLocalTournament,
} from '../../chess';
import {Badge, Button, Input} from '../ui';

export interface CreateTournamentDialogProps {
  open: boolean;
  creatorId: string;
  onClose: () => void;
  onCreate: (tournament: Tournament) => boolean;
}

export const CreateTournamentDialog: React.FC<CreateTournamentDialogProps> = ({
  open,
  creatorId,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [format, setFormat] = useState<TournamentFormat>('round_robin');
  const [timeControlId, setTimeControlId] = useState('5+0');
  const [maxParticipants, setMaxParticipants] = useState('8');
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [errors, setErrors] = useState<TournamentValidationErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    setName('');
    setDescription('');
    setFormat('round_robin');
    setTimeControlId('5+0');
    setMaxParticipants('8');
    setAllowRegistration(true);
    setErrors({});
    setSaveError(null);

    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const parsedMax = Number(maxParticipants);
    const created = createLocalTournament(
      {
        name,
        description,
        format,
        timeControlId,
        maxParticipants: parsedMax,
        allowRegistration,
      },
      creatorId
    );

    if (!created.ok) {
      setErrors(created.errors);
      return;
    }

    setErrors({});
    const saved = onCreate(created.tournament);
    if (!saved) {
      setSaveError(
        'Не удалось сохранить турнир: локальное хранилище недоступно или переполнено.'
      );
      return;
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-tournament-title"
        className="w-full max-w-[540px] rounded-card bg-surface border border-border-strong shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle">
          <h2
            id="create-tournament-title"
            className="text-[16px] font-semibold text-text-primary"
          >
            Создать локальный турнир
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно создания турнира"
            className="w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer focus-ring"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4 overflow-y-auto">
          <Input
            ref={nameInputRef}
            id="tournament-name-input"
            label="Название турнира"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={TOURNAMENT_CONSTRAINTS.nameMax}
            error={errors.name}
            placeholder="Например, Вечерний Round Robin"
            required
          />

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="tournament-description-input"
                className="text-[12.5px] font-medium text-text-secondary"
              >
                Описание
              </label>
              <span className="text-[11.5px] font-mono text-text-muted tabular-nums">
                {description.length}/{TOURNAMENT_CONSTRAINTS.descriptionMax}
              </span>
            </div>
            <textarea
              id="tournament-description-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={TOURNAMENT_CONSTRAINTS.descriptionMax}
              rows={3}
              placeholder="Краткие правила или заметка для участников..."
              className={`w-full rounded-control bg-surface border px-3 py-2 text-[13px] text-text-primary placeholder:text-text-muted transition-colors duration-150 focus:outline-none resize-none ${
                errors.description
                  ? 'border-danger focus:border-danger focus:ring-2 focus:ring-danger/25'
                  : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-2 focus:ring-accent/25'
              }`}
            />
            {errors.description && (
              <p className="mt-1.5 text-[12px] text-danger">{errors.description}</p>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-[12.5px] font-medium text-text-secondary">
              Формат турнира
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOURNAMENT_FORMAT_META.map((meta) => {
                const selected = format === meta.id;
                const disabled = !meta.supportedLocally;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => setFormat(meta.id)}
                    className={`text-left rounded-subcard border p-3 transition-colors focus-ring ${
                      disabled
                        ? 'bg-sidebar/60 border-border-subtle opacity-60 cursor-not-allowed'
                        : selected
                          ? 'bg-accent-surface border-border-accent cursor-pointer'
                          : 'bg-sidebar border-border-subtle hover:border-border-strong hover:bg-elevated cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-text-primary">
                        {meta.label}
                      </span>
                      {disabled && <Badge variant="warning">Скоро</Badge>}
                    </div>
                    <p className="mt-1 text-[11.5px] text-text-muted leading-snug">
                      {disabled ? 'Недоступно в локальном режиме' : meta.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
            {errors.format && (
              <p className="text-[12px] text-danger">{errors.format}</p>
            )}
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tournament-time-control"
                className="block mb-1.5 text-[12.5px] font-medium text-text-secondary"
              >
                Контроль времени
              </label>
              <select
                id="tournament-time-control"
                value={timeControlId}
                onChange={(e) => setTimeControlId(e.target.value)}
                className={`w-full h-[38px] sm:h-[36px] rounded-control bg-surface border px-3 text-[13px] text-text-primary focus:outline-none cursor-pointer transition-colors ${
                  errors.timeControlId
                    ? 'border-danger focus:border-danger focus:ring-2 focus:ring-danger/25'
                    : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-2 focus:ring-accent/25'
                }`}
              >
                {TOURNAMENT_TIME_CONTROLS.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.displayTime} — {tc.label}
                  </option>
                ))}
              </select>
              {errors.timeControlId && (
                <p className="mt-1.5 text-[12px] text-danger">{errors.timeControlId}</p>
              )}
            </div>

            <Input
              id="tournament-max-participants"
              label="Макс. участников"
              type="number"
              min={TOURNAMENT_CONSTRAINTS.minParticipants}
              max={TOURNAMENT_CONSTRAINTS.maxParticipants}
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(e.target.value)}
              error={errors.maxParticipants}
              helperText={`От ${TOURNAMENT_CONSTRAINTS.minParticipants} до ${TOURNAMENT_CONSTRAINTS.maxParticipants}`}
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-subcard bg-sidebar border border-border-subtle px-3 py-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowRegistration}
              onChange={(e) => setAllowRegistration(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#4e9f45] cursor-pointer"
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-text-primary">
                Открыть регистрацию сразу
              </span>
              <span className="block text-[11.5px] text-text-muted">
                Если отключено, турнир создастся в статусе «Ожидается».
              </span>
            </span>
          </label>

          {saveError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-subcard bg-danger/10 border border-danger/30 px-3 py-2 text-[12.5px] text-[#f08b8b]"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{saveError}</span>
            </div>
          )}

          <p className="text-[11.5px] text-text-muted leading-relaxed">
            Локальный турнир — данные сохраняются только в этом браузере. Онлайн-участники
            не подставляются, а очки не влияют на рейтинг Elo.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Создать
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
