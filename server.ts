import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import {register} from 'tsx/esm/api';

register();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const [
    {
      autofillLessonTextsWithAi,
      autofillPuzzleWithAi,
      generateCourseWithAi,
      generateLessonsWithAi,
      generatePuzzlesWithAi,
      getGeminiPoolStatus,
      mapGeminiError,
    },
    {attachChessGameWebSocketServer},
    {
      broadcastPushNotification,
      getPushServiceStatus,
      normalizePreferences,
      removePushSubscription,
      resolveOptionalSupabaseUserId,
      sanitizeInternalUrl,
      sendPushToEndpoint,
      updatePushSubscriptionPreferences,
      upsertPushSubscription,
      validateAndNormalizeSubscription,
      validatePushEndpoint,
      verifySupabaseAdminFromToken,
    },
  ] = await Promise.all([
    import('./server/crmAiService'),
    import('./server/gameRoomManager'),
    import('./server/pushService'),
  ]);

  const app = express();
  app.use(express.json({limit: '1mb'}));
  const httpServer = http.createServer(app);
  const {manager} = attachChessGameWebSocketServer(httpServer, '/ws');

  app.get('/api/health', (_req, res) => {
    const aiPool = getGeminiPoolStatus();
    res.json({
      ok: true,
      service: 'chessium-app',
      aiConfigured: aiPool.configured,
      aiPool,
      ...manager.getStats(),
    });
  });

  app.get('/api/crm/ai/status', (_req, res) => {
    res.json(getGeminiPoolStatus());
  });

  app.get('/api/admin/online-users', async (req, res) => {
    const authCheck = await verifySupabaseAdminFromToken(req.headers.authorization);
    if (!authCheck.ok) {
      const errorMessage =
        authCheck.statusCode === 403
          ? 'Доступ к списку онлайн-игроков разрешён только администраторам.'
          : authCheck.error;
      res.status(authCheck.statusCode).json({error: errorMessage});
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      onlineUsers: manager.getConnectedUsersSnapshot(),
      stats: manager.getStats(),
      serverNow: Date.now(),
    });
  });

  app.post('/api/crm/ai/generate-puzzles', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 3) {
      res.status(400).json({error: 'Опишите тему или идею задачи (минимум 3 символа).'});
      return;
    }
    try {
      const result = await generatePuzzlesWithAi({
        prompt,
        count: typeof req.body?.count === 'number' ? req.body.count : undefined,
        difficulty: typeof req.body?.difficulty === 'string' ? req.body.difficulty : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        currentFen: typeof req.body?.currentFen === 'string' ? req.body.currentFen : undefined,
        useCurrentPosition: Boolean(req.body?.useCurrentPosition),
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({error: mapped.message});
    }
  });

  app.post('/api/crm/ai/autofill-puzzle', async (req, res) => {
    const fen = typeof req.body?.fen === 'string' ? req.body.fen.trim() : '';
    if (!fen) {
      res.status(400).json({error: 'Укажите FEN-позицию для автозаполнения.'});
      return;
    }
    try {
      const result = await autofillPuzzleWithAi({
        fen,
        solutionMoves: Array.isArray(req.body?.solutionMoves)
          ? req.body.solutionMoves.filter((m: unknown): m is string => typeof m === 'string')
          : undefined,
        pgnContext: typeof req.body?.pgnContext === 'string' ? req.body.pgnContext : undefined,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({error: mapped.message});
    }
  });

  app.post('/api/crm/ai/generate-lessons', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 3) {
      res.status(400).json({error: 'Опишите тему урока (минимум 3 символа).'});
      return;
    }
    try {
      const result = await generateLessonsWithAi({
        prompt,
        courseTitle: typeof req.body?.courseTitle === 'string' ? req.body.courseTitle : undefined,
        courseCategory:
          typeof req.body?.courseCategory === 'string' ? req.body.courseCategory : undefined,
        courseLevel: typeof req.body?.courseLevel === 'string' ? req.body.courseLevel : undefined,
        existingLessonTitles: Array.isArray(req.body?.existingLessonTitles)
          ? req.body.existingLessonTitles.filter((t: unknown): t is string => typeof t === 'string')
          : undefined,
        lessonCount: typeof req.body?.lessonCount === 'number' ? req.body.lessonCount : undefined,
        stepsPerLesson:
          typeof req.body?.stepsPerLesson === 'number' ? req.body.stepsPerLesson : undefined,
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({error: mapped.message});
    }
  });

  app.post('/api/crm/ai/generate-course', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 3) {
      res.status(400).json({error: 'Опишите тему и цель курса (минимум 3 символа).'});
      return;
    }
    try {
      const result = await generateCourseWithAi({
        prompt,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        lessonCount: typeof req.body?.lessonCount === 'number' ? req.body.lessonCount : undefined,
        stepsPerLesson:
          typeof req.body?.stepsPerLesson === 'number' ? req.body.stepsPerLesson : undefined,
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({error: mapped.message});
    }
  });

  app.post('/api/crm/ai/autofill-lesson', async (req, res) => {
    const steps = Array.isArray(req.body?.steps) ? req.body.steps : [];
    if (steps.length === 0) {
      res.status(400).json({error: 'Передайте хотя бы один шаг урока.'});
      return;
    }
    try {
      const result = await autofillLessonTextsWithAi({
        courseTitle: typeof req.body?.courseTitle === 'string' ? req.body.courseTitle : undefined,
        courseCategory:
          typeof req.body?.courseCategory === 'string' ? req.body.courseCategory : undefined,
        orientation: req.body?.orientation === 'b' ? 'b' : 'w',
        steps,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      res.json(result);
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({error: mapped.message});
    }
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    const status = getPushServiceStatus();
    res.json({
      publicKey: status.publicKey,
      ephemeralKeys: status.ephemeralKeys,
      activeSubscriptions: status.activeSubscriptions,
    });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const subCheck = validateAndNormalizeSubscription(req.body?.subscription);
    if (!subCheck.ok) {
      res.status(400).json({error: subCheck.error});
      return;
    }

    const userId = await resolveOptionalSupabaseUserId(req.headers.authorization);
    const preferences = normalizePreferences(req.body?.preferences);
    const saved = upsertPushSubscription({
      subscription: subCheck.subscription,
      preferences,
      userId,
    });

    res.json({
      ok: true,
      endpoint: saved.endpoint,
      preferences: saved.preferences,
    });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const removed = removePushSubscription(endpointCheck.endpoint);
    res.json({ok: true, removed});
  });

  app.post('/api/push/preferences', (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const preferences = normalizePreferences(req.body?.preferences);
    const updated = updatePushSubscriptionPreferences(endpointCheck.endpoint, preferences);
    if (!updated) {
      res.status(404).json({error: 'Подписка не найдена. Переподключите пуш-уведомления.'});
      return;
    }
    res.json({ok: true, preferences});
  });

  app.post('/api/push/test', async (req, res) => {
    const endpointCheck = validatePushEndpoint(req.body?.endpoint);
    if (!endpointCheck.ok) {
      res.status(400).json({error: endpointCheck.error});
      return;
    }
    const summary = await sendPushToEndpoint(endpointCheck.endpoint, {
      title: 'Chessium — уведомления работают',
      body: 'Тестовое push-уведомление доставлено. Вы будете получать новости и важные события.',
      url: '/settings',
      tag: 'chessium-test-push',
      category: 'test',
    });

    if (summary.delivered === 0) {
      res.status(summary.attempted === 0 ? 404 : 502).json({
        ok: false,
        error: summary.lastError ?? 'Не удалось доставить тестовое push-уведомление.',
        summary,
      });
      return;
    }

    res.json({ok: true, summary});
  });

  app.post('/api/push/broadcast-update', async (req, res) => {
    const authCheck = await verifySupabaseAdminFromToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.statusCode).json({error: authCheck.error});
      return;
    }

    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawBody = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!rawBody) {
      res.status(400).json({error: 'Текст уведомления не может быть пустым.'});
      return;
    }

    const summary = await broadcastPushNotification(
      {
        title: rawTitle || 'DevTeam — обновление Chessium',
        body: rawBody,
        url: sanitizeInternalUrl(req.body?.url ?? '/messages'),
        tag: 'chessium-devteam-update',
        category: 'updates',
      },
      (sub) => sub.preferences.notifyUpdates
    );

    res.json({ok: true, summary});
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api/')) {
        next(err);
        return;
      }
      const status =
        err &&
        typeof err === 'object' &&
        'status' in err &&
        typeof err.status === 'number' &&
        err.status >= 400 &&
        err.status <= 599
          ? err.status
          : 500;
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Внутренняя ошибка API-сервера.';
      res.status(status).json({error: message});
    }
  );

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Chessium] Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
