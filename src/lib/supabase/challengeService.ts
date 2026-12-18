import type {RealtimeChannel, SupabaseClient} from '@supabase/supabase-js';
import type {Database} from './database.types';
import type {GameChallengePayload} from '../../utils/notificationCenter';

export function getUserAlertsChannelName(userId: string): string {
  return `chessium:user-alerts:${userId.trim()}`;
}

export interface ChallengeDeclinedPayload {
  roomId: string;
  declinerName: string;
}

export interface SendGameChallengeParams {
  targetUserId: string;
  roomId: string;
  challengerId: string;
  challengerName: string;
  challengerAvatarUrl?: string;
  timeLabel: string;
}

export async function sendRealtimeGameChallenge(
  client: SupabaseClient<Database>,
  params: SendGameChallengeParams
): Promise<boolean> {
  const targetId = params.targetUserId.trim();
  const roomId = params.roomId.trim().toUpperCase();
  if (!targetId || !roomId || targetId === params.challengerId) {
    return false;
  }

  const channelName = getUserAlertsChannelName(targetId);
  const channel = client.channel(channelName);

  const payload: GameChallengePayload = {
    id: `chg-${roomId}-${Date.now()}`,
    roomId,
    challengerId: params.challengerId,
    challengerName: params.challengerName.slice(0, 40) || 'Игрок Chessium',
    challengerAvatarUrl: params.challengerAvatarUrl,
    timeLabel: params.timeLabel.slice(0, 32) || 'Онлайн-партия',
    createdAt: new Date().toISOString(),
  };

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      void client.removeChannel(channel);
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), 4500);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel
          .send({
            type: 'broadcast',
            event: 'game_challenge',
            payload,
          })
          .then((res) => finish(res === 'ok'))
          .catch(() => finish(false));
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        finish(false);
      }
    });
  });
}

export async function sendRealtimeChallengeDeclined(
  client: SupabaseClient<Database>,
  params: {
    challengerId: string;
    roomId: string;
    declinerName: string;
  }
): Promise<void> {
  const targetId = params.challengerId.trim();
  const roomId = params.roomId.trim().toUpperCase();
  if (!targetId || !roomId) return;

  const channel = client.channel(getUserAlertsChannelName(targetId));
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      void client.removeChannel(channel);
      resolve();
    };
    const timer = window.setTimeout(done, 3000);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel
          .send({
            type: 'broadcast',
            event: 'challenge_declined',
            payload: {
              roomId,
              declinerName: params.declinerName.slice(0, 40) || 'Соперник',
            },
          })
          .finally(done);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        done();
      }
    });
  });
}

export function subscribeUserAlerts(
  client: SupabaseClient<Database>,
  userId: string,
  handlers: {
    onGameChallenge: (challenge: GameChallengePayload) => void;
    onChallengeDeclined?: (payload: ChallengeDeclinedPayload) => void;
  }
): () => void {
  const channelName = getUserAlertsChannelName(userId);
  const channel: RealtimeChannel = client.channel(channelName);

  channel
    .on('broadcast', {event: 'game_challenge'}, ({payload}) => {
      if (!payload || typeof payload !== 'object') return;
      const obj = payload as Partial<GameChallengePayload>;
      if (
        typeof obj.roomId !== 'string' ||
        !/^[A-Z0-9]{4,12}$/i.test(obj.roomId.trim()) ||
        typeof obj.challengerId !== 'string' ||
        typeof obj.challengerName !== 'string'
      ) {
        return;
      }
      handlers.onGameChallenge({
        id: typeof obj.id === 'string' ? obj.id : `chg-${obj.roomId}`,
        roomId: obj.roomId.trim().toUpperCase(),
        challengerId: obj.challengerId,
        challengerName: obj.challengerName.slice(0, 40),
        challengerAvatarUrl:
          typeof obj.challengerAvatarUrl === 'string'
            ? obj.challengerAvatarUrl
            : undefined,
        timeLabel:
          typeof obj.timeLabel === 'string' ? obj.timeLabel.slice(0, 32) : 'Онлайн-партия',
        createdAt:
          typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      });
    })
    .on('broadcast', {event: 'challenge_declined'}, ({payload}) => {
      if (!payload || typeof payload !== 'object') return;
      const obj = payload as Partial<ChallengeDeclinedPayload>;
      if (typeof obj.roomId !== 'string' || typeof obj.declinerName !== 'string') return;
      handlers.onChallengeDeclined?.({
        roomId: obj.roomId.trim().toUpperCase(),
        declinerName: obj.declinerName.slice(0, 40),
      });
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
