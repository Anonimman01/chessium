import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {LEARN_CATEGORIES, LEARN_LESSONS} from './learnCurriculum';
import {
  computeNextLearnStepFen,
  deleteLearnCourse,
  deleteLessonFromCourse,
  loadLearnCourses,
  moveLessonInCourse,
  toggleLearnCoursePublished,
  upsertLearnCourse,
  upsertLessonInCourse,
  validateAndBuildLearnStep,
} from './learnStorage';
import {StorageLike} from './localGameStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('learnCurriculum & learnStorage — CRM-driven courses and lessons', () => {
  it('has no preloaded hardcoded lessons and starts with empty courses list', () => {
    assert.equal(LEARN_CATEGORIES.length, 4);
    assert.equal(LEARN_LESSONS.length, 0);
    const storage = createMemoryStorage();
    assert.deepEqual(loadLearnCourses(storage), []);
  });

  it('validates step FEN, legal moves, opponent reply, and next step FEN calculation', () => {
    const invalidFen = validateAndBuildLearnStep({
      fen: 'not-a-valid-fen',
      instruction: 'Найдите ход',
      expectedMoves: ['e4'],
    });
    assert.equal(invalidFen.ok, false);

    const illegalMove = validateAndBuildLearnStep({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      instruction: 'Сыграйте пешкой',
      expectedMoves: ['e6'],
    });
    assert.equal(illegalMove.ok, false);

    const valid = validateAndBuildLearnStep({
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      instruction: 'Выведите слона в Итальянской партии',
      expectedMoves: ['f1c4'],
      opponentReplySan: 'Bc5',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.deepEqual(valid.step.expectedMoves, ['Bc4']);
      assert.equal(valid.step.opponentReplySan, 'Bc5');
      assert.deepEqual(valid.step.hintArrows, [
        {from: 'f1', to: 'c4', color: '#66B85A'},
      ]);
      const nextFen = computeNextLearnStepFen(valid.step);
      assert.ok(nextFen);
      assert.ok(nextFen!.includes(' w '));
    }
  });

  it('supports course CRUD, lesson CRUD, reordering, and publishing toggle', () => {
    const storage = createMemoryStorage();

    const created = upsertLearnCourse(
      {
        title: 'Тактика для начинающих',
        description: 'Базовые приёмы: вилки и связки',
        category: 'tactics',
        levelLabel: 'Начальный',
        isPublished: false,
      },
      storage
    );
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const courseId = created.course.id;
    assert.equal(loadLearnCourses(storage).length, 1);
    assert.equal(loadLearnCourses(storage)[0].isPublished, false);

    const toggled = toggleLearnCoursePublished(courseId, storage);
    assert.equal(toggled[0].isPublished, true);

    const l1 = upsertLessonInCourse(
      courseId,
      {
        category: 'tactics',
        title: 'Урок 1. Вилка конём',
        summary: 'Атакуем короля и ладью одновременно.',
        orientation: 'w',
        steps: [
          {
            fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
            instruction: 'Сделайте вилку конём',
            expectedMoves: ['Nc7+'],
            opponentReplySan: 'Kd7',
          },
        ],
      },
      storage
    );
    assert.equal(l1.ok, true);

    const l2 = upsertLessonInCourse(
      courseId,
      {
        category: 'tactics',
        title: 'Урок 2. Линейный мат',
        summary: 'Мат по 8-й горизонтали.',
        orientation: 'w',
        steps: [
          {
            fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
            instruction: 'Поставьте мат ладьёй',
            expectedMoves: ['Rd8#'],
          },
        ],
      },
      storage
    );
    assert.equal(l2.ok, true);
    if (!l1.ok || !l2.ok) return;

    const moved = moveLessonInCourse(courseId, l2.lesson.id, 'up', storage);
    assert.deepEqual(
      moved[0].lessons.map((l) => l.id),
      [l2.lesson.id, l1.lesson.id]
    );

    const afterDeleteLesson = deleteLessonFromCourse(courseId, l1.lesson.id, storage);
    assert.equal(afterDeleteLesson[0].lessons.length, 1);

    const afterDeleteCourse = deleteLearnCourse(courseId, storage);
    assert.equal(afterDeleteCourse.length, 0);
  });
});
