import React from 'react';
import {MessageSquare} from 'lucide-react';

export const MessagesPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#f3f4f6]">Сообщения</h1>
        <p className="mt-1 text-[13px] text-[#878e99]">
          Личные переписки и чаты игровых партий.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 items-stretch">
        <section
          aria-label="Список диалогов"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-5 flex flex-col justify-center items-center text-center min-h-[200px]"
        >
          <p className="text-[13.5px] font-medium text-[#d1d5db]">Диалогов пока нет</p>
          <p className="mt-1 text-[12px] text-[#7d8491]">
            Здесь появятся переписки с другими игроками.
          </p>
        </section>

        <section
          aria-label="Окно чата"
          className="rounded-[14px] bg-[#14161b] border border-[#21242c] p-6 flex flex-col justify-center items-center text-center min-h-[260px]"
        >
          <div className="w-11 h-11 rounded-xl bg-[#181b21] border border-[#242832] flex items-center justify-center text-[#7d8491]">
            <MessageSquare className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[15px] font-semibold text-[#f3f4f6]">
            Сервис сообщений пока не подключён
          </h2>
          <p className="mt-1.5 text-[12.5px] text-[#878e99] max-w-[350px] leading-relaxed">
            Отправка сообщений в реальном времени появится после настройки авторизации и
            WebSocket-сервера.
          </p>
        </section>
      </div>
    </div>
  );
};
