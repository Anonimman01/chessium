import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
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
import {Link} from 'react-router-dom';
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
import {triggerDevTeamBroadcastPush} from '../utils/pushNotifications';

const QUICK_EMOJIS = ['🚀', '♟️', '✨', '🛠️', '🏆', '✅'];

type MobileMessagesScreen = 'list' | 'channel';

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

function formatRuPostsCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} записей`;
  if (mod10 === 1) return `${count} запись`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} записи`;
  return `${count} записей`;
}

function stripMarkdownBold(text: string): string {
  return text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
}

function renderFormattedPostBody(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*\n]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MessagesPage: React.FC = () => {
  const {user, session, authStatus, refreshProfile} = useAuth();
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
  const [mobileScreen, setMobileScreen] = useState<MobileMessagesScreen>('list');

  const mobileMessagesEndRef = useRef<HTMLDivElement>(null);
  const desktopMessagesEndRef = useRef<HTMLDivElement>(null);
  const mobileComposerInputRef = useRef<HTMLInputElement>(null);
  const desktopComposerInputRef = useRef<HTMLInputElement>(null);
  const mobileEmojiContainerRef = useRef<HTMLDivElement>(null);
  const desktopEmojiContainerRef = useRef<HTMLDivElement>(null);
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
      const target = e.target as Node;
      const inMobile = mobileEmojiContainerRef.current?.contains(target) ?? false;
      const inDesktop = desktopEmojiContainerRef.current?.contains(target) ?? false;
      if (!inMobile && !inDesktop) {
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
    desktopMessagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
    if (mobileScreen === 'channel') {
      mobileMessagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
    }
  }, [posts.length, mobileScreen]);

  const lastPost = posts[posts.length - 1] ?? null;
  const lastPostPreview = lastPost
    ? stripMarkdownBold(lastPost.body)
    : 'Канал обновлений и новостей Chessium';

  const handleSubmit = async (e: React.FormEvent, source: 'mobile' | 'desktop') => {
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
    void triggerDevTeamBroadcastPush({
      body: text,
      accessToken: session?.access_token,
    });
    if (source === 'mobile') {
      mobileComposerInputRef.current?.focus();
    } else {
      desktopComposerInputRef.current?.focus();
    }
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

  const openMobileChannel = () => {
    setMobileScreen('channel');
    setEmojiMenuOpen(false);
  };

  const closeMobileChannel = () => {
    setMobileScreen('list');
    setInChatSearchOpen(false);
    setInChatSearchQuery('');
    setEmojiMenuOpen(false);
  };

  return (
    <>
      {/* ===================================================================== */}
      {/* MOBILE EXPERIENCE (< lg): 2-Screen Inbox & Full-Height Channel Feed   */}
      {/* ===================================================================== */}
      <div className="lg:hidden">
        {mobileScreen === 'list' ? (
          <div className="space-y-4">
            {/* Compact Mobile Header */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <h1 className="text-[22px] font-semibold tracking-tight text-text-primary leading-tight">
                  Сообщения
                </h1>
                <p className="mt-0.5 text-[12.5px] text-text-muted">
                  Каналы и переписка Chessium
                </p>
              </div>
              <span className="text-[12px] font-mono tabular-nums text-text-muted whitespace-nowrap shrink-0">
                1 канал
              </span>
            </div>

            {/* Channels List */}
            <Card as="section" noPadding aria-label="Каналы и чаты" className="overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border-divider flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-text-muted">
                  Официальный канал
                </span>
                <span className="text-[11.5px] font-mono tabular-nums text-text-muted">
                  {loading ? 'Загрузка…' : formatRuPostsCount(posts.length)}
                </span>
              </div>

              <button
                type="button"
                onClick={openMobileChannel}
                className="w-full min-h-[76px] px-4 py-3.5 text-left flex items-center gap-3.5 hover:bg-elevated/70 active:bg-elevated transition-colors cursor-pointer focus-ring"
              >
                <span className="w-11 h-11 rounded-full bg-accent-surface border border-border-accent flex items-center justify-center text-accent shrink-0">
                  <Megaphone className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
                </span>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-text-primary truncate">
                      <span>DevTeam</span>
                      <span
                        aria-label="Официальный канал"
                        className="w-4 h-4 rounded-[4px] bg-accent text-[#0C0D10] inline-flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                      </span>
                    </span>
                    <span className="text-[11.5px] font-mono tabular-nums text-text-muted shrink-0">
                      {lastPost ? formatUpdateTimestamp(lastPost.createdAt) : ''}
                    </span>
                  </div>

                  <p className="text-[13px] text-text-secondary leading-snug line-clamp-2 break-words">
                    {loading ? 'Загрузка обновлений…' : lastPostPreview}
                  </p>
                </div>

                <ChevronRight
                  className="w-4 h-4 text-text-muted shrink-0"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </button>
            </Card>

            {/* Single Clean Direct Messages Status Card */}
            <Card as="section" aria-label="Личная переписка" className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-subcard bg-elevated border border-border-subtle flex items-center justify-center text-gold shrink-0">
                  <Construction className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-text-primary">
                    <span>Личные чаты</span>
                    <span className="text-[12px] font-normal text-text-muted">· В разработке</span>
                  </div>
                  <p className="text-[13px] text-text-muted leading-relaxed">
                    Позже здесь появятся личные диалоги с друзьями и соперниками после партий.
                  </p>
                </div>
              </div>

              <div className="pt-1 border-t border-border-divider flex items-center justify-between gap-3">
                <span className="text-[12px] text-text-muted">
                  Список игроков доступен в разделе «Друзья»
                </span>
                <Link
                  to="/friends"
                  className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-control text-[13px] font-medium text-accent-text hover:bg-accent-surface transition-colors whitespace-nowrap shrink-0 focus-ring"
                >
                  <span>Друзья</span>
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                </Link>
              </div>
            </Card>
          </div>
        ) : (
          <Card
            as="section"
            noPadding
            aria-label="Канал DevTeam"
            className="flex flex-col h-[calc(100dvh-134px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-116px)] min-h-[420px] overflow-hidden"
          >
            {/* Mobile Channel Top Bar */}
            <div className="px-2 py-2 border-b border-border-divider flex items-center justify-between gap-2 shrink-0 bg-surface">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={closeMobileChannel}
                  aria-label="Назад к списку каналов"
                  className="min-w-[44px] min-h-[44px] rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-elevated active:bg-elevated transition-colors cursor-pointer shrink-0 focus-ring"
                >
                  <ArrowLeft className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
                </button>

                <span className="w-9 h-9 rounded-full bg-accent-surface border border-border-accent flex items-center justify-center text-accent shrink-0">
                  <Megaphone className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                </span>

                <div className="min-w-0 pl-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[15px] font-semibold text-text-primary truncate">
                      DevTeam
                    </h2>
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-[4px] bg-accent text-[#0C0D10] inline-flex items-center justify-center shrink-0"
                    >
                      <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                    </span>
                  </div>
                  <p className="text-[11.5px] text-text-muted truncate">
                    Официальный канал · {formatRuPostsCount(posts.length)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInChatSearchOpen((prev) => !prev)}
                aria-label="Поиск по обновлениям"
                aria-pressed={inChatSearchOpen}
                className={`min-w-[44px] min-h-[44px] rounded-control flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-ring ${
                  inChatSearchOpen
                    ? 'bg-accent-surface text-accent-text'
                    : 'text-text-secondary hover:text-text-primary hover:bg-elevated'
                }`}
              >
                <Search className="w-[18px] h-[18px]" strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>

            {inChatSearchOpen && (
              <div className="px-3 py-2 border-b border-border-divider bg-sidebar/60 shrink-0">
                <Input
                  value={inChatSearchQuery}
                  onChange={(e) => setInChatSearchQuery(e.target.value)}
                  placeholder="Найти в обновлениях…"
                  aria-label="Найти в обновлениях DevTeam"
                  size="sm"
                  leftIcon={<Search className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  rightAction={
                    inChatSearchQuery ? (
                      <button
                        type="button"
                        onClick={() => setInChatSearchQuery('')}
                        aria-label="Сбросить поиск"
                        className="w-7 h-7 flex items-center justify-center text-text-muted hover:text-text-primary cursor-pointer"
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
                className="mx-3 mt-2.5 px-3 py-2 rounded-subcard bg-warning/10 border border-warning/35 flex items-start gap-2 text-[12px] text-warning shrink-0"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Таблица <span className="font-mono">public.devteam_updates</span> ещё не создана в Supabase.
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mx-3 mt-2.5 px-3 py-2 rounded-subcard bg-danger/10 border border-danger/35 flex items-center gap-2 text-[12px] text-[#f08b8b] shrink-0"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Scrollable Mobile Feed */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3.5 space-y-3">
              {loading ? (
                <div className="h-full flex items-center justify-center gap-2 text-[13px] text-text-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-accent-text" />
                  <span>Загрузка обновлений…</span>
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
                          ? 'Напишите ниже, что обновилось на платформе.'
                          : 'Здесь появятся официальные новости об обновлениях Chessium.'
                    }
                  />
                </div>
              ) : (
                visiblePosts.map((post) => (
                  <article
                    key={post.id}
                    className="rounded-2xl rounded-tl-sm bg-elevated border border-border-subtle/80 px-3.5 py-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent-text">
                        <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>DevTeam</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono tabular-nums text-text-muted">
                          {formatUpdateTimestamp(post.createdAt)}
                        </span>
                        {canPublish && (
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            aria-label="Удалить обновление"
                            className="min-w-[36px] min-h-[36px] -my-1.5 -mr-1.5 flex items-center justify-center rounded-control text-text-muted hover:text-[#f08b8b] hover:bg-danger/10 transition-colors cursor-pointer focus-ring"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[14px] text-text-secondary leading-relaxed whitespace-pre-wrap break-words">
                      {renderFormattedPostBody(post.body)}
                    </p>
                  </article>
                ))
              )}
              <div ref={mobileMessagesEndRef} />
            </div>

            {/* Mobile Channel Bottom Footer / Composer */}
            {isAdminLoading ? (
              <div className="px-3.5 py-3 border-t border-border-divider bg-sidebar/70 text-[12px] text-text-muted flex items-center gap-2 shrink-0">
                <Loader2 className="w-4 h-4 animate-spin text-accent-text shrink-0" aria-hidden="true" />
                <span>Проверка прав доступа…</span>
              </div>
            ) : canPublish ? (
              <form
                onSubmit={(e) => void handleSubmit(e, 'mobile')}
                className="p-2.5 border-t border-border-divider bg-surface shrink-0"
              >
                <div className="relative flex items-center gap-1.5 rounded-subcard bg-sidebar border border-border-subtle pl-3 pr-1.5 py-1 focus-within:border-border-accent transition-colors">
                  <input
                    ref={mobileComposerInputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Написать обновление…"
                    aria-label="Написать обновление пользователям от DevTeam"
                    disabled={publishing}
                    className="flex-1 min-w-0 min-h-[40px] bg-transparent text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
                  />

                  <div ref={mobileEmojiContainerRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setEmojiMenuOpen((prev) => !prev)}
                      aria-label="Добавить эмодзи"
                      aria-expanded={emojiMenuOpen}
                      className="min-w-[40px] min-h-[40px] rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors cursor-pointer focus-ring"
                    >
                      <Smile className="w-[18px] h-[18px]" strokeWidth={1.85} aria-hidden="true" />
                    </button>

                    {emojiMenuOpen && (
                      <div
                        role="dialog"
                        aria-label="Быстрые эмодзи"
                        className="absolute bottom-12 right-0 p-1.5 rounded-subcard bg-surface border border-border-strong shadow-xl flex items-center gap-1 z-30"
                      >
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setDraft((prev) => `${prev}${emoji}`);
                              setEmojiMenuOpen(false);
                              mobileComposerInputRef.current?.focus();
                            }}
                            className="w-10 h-10 rounded-control hover:bg-elevated flex items-center justify-center text-[18px] cursor-pointer transition-colors"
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
                    className="min-w-[42px] min-h-[42px] rounded-control bg-accent hover:bg-accent-hover disabled:opacity-45 disabled:pointer-events-none text-[#0C0D10] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-ring"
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
              <div className="px-3.5 py-2.5 border-t border-border-divider bg-sidebar/70 text-[12px] text-text-muted flex items-center gap-2 shrink-0">
                <ShieldCheck className="w-4 h-4 text-accent-text shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">
                  Публиковать новости может только команда DevTeam
                </span>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP EXPERIENCE (lg+): Preserved 2-Column Workspace                */}
      {/* ===================================================================== */}
      <div className="hidden lg:block space-y-4">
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
          className="rounded-subcard bg-surface border border-border-subtle px-4 py-3 flex items-start gap-3 text-[13px] text-text-secondary"
        >
          <Construction className="w-4 h-4 text-gold shrink-0 mt-0.5" strokeWidth={1.9} aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-semibold text-text-primary">
              Раздел личных сообщений находится в разработке.
            </span>{' '}
            Сейчас здесь открыт только официальный канал <span className="font-semibold text-accent-text">DevTeam</span>, в котором команда разработки публикует новости и обновления платформы для всех игроков.
          </p>
        </div>

        <div className="grid grid-cols-[320px_minmax(0,1fr)] gap-4 items-stretch">
          {/* Left Column: Only DevTeam Channel */}
          <Card
            as="section"
            noPadding
            aria-label="Каналы"
            className="flex flex-col h-[540px] overflow-hidden justify-between"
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
                    {lastPostPreview}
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
            className="flex flex-col h-[540px] overflow-hidden"
          >
            {/* Chat Header */}
            <div className="px-5 py-3.5 border-b border-border-divider flex items-center justify-between gap-3">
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
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-3.5">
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
                    <div className="max-w-[78%] rounded-2xl rounded-tl-sm bg-elevated border border-border-subtle/80 px-4 py-3 space-y-1.5">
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
                      <p className="text-[13.5px] text-text-secondary leading-relaxed whitespace-pre-wrap break-words">
                        {renderFormattedPostBody(post.body)}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={desktopMessagesEndRef} />
            </div>

            {/* Footer: Admin Broadcast Composer or Read-Only Notice */}
            {isAdminLoading ? (
              <div className="px-4 py-3 border-t border-border-divider bg-sidebar/60 text-[12px] text-text-muted flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-accent-text shrink-0" aria-hidden="true" />
                <span>Проверка прав доступа...</span>
              </div>
            ) : canPublish ? (
              <form
                onSubmit={(e) => void handleSubmit(e, 'desktop')}
                className="p-3.5 border-t border-border-divider space-y-2"
              >
                <div className="relative flex items-center gap-2 rounded-card bg-sidebar border border-border-subtle px-3 py-1.5 focus-within:border-border-accent transition-colors">
                  <input
                    ref={desktopComposerInputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Написать обновление пользователям от DevTeam..."
                    aria-label="Написать обновление пользователям от DevTeam"
                    disabled={publishing}
                    className="flex-1 min-w-0 bg-transparent text-[13.5px] text-text-primary placeholder:text-text-muted focus:outline-none py-1.5"
                  />

                  <div ref={desktopEmojiContainerRef} className="relative shrink-0">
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
                              desktopComposerInputRef.current?.focus();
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
    </>
  );
};
