import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  chunkStepsForAutofill,
  mapGeminiError,
  resolveThinkingLevelForModel,
  validateLessonDraft,
  validateLessonDraftPartial,
} from './crmAiService';

describe('crmAiService — partial lesson validation and timeout mapping', () => {
  it('keeps valid steps and pinpoints only failing step indices in partial validation', () => {
    const partial = validateLessonDraftPartial(
      {
        category: 'basics',
        title: 'Как ходят фигуры и первые задачи',
        summary: 'Знакомство с ходами фигур и базовой тактикой.',
        orientation: 'w',
        steps: [
          {
            sequentialFromPreviousStep: false,
            fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
            instruction: 'Сделайте ход пешкой вперёд.',
            hintText: 'Пешка может пойти на одно или два поля.',
            expectedMoves: ['e4'],
            opponentReplySan: '',
            successNote: 'Верно!',
          },
          {
            sequentialFromPreviousStep: false,
            fen: '4k3/8/8/8/8/8/8/4K1N1 w - - 0 1',
            instruction: 'Сыграйте конём нелегально (тест ошибки).',
            hintText: 'Тест.',
            expectedMoves: ['Ng8'],
            opponentReplySan: '',
            successNote: 'Нет.',
          },
          {
            sequentialFromPreviousStep: false,
            fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
            instruction: 'Выведите ладью по вертикали.',
            hintText: 'Ладья ходит по прямой.',
            expectedMoves: ['Ra8+'],
            opponentReplySan: 'Kd7',
            successNote: 'Отлично!',
          },
        ],
      },
      'basics'
    );

    assert.equal(partial.stepsByIndex.length, 3);
    assert.notEqual(partial.stepsByIndex[0], null);
    assert.equal(partial.stepsByIndex[1], null);
    assert.notEqual(partial.stepsByIndex[2], null);
    assert.equal(partial.failedSteps.length, 1);
    assert.equal(partial.failedSteps[0].index, 1);
  });

  it('preserves step when optional opponentReplySan is slightly invalid instead of failing whole step', () => {
    const res = validateLessonDraft(
      {
        category: 'openings',
        title: 'Первый шаг',
        summary: 'Тест.',
        orientation: 'w',
        steps: [
          {
            sequentialFromPreviousStep: false,
            fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            instruction: 'Откройте игру пешкой.',
            hintText: 'Сыграйте e4.',
            expectedMoves: ['e4'],
            opponentReplySan: 'Qh4',
            successNote: 'Отлично!',
          },
        ],
      },
      'openings'
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.lesson.steps[0].expectedMoves[0], 'e4');
    assert.equal(res.lesson.steps[0].opponentReplySan, undefined);
    assert.equal(res.warnings.length, 1);
  });

  it('maps timeout errors cleanly to HTTP 504 instead of 500/502', () => {
    const mapped = mapGeminiError(new Error('Таймаут запроса (gemini-4-hydrogen, 18с).'));
    assert.equal(mapped.statusCode, 504);
    assert.match(mapped.message, /Gemini/i);
  });

  it('never passes unsupported minimal thinking_level to Gemini 4 models', () => {
    assert.equal(resolveThinkingLevelForModel('gemini-4-hydrogen', 'minimal'), 'low');
    assert.equal(resolveThinkingLevelForModel('gemini-4-hydrogen', 'low'), 'low');
    assert.equal(resolveThinkingLevelForModel('gemini-4-hydrogen', 'medium'), 'medium');
    assert.equal(resolveThinkingLevelForModel('gemini-4-hydrogen', undefined), 'medium');
    assert.equal(resolveThinkingLevelForModel('gemini-3.5-flash-lite', 'minimal'), undefined);
  });

  it('validates 4-step sequential lesson even when fen is omitted on steps 2-4', () => {
    const res = validateLessonDraft(
      {
        category: 'openings',
        title: 'Дебют четырёх коней',
        summary: 'Базовое развитие фигур в открытом дебюте.',
        orientation: 'w',
        steps: [
          {
            sequentialFromPreviousStep: false,
            fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            instruction: 'Захватите центр королевской пешкой.',
            hintText: 'Двигайте пешку e2 на два поля.',
            expectedMoves: ['e4'],
            opponentReplySan: 'e5',
            successNote: 'Отлично!',
          },
          {
            sequentialFromPreviousStep: true,
            fen: '',
            instruction: 'Развейте королевского коня с атакой на пешку e5.',
            hintText: 'Конь с g1 идёт на f3.',
            expectedMoves: ['Nf3'],
            opponentReplySan: 'Nc6',
            successNote: 'Верно!',
          },
          {
            sequentialFromPreviousStep: true,
            fen: '',
            instruction: 'Выведите ферзевого коня на c3.',
            hintText: 'Конь с b1 развивается ближе к центру.',
            expectedMoves: ['Nc3'],
            opponentReplySan: 'Nf6',
            successNote: 'Позиция четырёх коней!',
          },
          {
            sequentialFromPreviousStep: true,
            fen: '',
            instruction: 'Выведите слона на активную диагональ b5.',
            hintText: 'Слон с f1 связывает коня c6.',
            expectedMoves: ['Bb5'],
            opponentReplySan: '',
            successNote: 'Прекрасно!',
          },
        ],
      },
      'openings'
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.lesson.steps.length, 4);
    assert.equal(res.lesson.steps[3].expectedMoves[0], 'Bb5');
    assert.match(res.lesson.steps[3].fen, /1B/);
  });

  it('splits 12+ autofill steps into compact chunks of 6 to avoid timeouts', () => {
    const twelve = Array.from({length: 12}, (_, i) => i + 1);
    const chunks12 = chunkStepsForAutofill(twelve, 6);
    assert.equal(chunks12.length, 2);
    assert.deepEqual(chunks12[0], [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(chunks12[1], [7, 8, 9, 10, 11, 12]);

    const thirteen = Array.from({length: 13}, (_, i) => i + 1);
    const chunks13 = chunkStepsForAutofill(thirteen, 6);
    assert.equal(chunks13.length, 3);
    assert.equal(chunks13[2].length, 1);
  });
});
