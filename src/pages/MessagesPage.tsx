import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Construction,
  Loader2,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import {PageHeader} from '../components/layout';
import {Badge, Card, EmptyState, Input} from '../components/ui';
import {useAuth} from '../contexts/AuthContext';
import {useAdminAccess} from '../hooks';
import {supabase} from '../lib/supabase/client';
import {
  deleteDevTeamUpdate,
  fetchDevTeamUpdates,
  publishDevTeamUpdate,
} from '../lib/supabase/devTeamService';
import {
  DevTeamUpdatePost,
  loadDevTeamUpdates,
} from '../utils/socialStorage';

const QUICK_EMOJIS = ['🚀', '♟️', '✨', '🛠️', '🏆', '✅'];

function formatUpdateTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MessagesPage: React.FC = () => {
  const {user, authStatus, refreshProfile} = useAuth();
  const {isAdmin, isSupabaseConfigured, isLoading: isAdminLoading} = useAdminAccess();
  const canPublish = isAdmin;

  const [posts, setPosts] = useState<DevTeamUpdatePost[]>(() =>
    isSupabaseConfigured ? [] : loadDevTeamUpdates()
  );
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [tableMissing, setTableMissing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const [draft, setDraft] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const emojiContainerRef = useRef<HTMLDivElement>(null);
  const syncedRoleUserIdRef = useRef<string | null>(null);

  // Sync latest role from Supabase profiles when an authenticated user visits MessagesPage
  useEffect(() => {
    if (!isSupabaseConfigured || authStatus !== 'authenticated' || !user) {
      syncedRoleUserIdRef.current = null;
      return;
    }
    if (syncedRoleUserIdRef.current === user.id) return;
    syncedRoleUserIdRef.current = user.id;
    void refreshProfile();
  }, [isSupabaseConfigured, authStatus, user, refreshProfile]);

  // Fetch DevTeam updates from Supabase when configured; otherwise use read-only local fallback
  useEffect(() => {
    const client = supabase;
    if (isSupabaseConfigured && client) {
      let cancelled = false;
      setLoading(true);
      setErrorMsg(null);

      void fetchDevTeamUpdates(client).then((res) => {
        if (cancelled) return;
        setLoading(false);
        if (res.ok) {
          setPosts(res.posts);
          setTableMissing(Boolean(res.tableMissing));
        } else {
          setErrorMsg(res.error);
        }
      });

      return () => {
        cancelled = true;
      };
    }

    setLoading(false);
    setPosts(loadDevTeamUpdates());
  }, [isSupabaseConfigured]);

  useEffect(() => {
    if (!emojiMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        emojiContainerRef.current &&
        !emojiContainerRef.current.contains(e.target as Node)
      ) {
        setEmojiMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEmojiMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [emojiMenuOpen]);

  const visiblePosts = useMemo(() => {
    const q = inChatSearchQuery.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((p) => p.body.toLowerCase().includes(q));
  }, [posts, inChatSearchQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [posts.length]);

  const lastPost = posts[posts.length - 1] ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !canPublish || !isSupabaseConfigured || !supabase || !user || publishing) {
      return;
    }

    setErrorMsg(null);
    setEmojiMenuOpen(false);
    setPublishing(true);
    const res = await publishDevTeamUpdate(supabase, text, user.id);
    setPublishing(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPosts((prev) => [...prev, res.post]);
    setDraft('');
    composerInputRef.current?.focus();
  };

  const handleDeletePost = async (postId: string) => {
    if (!canPublish || !isSupabaseConfigured || !supabase) return;
    setErrorMsg(null);

    const res = await deleteDevTeamUpdate(supabase, postId);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <PageHeader
        title="Сообщения"
        description="Официальный канал обновлений DevTeam"
        icon={
          <span className="w-9 h-9 rounded-subcard bg-accent-surface border border-border-accent flex items-center justify-center text-accent">
            <MessageSquare className="w-5 h-5" strokeWidth={1.9} />
          </span>
        }
        breadcrumbs={[{label: 'Главная', to: '/'}, {label: 'Сообщения'}]}
        rightContent={
          <Badge
            variant="warning"
            size="sm"
            icon={<Construction className="w-3 h-3" strokeWidth={2} aria-hidden="true" />}
          >
            Личные чаты в разработке
          </Badge>
        }
      />

      {/* Explicit In-Development Notice */}
      <div
        role="status"
        className="rounded-subcard bg-surface border border-border-subtle px-3 sm:px-4 py-2.5 sm:py-3 flex items-start gap-2.5 sm:gap-3 text-[12.5px] sm:text-[13px] text-text-secondary"
      >
        <Construction className="w-4 h-4 text-gold shrink-0 mt-0.5" strokeWidth={1.9} aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-text-primary">
            Раздел личных сообщений находится в разработке.
          </span>{' '}
          Сейчас здесь открыт только официальный канал <span className="font-semibold text-accent-text">DevTeam</span>, в котором команда разработки публикует новости и обновления платформы для всех игроков.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-3 sm:gap-4 items-stretch">
        {/* Left Column: Only DevTeam Channel */}
        <Card
          as="section"
          noPadding
          aria-label="Каналы"
          className="order-2 lg:order-1 flex flex-col lg:h-[540px] overflow-hidden justify-between"
        >
          <div className="p-3 space-y-2">
            <div className="px-1.5 pt-0.5 pb-1 text-[11.5px] font-medium uppercase tracking-wider text-text-muted">
              Официальный канал
            </div>

            <div
              role="option"
              aria-selected="true"
              className="w-full text-left px-3 py-3 rounded-subcard flex items-center gap-3 bg-elevated border border-border-strong/70"
            >
              <span className="relative inline-flex w-10 h-10 rounded-full bg-accent-surface border border-border-accent items-center justify-center text-accent shrink-0">
                <Megaphone className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-text-primary truncate">
                    <span>DevTeam</span>
                    <span className="w-4 h-4 rounded-[4px] bg-accent text-[#0C0D10] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-text-muted shrink-0">
                    {lastPost ? formatUpdateTimestamp(lastPost.createdAt) : ''}
                  </span>
                </div>

                <p className="mt-0.5 text-[12.5px] text-text-muted truncate">
                  {lastPost
                    ? lastPost.body
                    : 'Канал обновлений и новостей Chessium'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 m-3 rounded-subcard bg-sidebar border border-border-divider space-y-1.5">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-text-primary">
              <Construction className="w-3.5 h-3.5 text-gold shrink-0" strokeWidth={1.9} aria-hidden="true" />
              <span>Личная переписка</span>
            </div>
            <p className="text-[12px] text-text-muted leading-relaxed">
              Этот раздел находится в разработке. Позже здесь появятся личные диалоги с друзьями и соперниками.
            </p>
          </div>
        </Card>

        {/* Right Column: DevTeam Broadcast Feed */}
        <Card
          as="section"
          noPadding
          aria-label="Канал DevTeam"
          className="order-1 lg:order-2 flex flex-col h-[min(460px,62vh)] lg:h-[540px] overflow-hidden"
        >
          {/* Chat Header */}
          <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-border-divider flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-accent-surface border border-border-accent flex items-center justify-center text-accent shrink-0">
                <Megaphone className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-semibold text-text-primary truncate">
                    DevTeam
                  </h2>
                  <Badge variant="success" size="sm">
                    Обновления
                  </Badge>
                </div>
                <p className="text-[12px] text-text-muted truncate">
                  Официальный канал обновлений Chessium
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setInChatSearchOpen((prev) => !prev)}
              aria-label="Поиск по обновлениям"
              aria-pressed={inChatSearchOpen}
              className={`w-9 h-9 rounded-control flex items-center justify-center transition-colors cursor-pointer focus-ring ${
                inChatSearchOpen
                  ? 'bg-accent-surface text-accent-text'
                  : 'text-text-secondary hover:text-text-primary hover:bg-elevated'
              }`}
            >
              <Search className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>

          {inChatSearchOpen && (
            <div className="px-4 py-2.5 border-b border-border-divider bg-sidebar/60">
              <Input
                value={inChatSearchQuery}
                onChange={(e) => setInChatSearchQuery(e.target.value)}
                placeholder="Найти в обновлениях DevTeam..."
                aria-label="Найти в обновлениях DevTeam"
                size="sm"
                leftIcon={<Search className="w-3.5 h-3.5" strokeWidth={1.75} />}
                rightAction={
                  inChatSearchQuery ? (
                    <button
                      type="button"
                      onClick={() => setInChatSearchQuery('')}
                      aria-label="Сбросить поиск"
                      className="w-5 h-5 flex items-center justify-center text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ) : undefined
                }
              />
            </div>
          )}

          {canPublish && tableMissing && (
            <div
              role="status"
              className="mx-4 mt-3 px-3.5 py-2.5 rounded-subcard bg-warning/10 border border-warning/35 flex items-start gap-2 text-[12.5px] text-warning"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Таблица <span className="font-mono">public.devteam_updates</span> ещё не создана в Supabase — выполните SQL-миграцию в Supabase SQL Editor, чтобы публиковать новости.
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mx-4 mt-3 px-3.5 py-2 rounded-subcard bg-danger/10 border border-danger/35 flex items-center gap-2 text-[12.5px] text-[#f08b8b]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Update Posts Feed */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-3.5 sm:py-5 space-y-3 sm:space-y-3.5">
            {loading ? (
              <div className="h-full flex items-center justify-center gap-2 text-[13px] text-text-muted">
                <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                <span>Загрузка обновлений DevTeam...</span>
              </div>
            ) : visiblePosts.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  compact
                  icon={<Megaphone className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />}
                  title={
                    inChatSearchQuery
                      ? 'Обновления не найдены'
                      : 'Публикаций от DevTeam пока нет'
                  }
                  description={
                    inChatSearchQuery
                      ? 'Попробуйте изменить поисковый запрос.'
                      : canPublish
                        ? 'Напишите ниже, что обновилось на платформе — сообщение увидят все пользователи.'
                        : 'Здесь появятся официальные новости об обновлениях и улучшениях Chessium.'
                  }
                />
              </div>
            ) : (
              visiblePosts.map((post) => (
                <div key={post.id} className="flex justify-start group">
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tl-sm bg-elevated border border-border-subtle/80 px-4 py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent-text">
                        <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>DevTeam</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono tabular-nums text-text-muted">
                          {formatUpdateTimestamp(post.createdAt)}
                        </span>
                        {canPublish && (
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            aria-label="Удалить обновление"
                            title="Удалить обновление"
                            className="opacity-70 hover:opacity-100 text-text-muted hover:text-[#f08b8b] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[13.5px] text-text-primary leading-relaxed whitespace-pre-wrap break-words">
                      {post.body}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Footer: Admin Broadcast Composer or Read-Only Notice */}
          {isAdminLoading ? (
            <div className="px-4 py-3 border-t border-border-divider bg-sidebar/60 text-[12px] text-text-muted flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-accent-text shrink-0" aria-hidden="true" />
              <span>Проверка прав доступа...</span>
            </div>
          ) : canPublish ? (
            <form
              onSubmit={handleSubmit}
              className="p-3.5 border-t border-border-divider space-y-2"
            >
              <div className="relative flex items-center gap-2 rounded-card bg-sidebar border border-border-subtle px-3 py-1.5 focus-within:border-border-accent transition-colors">
                <input
                  ref={composerInputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Написать обновление пользователям от DevTeam..."
                  aria-label="Написать обновление пользователям от DevTeam"
                  disabled={publishing}
                  className="flex-1 min-w-0 bg-transparent text-[13.5px] text-text-primary placeholder:text-text-muted focus:outline-none py-1.5"
                />

                <div ref={emojiContainerRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setEmojiMenuOpen((prev) => !prev)}
                    aria-label="Добавить эмодзи"
                    aria-expanded={emojiMenuOpen}
                    className="w-8 h-8 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer focus-ring"
                  >
                    <Smile className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                  </button>

                  {emojiMenuOpen && (
                    <div
                      role="dialog"
                      aria-label="Быстрые эмодзи"
                      className="absolute bottom-11 right-0 p-1.5 rounded-subcard bg-surface border border-border-strong shadow-xl flex items-center gap-1 z-30"
                    >
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setDraft((prev) => `${prev}${emoji}`);
                            setEmojiMenuOpen(false);
                            composerInputRef.current?.focus();
                          }}
                          className="w-8 h-8 rounded-control hover:bg-elevated flex items-center justify-center text-[16px] cursor-pointer transition-colors"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!draft.trim() || publishing}
                  aria-label="Опубликовать обновление"
                  className="w-9 h-9 rounded-control bg-accent hover:bg-accent-hover disabled:opacity-45 disabled:pointer-events-none text-[#0C0D10] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-ring"
                >
                  {publishing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="px-4 py-3 border-t border-border-divider bg-sidebar/60 text-[12px] text-text-muted flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.8} aria-hidden="true" />
              <span>
                Писать в канал DevTeam могут только пользователи с ролью <span className="font-mono text-text-secondary">admin</span> в Supabase.
              </span>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
