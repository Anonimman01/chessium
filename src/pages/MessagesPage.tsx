import React from 'react';
import {MessageSquare} from 'lucide-react';
import {PageHeader} from '../components/layout';
import {Card, EmptyState} from '../components/ui';

export const MessagesPage: React.FC = () => {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Сообщения"
        description="Личные переписки и чаты игровых партий."
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Сообщения'}]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 items-stretch">
        <Card
          as="section"
          aria-label="Список диалогов"
          className="flex flex-col justify-center items-center text-center min-h-[200px]"
        >
          <p className="text-[13.5px] font-medium text-text-primary">Диалогов пока нет</p>
          <p className="mt-1 text-[12px] text-text-muted">
            Здесь появятся переписки с другими игроками.
          </p>
        </Card>

        <Card
          as="section"
          aria-label="Окно чата"
          className="flex flex-col justify-center min-h-[260px]"
        >
          <EmptyState
            icon={<MessageSquare className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
            title="Сервис сообщений пока не подключён"
            description="Отправка сообщений в реальном времени появится после настройки авторизации и WebSocket-сервера."
          />
        </Card>
      </div>
    </div>
  );
};
