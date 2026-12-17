import React from 'react';
import {ArrowLeft, FileText, ShieldCheck} from 'lucide-react';
import {Link} from 'react-router-dom';
import {PageHeader} from '../components/layout';
import {Card} from '../components/ui';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-5">
      <PageHeader
        title="Политика конфиденциальности"
        description="Как Chessium обрабатывает и защищает данные игроков"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <ShieldCheck className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Политика конфиденциальности'}]}
      />

      <Card as="article" padding="lg" className="space-y-5 text-[14px] text-text-secondary leading-relaxed">
        <div className="text-[12px] text-text-muted">
          Chessium · Актуальная редакция: декабрь 2026
        </div>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            1. Какие данные мы получаем
          </h2>
          <p>
            При регистрации по электронной почте или входе через Google (OAuth 2.0) Chessium получает только базовые сведения профиля, необходимые для создания аккаунта: адрес электронной почты, отображаемое имя и изображение аватара (если доступно).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            2. Использование данных и хранение прогресса
          </h2>
          <p>
            Данные используются исключительно для авторизации, отображения вашего профиля в партиях, турнирах и таблице лидеров, а также для синхронизации рейтинга Elo, решённых задач, сохранённых партий и настроек доски.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            3. Push-уведомления и локальное хранилище
          </h2>
          <p>
            Технические настройки интерфейса и гостевой прогресс могут храниться локально в вашем браузере. Подписка на push-уведомления активируется только по вашему явному согласию и может быть отключена в любой момент в разделе «Настройки».
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[16px] font-semibold text-text-primary">
            4. Передача данных третьим лицам и контакты
          </h2>
          <p>
            Chessium не продаёт персональные данные игроков и не передаёт их третьим лицам, за исключением технической инфраструктуры аутентификации и хранения данных. По вопросам конфиденциальности и удаления аккаунта обращайтесь по адресу{' '}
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
            to="/terms"
            className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-control text-[13px] font-medium text-accent-text hover:bg-accent-surface transition-colors focus-ring"
          >
            <FileText className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Условия использования</span>
          </Link>
        </div>
      </Card>
    </div>
  );
};
