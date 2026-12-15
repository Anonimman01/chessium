export interface DatabaseGameEntry {
  id: string;
  category: 'opening' | 'master';
  title: string;
  subtitle: string;
  eco?: string;
  year?: string;
  pgn: string;
}

export const ANALYSIS_DATABASE_ENTRIES: DatabaseGameEntry[] = [
  {
    id: 'opening-ruy-lopez',
    category: 'opening',
    title: 'Испанская партия (Руи Лопес)',
    subtitle: 'Классическая борьба за центр и долговременное давление',
    eco: 'C84',
    pgn: `[Event "Дебютная теория: Испанская партия"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 *`,
  },
  {
    id: 'opening-sicilian-najdorf',
    category: 'opening',
    title: 'Сицилианская защита: Вариант Найдорфа',
    subtitle: 'Динамичная контригра чёрных и острая борьба на обоих флангах',
    eco: 'B90',
    pgn: `[Event "Дебютная теория: Сицилианская защита"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 *`,
  },
  {
    id: 'opening-queens-gambit',
    category: 'opening',
    title: 'Ферзевый гамбит (Отказанный)',
    subtitle: 'Стратегическое давление по линии c и борьба за поле e4',
    eco: 'D37',
    pgn: `[Event "Дебютная теория: Ферзевый гамбит"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 Be7 5. Bf4 O-O 6. e3 c5 7. dxc5 Bxc5 *`,
  },
  {
    id: 'opening-caro-kann',
    category: 'opening',
    title: 'Защита Каро-Канн',
    subtitle: 'Надёжная пешечная структура с выводом белопольного слона',
    eco: 'B12',
    pgn: `[Event "Дебютная теория: Защита Каро-Канн"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 c6 2. d4 d5 3. e5 Bf5 4. Nf3 e6 5. Be2 Nd7 6. O-O Ne7 *`,
  },
  {
    id: 'opening-london-system',
    category: 'opening',
    title: 'Лондонская система',
    subtitle: 'Универсальная схема развития белых с прочной пирамидой пешек',
    eco: 'D02',
    pgn: `[Event "Дебютная теория: Лондонская система"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. d4 d5 2. Nf3 Nf6 3. Bf4 e6 4. e3 c5 5. c3 Nc6 6. Nbd2 Bd6 7. Bg3 *`,
  },
  {
    id: 'opening-italian-game',
    category: 'opening',
    title: 'Итальянская партия: Тишайшая игра',
    subtitle: 'Быстрая фигурная игра и давление на пункт f7',
    eco: 'C50',
    pgn: `[Event "Дебютная теория: Итальянская партия"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O a6 7. Bb3 *`,
  },
  {
    id: 'opening-french-winawer',
    category: 'opening',
    title: 'Французская защита: Вариант Винавера',
    subtitle: 'Обоюдные шансы со связкой коня c3 и подрывом центра',
    eco: 'C15',
    pgn: `[Event "Дебютная теория: Французская защита"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 *`,
  },
  {
    id: 'opening-sicilian-dragon',
    category: 'opening',
    title: 'Сицилианская защита: Вариант дракона',
    subtitle: 'Мощный чернопольный слон на g7 и разносторонние рокировки',
    eco: 'B70',
    pgn: `[Event "Дебютная теория: Вариант дракона"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 O-O 8. Qd2 Nc6 *`,
  },
  {
    id: 'opening-nimzo-indian',
    category: 'opening',
    title: 'Защита Нимцовича',
    subtitle: 'Гибкий контроль центра чёрными через связку коня c3',
    eco: 'E20',
    pgn: `[Event "Дебютная теория: Защита Нимцовича"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O 5. Bd3 d5 6. Nf3 c5 *`,
  },
  {
    id: 'opening-kings-indian',
    category: 'opening',
    title: 'Староиндийская защита',
    subtitle: 'Контратака на королевском фланге против пешечного центра белых',
    eco: 'E60',
    pgn: `[Event "Дебютная теория: Староиндийская защита"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2 e5 7. O-O Nc6 *`,
  },
  {
    id: 'opening-grunfeld',
    category: 'opening',
    title: 'Защита Грюнфельда',
    subtitle: 'Активное фигурное давление на центр d4–e4',
    eco: 'D80',
    pgn: `[Event "Дебютная теория: Защита Грюнфельда"]
[Site "Chessium База"]
[Date "2026.12.01"]
[White "Белые"]
[Black "Чёрные"]
[Result "*"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7 *`,
  },
  {
    id: 'master-morphy-opera',
    category: 'master',
    title: 'Морфи — Консультанты (Оперная партия)',
    subtitle: 'Эталон быстрого развития и жертвы ради матовой атаки',
    eco: 'C41',
    year: '1858',
    pgn: `[Event "Париж (Оперная партия)"]
[Site "Париж"]
[Date "1858.11.02"]
[White "Пол Морфи"]
[Black "Герцог Брауншвейгский и граф Изуар"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'master-anderssen-immortal',
    category: 'master',
    title: 'Андерсен — Кизерицкий (Бессмертная)',
    subtitle: 'Легендарная комбинация с жертвой обеих ладей и ферзя',
    eco: 'C33',
    year: '1851',
    pgn: `[Event "Бессмертная партия"]
[Site "Лондон"]
[Date "1851.06.21"]
[White "Адольф Андерсен"]
[Black "Лионель Кизерицкий"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`,
  },
  {
    id: 'master-fischer-byrne',
    category: 'master',
    title: 'Д. Бирн — Р. Фишер (Партия века)',
    subtitle: 'Блестящая жертва ферзя 13-летнего Бобби Фишера',
    eco: 'D92',
    year: '1956',
    pgn: `[Event "Мемориал Розенвальда"]
[Site "Нью-Йорк"]
[Date "1956.10.17"]
[White "Дональд Бирн"]
[Black "Роберт Фишер"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
  },
  {
    id: 'master-kasparov-topalov',
    category: 'master',
    title: 'Каспаров — Топалов (Жемчужина Вейк-ан-Зее)',
    subtitle: 'Каскад жертв Гарри Каспарова с прорывом на королевский фланг',
    eco: 'B07',
    year: '1999',
    pgn: `[Event "Corus Chess"]
[Site "Вейк-ан-Зее"]
[Date "1999.01.20"]
[White "Гарри Каспаров"]
[Black "Веселин Топалов"]
[Result "1-0"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`,
  },
];

export interface PositionPresetEntry {
  id: string;
  label: string;
  description: string;
  fen: string;
}

export const POSITION_PRESETS: PositionPresetEntry[] = [
  {
    id: 'standard',
    label: 'Начальная',
    description: 'Стандартная расстановка',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  },
  {
    id: 'lucena',
    label: 'Позиция Лусены',
    description: 'Классический ладейный эндшпиль',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
  },
  {
    id: 'philidor',
    label: 'Защита Филидора',
    description: 'Ничейный барьер в ладейном эндшпиле',
    fen: '4k3/8/4P3/4K3/8/8/4r3/5R2 b - - 0 1',
  },
  {
    id: 'scholars',
    label: 'Детский мат (угроза)',
    description: 'Проверка защиты на пункте f7',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
  },
];
