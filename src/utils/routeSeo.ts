export interface RouteSeoMetadata {
  title: string;
  description: string;
  robots: string;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://chessium-uz.vercel.app';

const DEFAULT_SEO: RouteSeoMetadata = {
  title: 'Chessium UZ — Шахматы онлайн: игра, задачи и турниры',
  description:
    'Chessium UZ — бесплатная шахматная платформа Узбекистана. Играйте в шахматы онлайн с друзьями и ботами, решайте задачи, участвуйте в турнирах и разбирайте партии.',
  robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
};

const NOINDEX_ROBOTS = 'noindex, nofollow';

export function resolveRouteSeo(pathname: string): RouteSeoMetadata {
  const cleanPath = pathname.split('?')[0] || '/';

  if (cleanPath === '/' || cleanPath === '') {
    return DEFAULT_SEO;
  }
  if (cleanPath.startsWith('/play')) {
    return {
      title: 'Играть в шахматы онлайн — Chessium UZ',
      description:
        'Играйте в шахматы онлайн на Chessium UZ: пуля, блиц, рапид, партии с друзьями по ссылке или тренировка против движка.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/puzzles')) {
    return {
      title: 'Шахматные задачи и тактика — Chessium UZ',
      description:
        'Решайте тактические шахматные задачи с рейтингом, подсказками и комбинациями мата на платформе Chessium UZ.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/tournaments')) {
    return {
      title: 'Шахматные турниры онлайн — Chessium UZ',
      description:
        'Участвуйте в онлайн-турнирах по шахматам в Узбекистане на Chessium UZ: сетки, жеребьёвка и живые таблицы итогов.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/learn')) {
    return {
      title: 'Обучение шахматам и дебютам — Chessium UZ',
      description:
        'Изучайте шахматные дебюты, эндшпиль и базовую тактику с интерактивной доской и тренером на Chessium UZ.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/analysis')) {
    return {
      title: 'Анализ шахматных партий Stockfish — Chessium UZ',
      description:
        'Бесплатный компьютерный разбор шахматных партий с движком Stockfish: оценка ходов, ошибки, лучшие продолжения и PGN.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/rating')) {
    return {
      title: 'Рейтинг шахматистов — Chessium UZ',
      description:
        'Таблица лидеров и рейтинги игроков Chessium UZ по категориям пуля, блиц, рапид и тактические задачи.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/friends')) {
    return {
      title: 'Игроки и друзья онлайн — Chessium UZ',
      description:
        'Находите шахматистов из Узбекистана, добавляйте друзей и вызывайте соперников на онлайн-партию в Chessium UZ.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/player') || cleanPath.startsWith('/profile')) {
    return {
      title: 'Профиль шахматиста — Chessium UZ',
      description:
        'Статистика партий, рейтинг и достижения игрока на шахматной платформе Chessium UZ.',
      robots: cleanPath === '/profile' ? NOINDEX_ROBOTS : DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/privacy')) {
    return {
      title: 'Политика конфиденциальности — Chessium UZ',
      description: 'Правила обработки данных и конфиденциальности на платформе Chessium UZ.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (cleanPath.startsWith('/terms')) {
    return {
      title: 'Условия использования — Chessium UZ',
      description: 'Пользовательское соглашение и правила игры на платформе Chessium UZ.',
      robots: DEFAULT_SEO.robots,
    };
  }
  if (
    cleanPath.startsWith('/admin') ||
    cleanPath.startsWith('/settings') ||
    cleanPath.startsWith('/messages') ||
    cleanPath.startsWith('/login') ||
    cleanPath.startsWith('/register') ||
    cleanPath.startsWith('/forgot-password') ||
    cleanPath.startsWith('/reset-password')
  ) {
    return {
      title: 'Chessium UZ',
      description: DEFAULT_SEO.description,
      robots: NOINDEX_ROBOTS,
    };
  }

  return DEFAULT_SEO;
}

function upsertMetaTag(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(
    `meta[${attrName}="${attrValue}"]`
  );
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(url: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

export function resolveCanonicalUrl(pathname: string): string {
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    const isLocal =
      origin.includes('localhost') || origin.includes('127.0.0.1');
    if (!isLocal) {
      return `${origin}${normalizedPath}`;
    }
  }
  return `${DEFAULT_PUBLIC_ORIGIN}${normalizedPath}`;
}

export function applyRouteSeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const seo = resolveRouteSeo(pathname);
  const canonicalUrl = resolveCanonicalUrl(pathname);

  document.title = seo.title;
  upsertMetaTag('name', 'description', seo.description);
  upsertMetaTag('name', 'robots', seo.robots);
  upsertMetaTag('property', 'og:title', seo.title);
  upsertMetaTag('property', 'og:description', seo.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', seo.title);
  upsertMetaTag('name', 'twitter:description', seo.description);
  upsertCanonicalLink(canonicalUrl);
}
