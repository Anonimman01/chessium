import React from 'react';
import {ArrowLeft, FileText, ShieldCheck} from 'lucide-react';
import {Link} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {Card} from '../components/ui';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5">
      <PageHeader
        title="Условия использования"
        description="Правила использования шахматной платформы Chessium"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <FileText className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Условия использования'}]}
      />

      <Card as="article" padding="lg" className="space-y-5 text-[14px] text-text-secondary leading-relaxed">
        <div className="text-[12px] text-text-muted">
          Chessium · Актуальная редакция: декабрь 2026
        </div>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            1. Назначение сервиса
          </h2>
          <p>
            Chessium предоставляет онлайн-инструменты для игры в шахматы, решения тактических задач, участия в турнирах, изучения курсов и анализа партий.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            2. Честная игра и поведение
          </h2>
          <p>
            Участники обязуются соблюдать принципы честной игры в рейтинговых партиях и турнирах, не использовать сторонние подсказки во время соревновательных игр и уважительно относиться к другим игрокам.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            3. Учётная запись и безопасность
          </h2>
          <p>
            Игрок несёт ответственность за сохранность доступа к своему аккаунту и подключённому способу входа (почта или Google). При обнаружении несанкционированного доступа свяжитесь с поддержкой.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            4. Обратная связь
          </h2>
          <p>
            По вопросам работы платформы, турниров и аккаунтов можно написать на{' '}
            <a
              href="mailto:geniy1311@gmail.com"
              className="text-accent-text hover:underline"
            >
              geniy1311@gmail.com
            </a>
            .
          </p>
        </section>

        <div className="pt-3 border-t border-border-divider flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-control text-[13px] font-medium text-text-secondary hover:text-text-primary hover:bg-elevated transition-colors focus-ring"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>На главную</span>
          </Link>
          <Link
            to="/privacy"
            className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-control text-[13px] font-medium text-accent-text hover:bg-accent-surface transition-colors focus-ring"
          >
            <ShieldCheck className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Политика конфиденциальности</span>
          </Link>
        </div>
      </Card>
    </div>
  );
};
