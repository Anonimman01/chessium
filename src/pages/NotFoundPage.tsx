import React from 'react';
import {ArrowLeft, Compass, Home, Microscope, Play, Puzzle} from 'lucide-react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {Button, Card, getButtonClasses} from '../components/ui';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const {pathname} = useLocation();

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-[60vh] flex items-center justify-center py-8">
      <Card
        as="section"
        aria-labelledby="not-found-title"
        padding="lg"
        className="w-full max-w-[520px] text-center space-y-5"
      >
        <div className="mx-auto w-12 h-12 rounded-subcard bg-elevated border border-border-subtle flex items-center justify-center text-accent-text">
          <Compass className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[12px] font-semibold uppercase tracking-wider text-text-muted">
            Ошибка 404
          </p>
          <h1 id="not-found-title" className="text-h2 text-text-primary">
            Страница не найдена
          </h1>
          <p className="text-[13.5px] text-text-secondary leading-relaxed">
            Маршрут{' '}
            <code className="px-1.5 py-0.5 rounded bg-elevated border border-border-subtle font-mono text-[12px] text-text-primary break-all">
              {pathname}
            </code>{' '}
            не существует в Chessium или был изменён.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Button
            variant="secondary"
            size="md"
            onClick={handleGoBack}
            leftIcon={<ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />}
          >
            Назад
          </Button>
          <Link to="/" className={getButtonClasses({variant: 'primary', size: 'md'})}>
            <Home className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>На главную</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-border-divider space-y-2.5">
          <p className="text-[12px] font-medium text-text-muted">Популярные разделы</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Link
              to="/play"
              className="min-h-[40px] px-3 py-2 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-center gap-2 text-[12.5px] font-medium text-text-primary transition-colors focus-ring"
            >
              <Play className="w-3.5 h-3.5 text-accent-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Играть</span>
            </Link>
            <Link
              to="/puzzles"
              className="min-h-[40px] px-3 py-2 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-center gap-2 text-[12.5px] font-medium text-text-primary transition-colors focus-ring"
            >
              <Puzzle className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Задачи</span>
            </Link>
            <Link
              to="/analysis"
              className="min-h-[40px] px-3 py-2 rounded-control bg-elevated hover:bg-[#222630] border border-border-subtle hover:border-border-strong flex items-center justify-center gap-2 text-[12.5px] font-medium text-text-primary transition-colors focus-ring"
            >
              <Microscope className="w-3.5 h-3.5 text-info shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Анализ</span>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
};
