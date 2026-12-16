import {useCallback, useEffect, useState} from 'react';
import {useAuth} from '../contexts/AuthContext';
import {useUiPreferences} from './useUiPreferences';
import {
  PushSupportStatus,
  disableWebPush,
  enableWebPush,
  extractPushPreferences,
  getCurrentPushStatus,
  sendTestWebPush,
  syncPushPreferencesWithServer,
} from '../utils/pushNotifications';

export interface UsePushNotificationsResult {
  status: PushSupportStatus;
  busy: boolean;
  isEmbeddedIframe: boolean;
  feedback: string | null;
  error: string | null;
  enable: () => Promise<boolean>;
  disable: () => Promise<void>;
  sendTest: () => Promise<void>;
  refresh: () => Promise<void>;
  clearMessages: () => void;
}

export function usePushNotifications(): UsePushNotificationsResult {
  const {session} = useAuth();
  const {uiPrefs} = useUiPreferences();
  const [status, setStatus] = useState<PushSupportStatus>('loading');
  const [isEmbeddedIframe, setIsEmbeddedIframe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await getCurrentPushStatus();
    setStatus(res.status);
    setIsEmbeddedIframe(res.isEmbeddedIframe);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status !== 'enabled') return;
    void syncPushPreferencesWithServer(
      extractPushPreferences(uiPrefs),
      session?.access_token
    );
  }, [
    status,
    uiPrefs.notifyGames,
    uiPrefs.notifyPuzzles,
    uiPrefs.notifyTournaments,
    uiPrefs.notifyUpdates,
    session?.access_token,
  ]);

  const enable = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    const res = await enableWebPush(
      extractPushPreferences(uiPrefs),
      session?.access_token
    );
    setBusy(false);

    if (res.ok) {
      setStatus('enabled');
      setFeedback('Push-уведомления включены на этом устройстве.');
      return true;
    }

    setStatus(res.status);
    setError(res.error);
    return false;
  }, [uiPrefs, session?.access_token]);

  const disable = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    await disableWebPush();
    setBusy(false);
    setStatus('disabled');
    setFeedback('Push-уведомления отключены.');
  }, []);

  const sendTest = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    const res = await sendTestWebPush(
      extractPushPreferences(uiPrefs),
      session?.access_token
    );
    setBusy(false);

    if (res.ok) {
      setFeedback(
        res.delivery === 'webpush'
          ? 'Тестовое push-уведомление отправлено через сервер.'
          : 'Локальное уведомление отправлено через Service Worker.'
      );
      return;
    }

    setError(res.error);
  }, [uiPrefs, session?.access_token]);

  const clearMessages = useCallback(() => {
    setFeedback(null);
    setError(null);
  }, []);

  return {
    status,
    busy,
    isEmbeddedIframe,
    feedback,
    error,
    enable,
    disable,
    sendTest,
    refresh,
    clearMessages,
  };
}
