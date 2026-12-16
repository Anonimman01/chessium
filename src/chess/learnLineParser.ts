import {Chess} from 'chess.js';
import type {BoardOrientation} from './boardHelpers';
import type {LearnHintArrow} from './learnTypes';

export interface LineRecordedStep {
  id?: string;
  fen: string;
  expectedMoves: string[];
  opponentReplySan: string;
  hintArrows: LearnHintArrow[];
  instruction: string;
  hintText: string;
  successNote: string;
}

export interface BuildLineStepsResult {
  steps: LineRecordedStep[];
  fenAfterLine: string;
  lastMove: {from: string; to: string} | null;
  sideToMove: 'w' | 'b';
  setupMoveSan: string | null;
}

export function buildDefaultStepInstruction(
  stepIndex: number,
  orientation: BoardOrientation
): string {
  return `Найдите сильнейший ход ${orientation === 'w' ? 'белых' : 'чёрных'} (шаг ${stepIndex + 1}).`;
}

export function buildLessonStepsFromLine(params: {
  startFen: string;
  movesSan: string[];
  orientation: BoardOrientation;
  existingSteps?: Array<{
    id?: string;
    instruction?: string;
    hintText?: string;
    successNote?: string;
    expectedMoves?: string[];
  }>;
}): BuildLineStepsResult {
  const chess = new Chess(params.startFen);
  const played: Array<{
    fenBefore: string;
    san: string;
    from: string;
    to: string;
    color: 'w' | 'b';
    fenAfter: string;
  }> = [];

  for (const rawMove of params.movesSan) {
    const fenBefore = chess.fen();
    const mv = chess.move(rawMove);
    if (!mv) break;
    played.push({
      fenBefore,
      san: mv.san,
      from: mv.from,
      to: mv.to,
      color: mv.color,
      fenAfter: chess.fen(),
    });
  }

  let cursor = 0;
  let setupMoveSan: string | null = null;
  if (played.length > 0 && played[0].color !== params.orientation) {
    setupMoveSan = played[0].san;
    cursor = 1;
  }

  const steps: LineRecordedStep[] = [];
  while (cursor < played.length) {
    const studentMove = played[cursor];
    const replyMove =
      cursor + 1 < played.length && played[cursor + 1].color !== params.orientation
        ? played[cursor + 1]
        : null;

    const existing = params.existingSteps?.[steps.length];
    const extraExpected = (existing?.expectedMoves ?? []).filter(
      (m) => m && m !== studentMove.san
    );

    steps.push({
      id: existing?.id,
      fen: studentMove.fenBefore,
      expectedMoves: [studentMove.san, ...extraExpected],
      opponentReplySan: replyMove?.san ?? '',
      hintArrows: [{from: studentMove.from, to: studentMove.to, color: '#66B85A'}],
      instruction: existing?.instruction ?? '',
      hintText: existing?.hintText ?? '',
      successNote: existing?.successNote ?? '',
    });

    cursor += replyMove ? 2 : 1;
  }

  const lastPlayed = played[played.length - 1] ?? null;

  return {
    steps,
    fenAfterLine: chess.fen(),
    lastMove: lastPlayed ? {from: lastPlayed.from, to: lastPlayed.to} : null,
    sideToMove: chess.turn(),
    setupMoveSan,
  };
}

function stripPgnMetadataAndComments(raw: string): {
  headerFen: string | null;
  moveTokens: string[];
} {
  let headerFen: string | null = null;
  const fenMatch = raw.match(/\[FEN\s+"([^"]+)"\]/i);
  if (fenMatch && fenMatch[1]) {
    headerFen = fenMatch[1].trim();
  }

  // Remove PGN tag pairs
  let cleaned = raw.replace(/\[[^\]]*\]/g, ' ');
  // Remove {...} comments and ; line comments
  cleaned = cleaned.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  // Remove nested (...) variations iteratively
  let prev = '';
  while (prev !== cleaned) {
    prev = cleaned;
    cleaned = cleaned.replace(/\([^()]*\)/g, ' ');
  }
  // Remove NAGs ($1, $2), move numbers (1., 12...), and game results
  cleaned = cleaned
    .replace(/\$\d+/g, ' ')
    .replace(/\b\d+\.+/g, ' ')
    .replace(/(?:^|\s)(?:1-0|0-1|1\/2-1\/2|\*)(?=$|\s)/g, ' ');

  const moveTokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim().replace(/[!?]+$/g, ''))
    .filter(Boolean);

  return {headerFen, moveTokens};
}

export function parsePgnOrMovesToLessonLine(params: {
  input: string;
  orientation: BoardOrientation;
  fallbackStartFen?: string;
}):
  | {
      ok: true;
      startFen: string;
      movesSan: string[];
      result: BuildLineStepsResult;
    }
  | {ok: false; error: string} {
  const trimmed = params.input.trim();
  if (!trimmed) {
    return {ok: false, error: 'Вставьте ходы партии (например: 1. e4 e5 2. Nf3 Nc6) или PGN.'};
  }

  const {headerFen, moveTokens} = stripPgnMetadataAndComments(trimmed);
  const startFen = headerFen || params.fallbackStartFen || new Chess().fen();

  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    return {ok: false, error: 'Некорректная стартовая FEN-позиция в PGN.'};
  }

  if (moveTokens.length === 0) {
    return {ok: false, error: 'Не удалось найти ходы в вставленном тексте.'};
  }

  const movesSan: string[] = [];
  for (let i = 0; i < moveTokens.length; i += 1) {
    const token = moveTokens[i];
    try {
      const mv = chess.move(token);
      if (!mv) {
        return {
          ok: false,
          error: `Невозможный ход «${token}» (полуход #${i + 1}). Проверьте текст партии или стартовый FEN.`,
        };
      }
      movesSan.push(mv.san);
    } catch {
      return {
        ok: false,
        error: `Невозможный ход «${token}» (полуход #${i + 1}). Проверьте текст партии или стартовый FEN.`,
      };
    }
  }

  const result = buildLessonStepsFromLine({
    startFen,
    movesSan,
    orientation: params.orientation,
  });

  if (result.steps.length === 0) {
    return {
      ok: false,
      error:
        'Для выбранной стороны ученика не найдено ни одного хода. Сделайте ещё один ход или смените сторону ученика.',
    };
  }

  return {
    ok: true,
    startFen,
    movesSan,
    result,
  };
}

export function formatLineMovesPreview(startFen: string, movesSan: string[]): string {
  if (movesSan.length === 0) return '';
  try {
    const chess = new Chess(startFen);
    const parts: string[] = [];
    let moveNum = chess.moveNumber();
    for (let i = 0; i < movesSan.length; i += 1) {
      const turn = chess.turn();
      const mv = chess.move(movesSan[i]);
      if (!mv) break;
      if (turn === 'w') {
        parts.push(`${moveNum}. ${mv.san}`);
      } else if (i === 0) {
        parts.push(`${moveNum}... ${mv.san}`);
        moveNum += 1;
      } else {
        parts.push(mv.san);
        moveNum += 1;
      }
    }
    return parts.join(' ');
  } catch {
    return movesSan.join(' ');
  }
}
