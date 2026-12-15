import type {IncomingMessage, ServerResponse} from 'node:http';
import {
  autofillLessonTextsWithAi,
  autofillPuzzleWithAi,
  generateCourseWithAi,
  generateLessonsWithAi,
  generatePuzzlesWithAi,
  getGeminiPoolStatus,
  mapGeminiError,
} from '../../../server/crmAiService.ts';

export const config = {
  maxDuration: 60,
};

interface ServerlessReq extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes extends ServerResponse {
  status?: (code: number) => ServerlessRes | void;
  json?: (payload: unknown) => void;
}

function sendJson(res: ServerlessRes, statusCode: number, payload: unknown): void {
  const safeCode =
    Number.isInteger(statusCode) && statusCode >= 200 && statusCode <= 599 ? statusCode : 500;
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(safeCode);
    if (target && typeof target.json === 'function') {
      target.json(payload);
      return;
    }
  }
  res.statusCode = safeCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ServerlessReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export default async function handler(
  req: ServerlessReq,
  res: ServerlessRes
): Promise<void> {
  const rawAction = req.query?.action;
  const fromQuery = Array.isArray(rawAction) ? rawAction[0] : rawAction;
  const fromUrl = (req.url ?? '').split('?')[0].split('/').filter(Boolean).pop();
  const action = (fromQuery ?? fromUrl ?? '').trim();

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    if (action === 'status' && req.method === 'GET') {
      sendJson(res, 200, getGeminiPoolStatus());
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, {error: `Метод ${req.method ?? 'UNKNOWN'} не поддерживается.`});
      return;
    }

    const body = await readJsonBody(req);
    if (action === 'generate-puzzles') {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (prompt.length < 3) {
        sendJson(res, 400, {error: 'Опишите тему или идею задачи (минимум 3 символа).'});
        return;
      }
      const result = await generatePuzzlesWithAi({
        prompt,
        count: typeof body.count === 'number' ? body.count : undefined,
        difficulty: typeof body.difficulty === 'string' ? body.difficulty : undefined,
        category: typeof body.category === 'string' ? body.category : undefined,
        currentFen: typeof body.currentFen === 'string' ? body.currentFen : undefined,
        useCurrentPosition: Boolean(body.useCurrentPosition),
      });
      sendJson(res, 200, result);
      return;
    }

    if (action === 'autofill-puzzle') {
      const fen = typeof body.fen === 'string' ? body.fen.trim() : '';
      if (!fen) {
        sendJson(res, 400, {error: 'Укажите FEN-позицию для автозаполнения.'});
        return;
      }
      const result = await autofillPuzzleWithAi({
        fen,
        solutionMoves: Array.isArray(body.solutionMoves)
          ? body.solutionMoves.filter((m): m is string => typeof m === 'string')
          : undefined,
        pgnContext: typeof body.pgnContext === 'string' ? body.pgnContext : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });
      sendJson(res, 200, result);
      return;
    }

    if (action === 'generate-lessons') {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (prompt.length < 3) {
        sendJson(res, 400, {error: 'Опишите тему урока (минимум 3 символа).'});
        return;
      }
      const result = await generateLessonsWithAi({
        prompt,
        courseTitle: typeof body.courseTitle === 'string' ? body.courseTitle : undefined,
        courseCategory: typeof body.courseCategory === 'string' ? body.courseCategory : undefined,
        courseLevel: typeof body.courseLevel === 'string' ? body.courseLevel : undefined,
        existingLessonTitles: Array.isArray(body.existingLessonTitles)
          ? body.existingLessonTitles.filter((t): t is string => typeof t === 'string')
          : undefined,
        lessonCount: typeof body.lessonCount === 'number' ? body.lessonCount : undefined,
        stepsPerLesson: typeof body.stepsPerLesson === 'number' ? body.stepsPerLesson : undefined,
      });
      sendJson(res, 200, result);
      return;
    }

    if (action === 'generate-course') {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (prompt.length < 3) {
        sendJson(res, 400, {error: 'Опишите тему и цель курса (минимум 3 символа).'});
        return;
      }
      const result = await generateCourseWithAi({
        prompt,
        category: typeof body.category === 'string' ? body.category : undefined,
        lessonCount: typeof body.lessonCount === 'number' ? body.lessonCount : undefined,
        stepsPerLesson: typeof body.stepsPerLesson === 'number' ? body.stepsPerLesson : undefined,
      });
      sendJson(res, 200, result);
      return;
    }

    if (action === 'autofill-lesson') {
      const steps = Array.isArray(body.steps) ? body.steps : [];
      if (steps.length === 0) {
        sendJson(res, 400, {error: 'Передайте хотя бы один шаг урока.'});
        return;
      }
      const result = await autofillLessonTextsWithAi({
        courseTitle: typeof body.courseTitle === 'string' ? body.courseTitle : undefined,
        courseCategory: typeof body.courseCategory === 'string' ? body.courseCategory : undefined,
        orientation: body.orientation === 'b' ? 'b' : 'w',
        steps: steps as Array<{
          fen: string;
          expectedMoves: string[];
          opponentReplySan?: string;
          instruction?: string;
        }>,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      });
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, {error: `Неизвестный AI-маршрут: ${action}`});
  } catch (err) {
    const mapped = mapGeminiError(err);
    sendJson(res, mapped.statusCode, {error: mapped.message});
  }
}
