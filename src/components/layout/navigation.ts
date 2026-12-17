export type AppRoutePath =
  | '/'
  | '/play'
  | '/learn'
  | '/puzzles'
  | '/tournaments'
  | '/rating'
  | '/analysis'
  | '/friends'
  | '/messages'
  | '/settings';

export type NavIconName =
  | 'home'
  | 'play'
  | 'learn'
  | 'puzzles'
  | 'tournaments'
  | 'rating'
  | 'analysis'
  | 'friends'
  | 'messages'
  | 'settings'
  | 'admin';

export interface NavItemConfig {
  id: string;
  path: AppRoutePath;
  label: string;
  icon: NavIconName;
  exact?: boolean;
}

export interface NavSectionConfig {
  id: string;
  title: string;
  items: NavItemConfig[];
}

export interface RouteMeta {
  path: AppRoutePath;
  title: string;
  group: string;
}

export const SIDEBAR_SECTIONS: NavSectionConfig[] = [
  {
    id: 'main',
    title: 'Основное',
    items: [
      {id: 'home', path: '/', label: 'Главная', icon: 'home', exact: true},
      {id: 'play', path: '/play', label: 'Играть', icon: 'play'},
      {id: 'learn', path: '/learn', label: 'Обучение', icon: 'learn'},
      {id: 'puzzles', path: '/puzzles', label: 'Задачи', icon: 'puzzles'},
      {id: 'tournaments', path: '/tournaments', label: 'Турниры', icon: 'tournaments'},
    ],
  },
  {
    id: 'community',
    title: 'Сообщество',
    items: [
      {id: 'rating', path: '/rating', label: 'Рейтинг', icon: 'rating'},
      {id: 'friends', path: '/friends', label: 'Друзья', icon: 'friends'},
      {id: 'messages', path: '/messages', label: 'Сообщения', icon: 'messages'},
    ],
  },
  {
    id: 'tools',
    title: 'Инструменты',
    items: [{id: 'analysis', path: '/analysis', label: 'Анализ', icon: 'analysis'}],
  },
  {
    id: 'account',
    title: 'Аккаунт',
    items: [{id: 'settings', path: '/settings', label: 'Настройки', icon: 'settings'}],
  },
];

export const MOBILE_PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  {id: 'home', path: '/', label: 'Главная', icon: 'home', exact: true},
  {id: 'play', path: '/play', label: 'Играть', icon: 'play'},
  {id: 'puzzles', path: '/puzzles', label: 'Задачи', icon: 'puzzles'},
  {id: 'tournaments', path: '/tournaments', label: 'Турниры', icon: 'tournaments'},
];

export const MOBILE_MORE_NAV_ITEMS: NavItemConfig[] = [
  {id: 'learn', path: '/learn', label: 'Обучение', icon: 'learn'},
  {id: 'rating', path: '/rating', label: 'Рейтинг', icon: 'rating'},
  {id: 'analysis', path: '/analysis', label: 'Анализ', icon: 'analysis'},
  {id: 'friends', path: '/friends', label: 'Друзья', icon: 'friends'},
  {id: 'messages', path: '/messages', label: 'Сообщения', icon: 'messages'},
  {id: 'settings', path: '/settings', label: 'Настройки', icon: 'settings'},
];

export const ROUTE_META_LIST: RouteMeta[] = [
  {path: '/', title: 'Главная', group: 'Основное'},
  {path: '/play', title: 'Новая партия', group: 'Основное'},
  {path: '/learn', title: 'Обучение', group: 'Основное'},
  {path: '/puzzles', title: 'Тактические задачи', group: 'Основное'},
  {path: '/tournaments', title: 'Турниры', group: 'Основное'},
  {path: '/rating', title: 'Рейтинг', group: 'Сообщество'},
  {path: '/friends', title: 'Игроки и друзья', group: 'Сообщество'},
  {path: '/messages', title: 'Сообщения', group: 'Сообщество'},
  {path: '/analysis', title: 'Анализ партий', group: 'Инструменты'},
  {path: '/settings', title: 'Настройки', group: 'Аккаунт'},
];

export interface TopBarRouteMeta {
  path: string;
  title: string;
  group: string;
  isNotFound: boolean;
}

export function getRouteMeta(pathname: string): RouteMeta {
  const cleanPath = pathname.split('?')[0].split('#')[0] || '/';
  if (cleanPath === '/') {
    return ROUTE_META_LIST[0];
  }
  const matched = ROUTE_META_LIST.find(
    (item) => item.path !== '/' && (cleanPath === item.path || cleanPath.startsWith(`${item.path}/`))
  );
  return matched ?? ROUTE_META_LIST[0];
}

export function resolveTopBarRouteMeta(pathname: string): TopBarRouteMeta {
  const cleanPath = pathname.split('?')[0].split('#')[0] || '/';
  if (cleanPath === '/') {
    return {...ROUTE_META_LIST[0], isNotFound: false};
  }
  if (cleanPath === '/profile' || cleanPath.startsWith('/profile/')) {
    return {path: '/profile', title: 'Профиль игрока', group: 'Аккаунт', isNotFound: false};
  }
  if (cleanPath === '/player' || cleanPath.startsWith('/player/')) {
    return {path: '/player', title: 'Профиль игрока', group: 'Сообщество', isNotFound: false};
  }
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return {path: '/admin', title: 'Шахматная CRM', group: 'Управление', isNotFound: false};
  }
  if (cleanPath === '/login') {
    return {path: '/login', title: 'Вход', group: 'Аккаунт', isNotFound: false};
  }
  if (cleanPath === '/register') {
    return {path: '/register', title: 'Регистрация', group: 'Аккаунт', isNotFound: false};
  }
  if (cleanPath === '/forgot-password') {
    return {path: '/forgot-password', title: 'Восстановление пароля', group: 'Аккаунт', isNotFound: false};
  }
  if (cleanPath === '/reset-password') {
    return {path: '/reset-password', title: 'Новый пароль', group: 'Аккаунт', isNotFound: false};
  }
  if (cleanPath === '/privacy') {
    return {path: '/privacy', title: 'Политика конфиденциальности', group: 'Документы', isNotFound: false};
  }
  if (cleanPath === '/terms') {
    return {path: '/terms', title: 'Условия использования', group: 'Документы', isNotFound: false};
  }
  const matched = ROUTE_META_LIST.find(
    (item) => item.path !== '/' && (cleanPath === item.path || cleanPath.startsWith(`${item.path}/`))
  );
  if (matched) {
    return {...matched, isNotFound: false};
  }
  return {
    path: cleanPath,
    title: 'Страница не найдена',
    group: 'Навигация',
    isNotFound: true,
  };
}

export function isMoreMenuRoute(pathname: string): boolean {
  const cleanPath = pathname.split('?')[0].split('#')[0] || '/';
  return MOBILE_MORE_NAV_ITEMS.some(
    (item) => cleanPath === item.path || cleanPath.startsWith(`${item.path}/`)
  );
}
