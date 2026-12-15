import {Chess} from 'chess.js';
import {StorageLike} from './localGameStorage';
import {
  LearnCategoryId,
  LearnCourseInput,
  LearnCourseRecord,
  LearnHintArrow,
  LearnLesson,
  LearnLessonInput,
  LearnProgressState,
  LearnStep,
  LearnStepInput,
} from './learnTypes';

export const LEARN_PROGRESS_KEY = 'chessium.learn_progress.v1';
export const LEARN_COURSES_STORAGE_KEY = 'chessium.learn_courses.v1';
export const LEARN_COURSES_SYNCED_IDS_KEY = 'chessium.learn_courses.synced_ids.v1';
export const LEARN_COURSES_UPDATED_EVENT = 'chessium:learn-courses-updated';

const VALID_CATEGORIES: ReadonlySet<LearnCategoryId> = new Set([
  'basics',
  'tactics',
  'openings',
  'endgame',
]);

export const DEFAULT_LEARN_PROGRESS: LearnProgressState = {
  completedLessonIds: [],
  lastOpenedLessonId: null,
  lastOpenedCourseId: null,
};

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function notifyLearnCoursesUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(LEARN_COURSES_UPDATED_EVENT));
  } catch {
    // ignore dispatch errors
  }
}

export function loadLearnProgress(
  storage: StorageLike | null = getDefaultStorage()
): LearnProgressState {
  if (!storage) return DEFAULT_LEARN_PROGRESS;
  try {
    const raw = storage.getItem(LEARN_PROGRESS_KEY);
    if (!raw) return DEFAULT_LEARN_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LearnProgressState>;
    const completedLessonIds = Array.isArray(parsed.completedLessonIds)
      ? parsed.completedLessonIds.filter((id): id is string => typeof id === 'string')
      : [];
    const lastOpenedLessonId =
      typeof parsed.lastOpenedLessonId === 'string' ? parsed.lastOpenedLessonId : null;
    const lastOpenedCourseId =
      typeof parsed.lastOpenedCourseId === 'string' ? parsed.lastOpenedCourseId : null;
    return {
      completedLessonIds: Array.from(new Set(completedLessonIds)),
      lastOpenedLessonId,
      lastOpenedCourseId,
    };
  } catch {
    return DEFAULT_LEARN_PROGRESS;
  }
}

export function saveLearnProgress(
  state: LearnProgressState,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function markLearnLessonCompleted(
  current: LearnProgressState,
  lessonId: string,
  courseId?: string | null,
  storage: StorageLike | null = getDefaultStorage()
): LearnProgressState {
  const nextCourseId =
    courseId !== undefined ? courseId : current.lastOpenedCourseId ?? null;
  if (current.completedLessonIds.includes(lessonId)) {
    const updated: LearnProgressState = {
      ...current,
      lastOpenedLessonId: lessonId,
      lastOpenedCourseId: nextCourseId,
    };
    saveLearnProgress(updated, storage);
    return updated;
  }
  const next: LearnProgressState = {
    completedLessonIds: [...current.completedLessonIds, lessonId],
    lastOpenedLessonId: lessonId,
    lastOpenedCourseId: nextCourseId,
  };
  saveLearnProgress(next, storage);
  return next;
}

export function validateAndBuildLearnStep(
  input: LearnStepInput
): {ok: true; step: LearnStep} | {ok: false; error: string} {
  const fen = (input.fen ?? '').trim();
  if (!fen) {
    return {ok: false, error: 'Укажите FEN-позицию для шага урока.'};
  }

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {ok: false, error: 'Некорректный формат FEN-позиции.'};
  }

  const instruction = (input.instruction ?? '').trim();
  if (instruction.length < 3) {
    return {ok: false, error: 'Добавьте текст задания для ученика (минимум 3 символа).'};
  }

  const cleanedExpected = Array.from(
    new Set(
      (input.expectedMoves ?? [])
        .map((m) => String(m).trim())
        .filter(Boolean)
    )
  );
  if (cleanedExpected.length === 0) {
    return {ok: false, error: 'Укажите хотя бы один правильный ход (например, на доске).'};
  }

  const legalMoves = chess.moves({verbose: true});
  let primaryMoveVerbose: (typeof legalMoves)[number] | null = null;
  const canonicalExpected: string[] = [];

  for (const rawMove of cleanedExpected) {
    const matched = legalMoves.find(
      (m) => m.san === rawMove || `${m.from}${m.to}${m.promotion ?? ''}` === rawMove
    );
    if (!matched) {
      return {
        ok: false,
        error: `Ход «${rawMove}» невозможен в выбранной позиции.`,
      };
    }
    if (!primaryMoveVerbose) primaryMoveVerbose = matched;
    if (!canonicalExpected.includes(matched.san)) {
      canonicalExpected.push(matched.san);
    }
  }

  const replyRaw = (input.opponentReplySan ?? '').trim();
  let canonicalReply: string | undefined;
  if (replyRaw && primaryMoveVerbose) {
    try {
      const afterPrimary = new Chess(chess.fen());
      afterPrimary.move(primaryMoveVerbose.san);
      const replyMove = afterPrimary.move(replyRaw);
      if (!replyMove) {
        return {
          ok: false,
          error: `Ответный ход соперника «${replyRaw}» невозможен после ${primaryMoveVerbose.san}.`,
        };
      }
      canonicalReply = replyMove.san;
    } catch {
      return {
        ok: false,
        error: `Ответный ход соперника «${replyRaw}» некорректен после ${primaryMoveVerbose.san}.`,
      };
    }
  }

  const hintArrows: LearnHintArrow[] | undefined =
    Array.isArray(input.hintArrows) && input.hintArrows.length > 0
      ? input.hintArrows.filter(
          (a) => typeof a.from === 'string' && typeof a.to === 'string' && a.from && a.to
        )
      : primaryMoveVerbose
        ? [{from: primaryMoveVerbose.from, to: primaryMoveVerbose.to, color: '#66B85A'}]
        : undefined;

  const hintText =
    (input.hintText ?? '').trim() ||
    (primaryMoveVerbose
      ? `Обратите внимание на ход фигурой с поля ${primaryMoveVerbose.from}.`
      : 'Посмотрите на активные возможности в позиции.');

  const successNote =
    (input.successNote ?? '').trim() ||
    `Верно! Сыгран точный ход ${canonicalExpected[0]}.`;

  return {
    ok: true,
    step: {
      id: input.id && input.id.trim() ? input.id.trim() : createId('step'),
      fen: chess.fen(),
      instruction,
      hintText,
      ...(hintArrows && hintArrows.length > 0 ? {hintArrows} : {}),
      expectedMoves: canonicalExpected,
      ...(canonicalReply ? {opponentReplySan: canonicalReply} : {}),
      successNote,
    },
  };
}

export function computeNextLearnStepFen(
  step: Pick<LearnStep, 'fen' | 'expectedMoves' | 'opponentReplySan'>
): string | null {
  try {
    const chess = new Chess(step.fen);
    const firstExpected = step.expectedMoves[0];
    if (!firstExpected) return null;
    const mv = chess.move(firstExpected);
    if (!mv) return null;
    if (step.opponentReplySan) {
      const reply = chess.move(step.opponentReplySan);
      if (!reply) return null;
    }
    return chess.fen();
  } catch {
    return null;
  }
}

export function validateAndBuildLearnLesson(
  input: LearnLessonInput
): {ok: true; lesson: LearnLesson} | {ok: false; error: string} {
  const title = (input.title ?? '').trim();
  if (title.length < 2) {
    return {ok: false, error: 'Название урока должно содержать не менее 2 символов.'};
  }
  const summary =
    (input.summary ?? '').trim() || 'Практический урок из курса Chessium.';
  const category: LearnCategoryId = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'tactics';
  const orientation = input.orientation === 'b' ? 'b' : 'w';

  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    return {ok: false, error: 'Добавьте в урок хотя бы один шаг с позицией и ходом.'};
  }

  const builtSteps: LearnStep[] = [];
  for (let i = 0; i < input.steps.length; i += 1) {
    const res = validateAndBuildLearnStep(input.steps[i]);
    if (!res.ok) {
      return {ok: false, error: `Шаг ${i + 1}: ${res.error}`};
    }
    builtSteps.push(res.step);
  }

  return {
    ok: true,
    lesson: {
      id: input.id && input.id.trim() ? input.id.trim() : createId('lesson'),
      category,
      title,
      summary,
      orientation,
      steps: builtSteps,
    },
  };
}

function isValidStepShape(step: unknown): step is LearnStep {
  if (!step || typeof step !== 'object' || Array.isArray(step)) return false;
  const s = step as Record<string, unknown>;
  if (
    typeof s.id !== 'string' ||
    !s.id.trim() ||
    typeof s.fen !== 'string' ||
    !s.fen.trim() ||
    typeof s.instruction !== 'string' ||
    !Array.isArray(s.expectedMoves) ||
    s.expectedMoves.length === 0
  ) {
    return false;
  }
  try {
    new Chess(s.fen);
    return true;
  } catch {
    return false;
  }
}

function isValidLessonShape(lesson: unknown): lesson is LearnLesson {
  if (!lesson || typeof lesson !== 'object' || Array.isArray(lesson)) return false;
  const l = lesson as Record<string, unknown>;
  return (
    typeof l.id === 'string' &&
    Boolean(l.id.trim()) &&
    typeof l.title === 'string' &&
    Boolean(l.title.trim()) &&
    typeof l.summary === 'string' &&
    (l.orientation === 'w' || l.orientation === 'b') &&
    typeof l.category === 'string' &&
    VALID_CATEGORIES.has(l.category as LearnCategoryId) &&
    Array.isArray(l.steps) &&
    l.steps.length > 0 &&
    l.steps.every(isValidStepShape)
  );
}

export function isValidLearnCourseRecord(course: unknown): course is LearnCourseRecord {
  if (!course || typeof course !== 'object' || Array.isArray(course)) return false;
  const c = course as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    Boolean(c.id.trim()) &&
    typeof c.title === 'string' &&
    Boolean(c.title.trim()) &&
    typeof c.description === 'string' &&
    typeof c.category === 'string' &&
    VALID_CATEGORIES.has(c.category as LearnCategoryId) &&
    typeof c.isPublished === 'boolean' &&
    Array.isArray(c.lessons) &&
    c.lessons.every(isValidLessonShape) &&
    typeof c.createdAt === 'string' &&
    typeof c.updatedAt === 'string'
  );
}

export function loadLearnCourses(
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LEARN_COURSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidLearnCourseRecord)
      .map((c) => ({
        ...c,
        levelLabel: typeof c.levelLabel === 'string' ? c.levelLabel : '',
      }));
  } catch {
    return [];
  }
}

export function saveLearnCourses(
  courses: LearnCourseRecord[],
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  const valid = courses.filter(isValidLearnCourseRecord);
  if (storage) {
    try {
      storage.setItem(LEARN_COURSES_STORAGE_KEY, JSON.stringify(valid));
      notifyLearnCoursesUpdated();
    } catch {
      // ignore storage quota errors
    }
  }
  return valid;
}

export function loadSyncedLearnCourseIds(
  storage: StorageLike | null = getDefaultStorage()
): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(LEARN_COURSES_SYNCED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    );
  } catch {
    return new Set();
  }
}

export function saveSyncedLearnCourseIds(
  ids: Iterable<string>,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const unique = Array.from(
      new Set(Array.from(ids).map((id) => id.trim()).filter(Boolean))
    );
    storage.setItem(LEARN_COURSES_SYNCED_IDS_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
}

export function markLearnCoursesSynced(
  courseIds: Iterable<string>,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const current = loadSyncedLearnCourseIds(storage);
  for (const id of courseIds) {
    if (typeof id === 'string' && id.trim()) {
      current.add(id.trim());
    }
  }
  saveSyncedLearnCourseIds(current, storage);
}

export function unmarkLearnCourseSynced(
  courseId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const current = loadSyncedLearnCourseIds(storage);
  if (current.delete(courseId)) {
    saveSyncedLearnCourseIds(current, storage);
  }
}

export function parseImportedLearnCoursesJson(
  rawText: string
): {ok: true; courses: LearnCourseRecord[]} | {ok: false; error: string} {
  try {
    const parsed: unknown = JSON.parse(rawText);
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? [parsed]
        : null;
    if (!items) {
      return {ok: false, error: 'Файл должен содержать JSON-объект курса или массив курсов.'};
    }
    const valid = items
      .filter(isValidLearnCourseRecord)
      .map((c) => ({
        ...c,
        levelLabel: typeof c.levelLabel === 'string' ? c.levelLabel : '',
      }));
    if (valid.length === 0) {
      return {ok: false, error: 'Не найдено корректных курсов в выбранном JSON-файле.'};
    }
    return {ok: true, courses: valid};
  } catch {
    return {ok: false, error: 'Некорректный формат JSON-файла.'};
  }
}

export function upsertLearnCourse(
  input: LearnCourseInput,
  storage: StorageLike | null = getDefaultStorage()
): {ok: true; course: LearnCourseRecord; courses: LearnCourseRecord[]} | {ok: false; error: string} {
  const title = (input.title ?? '').trim();
  if (title.length < 2) {
    return {ok: false, error: 'Название курса должно содержать не менее 2 символов.'};
  }
  const description = (input.description ?? '').trim();
  const category: LearnCategoryId = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'tactics';
  const levelLabel = (input.levelLabel ?? '').trim().slice(0, 60);
  const nowIso = new Date().toISOString();
  const current = loadLearnCourses(storage);
  const existing = input.id ? current.find((c) => c.id === input.id) : undefined;

  const course: LearnCourseRecord = existing
    ? {
        ...existing,
        title,
        description,
        category,
        levelLabel,
        isPublished:
          input.isPublished !== undefined ? input.isPublished : existing.isPublished,
        updatedAt: nowIso,
      }
    : {
        id: input.id && input.id.trim() ? input.id.trim() : createId('course'),
        title,
        description,
        category,
        levelLabel,
        isPublished: input.isPublished ?? true,
        lessons: [],
        createdBy: input.createdBy ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  const next = existing
    ? current.map((c) => (c.id === course.id ? course : c))
    : [course, ...current];

  const saved = saveLearnCourses(next, storage);
  return {ok: true, course, courses: saved};
}

export function deleteLearnCourse(
  courseId: string,
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  const next = loadLearnCourses(storage).filter((c) => c.id !== courseId);
  return saveLearnCourses(next, storage);
}

export function toggleLearnCoursePublished(
  courseId: string,
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  const nowIso = new Date().toISOString();
  const next = loadLearnCourses(storage).map((c) =>
    c.id === courseId ? {...c, isPublished: !c.isPublished, updatedAt: nowIso} : c
  );
  return saveLearnCourses(next, storage);
}

export function upsertLessonInCourse(
  courseId: string,
  lessonInput: LearnLessonInput,
  storage: StorageLike | null = getDefaultStorage()
):
  | {ok: true; course: LearnCourseRecord; lesson: LearnLesson; courses: LearnCourseRecord[]}
  | {ok: false; error: string} {
  const current = loadLearnCourses(storage);
  const course = current.find((c) => c.id === courseId);
  if (!course) {
    return {ok: false, error: 'Выбранный курс не найден.'};
  }

  const built = validateAndBuildLearnLesson({
    ...lessonInput,
    category: lessonInput.category || course.category,
  });
  if (!built.ok) {
    return built;
  }

  const exists = course.lessons.some((l) => l.id === built.lesson.id);
  const nextLessons = exists
    ? course.lessons.map((l) => (l.id === built.lesson.id ? built.lesson : l))
    : [...course.lessons, built.lesson];

  const updatedCourse: LearnCourseRecord = {
    ...course,
    lessons: nextLessons,
    updatedAt: new Date().toISOString(),
  };

  const saved = saveLearnCourses(
    current.map((c) => (c.id === courseId ? updatedCourse : c)),
    storage
  );

  return {ok: true, course: updatedCourse, lesson: built.lesson, courses: saved};
}

export function deleteLessonFromCourse(
  courseId: string,
  lessonId: string,
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  const nowIso = new Date().toISOString();
  const next = loadLearnCourses(storage).map((c) =>
    c.id === courseId
      ? {
          ...c,
          lessons: c.lessons.filter((l) => l.id !== lessonId),
          updatedAt: nowIso,
        }
      : c
  );
  return saveLearnCourses(next, storage);
}

export function moveLessonInCourse(
  courseId: string,
  lessonId: string,
  direction: 'up' | 'down',
  storage: StorageLike | null = getDefaultStorage()
): LearnCourseRecord[] {
  const nowIso = new Date().toISOString();
  const next = loadLearnCourses(storage).map((c) => {
    if (c.id !== courseId) return c;
    const idx = c.lessons.findIndex((l) => l.id === lessonId);
    if (idx === -1) return c;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= c.lessons.length) return c;
    const copy = [...c.lessons];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    return {
      ...c,
      lessons: copy,
      updatedAt: nowIso,
    };
  });
  return saveLearnCourses(next, storage);
}
