import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../../hooks/usePWAInstall';

export interface PWAInstallButtonProps {
  variant?: 'topbar' | 'menu' | 'card';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'topbar',
  onAction,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="rounded-subcard bg-success-surface border border-border-success px-3.5 py-2.5 text-[12.5px] text-success-text flex items-center gap-2">
          <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          <span>Chessium уже установлен на этом устройстве</span>
        </div>
      );
    }
    return null;
  }

  const canPrompt = isInstallable || isIOS;
  if (!canPrompt) {
    if (variant === 'card') {
      return (
        <p className="text-[12.5px] text-text-muted leading-relaxed">
          Чтобы установить Chessium как приложение, откройте меню браузера и выберите «Установить приложение» или «На экран Домой».
        </p>
      );
    }
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install().then((accepted) => {
        if (accepted) onAction?.();
      });
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'topbar' && (
        <button
          type="button"
          onClick={handleClick}
          title="Установить Chessium"
          aria-label="Установить Chessium"
          className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-control bg-elevated hover:bg-[#242833] border border-border-subtle text-accent-text text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-ring touch-target"
        >
          <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="hidden xl:inline">Установить</span>
        </button>
      )}

      {variant === 'menu' && (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[44px] px-3 rounded-subcard flex items-center gap-3 text-[14px] font-medium bg-accent-surface border border-border-accent text-accent-text hover:bg-accent/20 transition-colors cursor-pointer focus-ring"
        >
          <Download className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
          <span>Установить приложение</span>
        </button>
      )}

      {variant === 'card' && (
        <button
          type="button"
          onClick={handleClick}
          className="w-full sm:w-auto h-10 px-4 rounded-control bg-accent hover:bg-accent-hover text-[#0C0D10] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-ring"
        >
          <Download className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{isIOS ? 'Как установить на iPhone / iPad' : 'Установить Chessium'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Установка Chessium на iOS"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-canvas/80 backdrop-blur-sm p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-card bg-surface border border-border-strong p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-[16px] font-semibold text-text-primary">
                  Установить на iPhone / iPad
                </h3>
                <p className="text-[12px] text-text-muted">
                  Добавьте Chessium на главный экран за 2 нажатия
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Закрыть инструкцию"
                className="w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated cursor-pointer focus-ring"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <ol className="space-y-2.5 text-[13px] text-text-secondary leading-snug">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-surface text-accent-text font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Нажмите кнопку <Share className="w-3.5 h-3.5 inline text-text-primary mx-0.5" aria-hidden="true" />{' '}
                  <strong className="text-text-primary">«Поделиться»</strong> внизу экрана Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-accent-surface text-accent-text font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Прокрутите список вниз и выберите{' '}
                  <strong className="text-text-primary">«На экран Домой»</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-10 rounded-control bg-elevated hover:bg-[#242833] border border-border-subtle text-[13px] font-medium text-text-primary transition-colors cursor-pointer focus-ring"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
