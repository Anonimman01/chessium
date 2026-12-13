import React, {useEffect, useId, useRef, useState} from 'react';
import {FileUp, Upload, X} from 'lucide-react';
import {SAMPLE_ANALYSIS_PGN} from '../../chess';
import {useDialogAccessibility} from '../../hooks';
import {Button} from '../ui';

export interface PgnImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rawPgn: string) => {ok: true} | {ok: false; error: string};
}

export const PgnImportModal: React.FC<PgnImportModalProps> = ({
  open,
  onClose,
  onImport,
}) => {
  const titleId = useId();
  const [pgnDraft, setPgnDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
  }, [open]);

  useDialogAccessibility({
    open,
    onClose,
    dialogRef,
    initialFocusRef: textareaRef,
  });

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPgnDraft(text);
      setFileName(file.name);
      setError(null);
    } catch {
      setError('Не удалось прочитать выбранный PGN-файл.');
    }
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onImport(pgnDraft);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    setFileName(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[540px] rounded-card bg-surface border border-border-strong p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[16px] font-semibold text-text-primary">
              Импорт PGN
            </h2>
            <p className="text-[12.5px] text-text-muted mt-0.5">
              Загрузите файл .pgn или вставьте текст нотации с заголовками или без них.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно импорта PGN"
            className="w-8 h-8 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0 focus-ring touch-target"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                tabIndex={-1}
                accept=".pgn,.txt,text/plain"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Выбрать файл PGN"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                leftIcon={<FileUp className="w-3.5 h-3.5" strokeWidth={1.75} />}
              >
                Выбрать файл .pgn
              </Button>
              {fileName && (
                <span className="text-[12px] text-text-secondary truncate max-w-[200px]">
                  {fileName}
                </span>
              )}
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPgnDraft(SAMPLE_ANALYSIS_PGN);
                setFileName(null);
                setError(null);
              }}
            >
              Подставить пример
            </Button>
          </div>

          <div>
            <label
              htmlFor="pgn-import-textarea"
              className="block mb-1.5 text-[12.5px] font-medium text-text-secondary"
            >
              Текст PGN
            </label>
            <textarea
              ref={textareaRef}
              id="pgn-import-textarea"
              value={pgnDraft}
              onChange={(e) => {
                setPgnDraft(e.target.value);
                if (error) setError(null);
              }}
              rows={7}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'pgn-import-error' : undefined}
              placeholder="Вставьте PGN партии, например: 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6"
              className={`w-full rounded-control bg-sidebar border p-3 text-[12.5px] font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 transition-colors ${
                error
                  ? 'border-danger focus:border-danger focus:ring-danger/25'
                  : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-accent/25'
              }`}
            />
          </div>

          {error && (
            <p id="pgn-import-error" role="alert" className="text-[12.5px] text-[#f08b8b]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button variant="secondary" size="md" onClick={onClose}>
              Отмена
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              leftIcon={<Upload className="w-4 h-4" strokeWidth={1.75} />}
            >
              Импортировать
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
