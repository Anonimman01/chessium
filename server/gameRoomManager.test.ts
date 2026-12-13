import test from 'node:test';
import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {ChessGameServerManager} from './gameRoomManager';

function createMockSocket() {
  const sent: Array<Record<string, unknown>> = [];
  const fakeWs = {
    readyState: WebSocket.OPEN,
    send(payload: string) {
      sent.push(JSON.parse(payload));
    },
  } as unknown as WebSocket;
  return {fakeWs, sent};
}

test('ChessGameServerManager matches queued players and enforces turn/legality server-side', () => {
  const manager = new ChessGameServerManager();
  const a = createMockSocket();
  const b = createMockSocket();

  const idA = manager.registerConnection(a.fakeWs);
  const idB = manager.registerConnection(b.fakeWs);

  manager.handleMessage(
    idA,
    JSON.stringify({
      type: 'join_queue',
      preferredColor: 'w',
      timeControl: {presetId: 'blitz-3-0'},
      identity: {id: 'u-1', username: 'WhitePlayer', rating: 1500},
    })
  );

  assert.equal(a.sent.some((m) => m.type === 'queue_joined'), true);

  manager.handleMessage(
    idB,
    JSON.stringify({
      type: 'join_queue',
      preferredColor: 'b',
      timeControl: {presetId: 'blitz-3-0'},
      identity: {id: 'u-2', username: 'BlackPlayer', rating: 1520},
    })
  );

  const matchA = a.sent.find((m) => m.type === 'match_started');
  const matchB = b.sent.find((m) => m.type === 'match_started');
  assert.ok(matchA);
  assert.ok(matchB);
  assert.equal(matchA.myColor, 'w');
  assert.equal(matchB.myColor, 'b');
  assert.equal(matchA.roomId, matchB.roomId);

  // Black cannot move on White's turn
  manager.handleMessage(
    idB,
    JSON.stringify({type: 'make_move', move: {from: 'e7', to: 'e5'}})
  );
  assert.equal(b.sent.some((m) => m.type === 'error'), true);

  // White plays 1. e4
  manager.handleMessage(
    idA,
    JSON.stringify({type: 'make_move', move: {from: 'e2', to: 'e4'}})
  );

  const updatedB = [...b.sent].reverse().find((m) => m.type === 'game_updated');
  assert.ok(updatedB);
  const game = updatedB.game as {turn: string; moves: Array<{san: string}>};
  assert.equal(game.turn, 'b');
  assert.equal(game.moves[0].san, 'e4');
});

test('ChessGameServerManager supports private invite rooms, resignation, and rematch', () => {
  const manager = new ChessGameServerManager();
  const host = createMockSocket();
  const guest = createMockSocket();

  const hostId = manager.registerConnection(host.fakeWs);
  const guestId = manager.registerConnection(guest.fakeWs);

  manager.handleMessage(
    hostId,
    JSON.stringify({
      type: 'create_room',
      preferredColor: 'w',
      timeControl: {presetId: 'rapid-10-0'},
      identity: {id: 'host-1', username: 'Host'},
    })
  );

  const created = host.sent.find((m) => m.type === 'room_created');
  assert.ok(created);
  const roomId = created.roomId as string;

  manager.handleMessage(
    guestId,
    JSON.stringify({
      type: 'join_room',
      roomId,
      identity: {id: 'friend-1', username: 'FriendPlayer'},
    })
  );

  const startedGuest = guest.sent.find((m) => m.type === 'match_started');
  assert.ok(startedGuest);
  assert.equal(startedGuest.myColor, 'b');

  // Host resigns -> Black wins
  manager.handleMessage(hostId, JSON.stringify({type: 'resign'}));
  const resignedMsg = [...guest.sent].reverse().find((m) => m.type === 'game_updated');
  assert.ok(resignedMsg);
  const resignedGame = resignedMsg.game as {status: string; winner: string};
  assert.equal(resignedGame.status, 'resigned');
  assert.equal(resignedGame.winner, 'b');

  // Both request rematch -> colors swap and new game begins
  manager.handleMessage(hostId, JSON.stringify({type: 'request_rematch'}));
  manager.handleMessage(guestId, JSON.stringify({type: 'request_rematch'}));

  const rematchHost = [...host.sent].reverse().find((m) => m.type === 'match_started');
  assert.ok(rematchHost);
  assert.equal(rematchHost.myColor, 'b');
});

test('ChessGameServerManager rejects guest connections from matchmaking, rooms, and moves', () => {
  const manager = new ChessGameServerManager();
  const anon = createMockSocket();
  const flaggedGuest = createMockSocket();
  const host = createMockSocket();

  const anonId = manager.registerConnection(anon.fakeWs);
  const flaggedGuestId = manager.registerConnection(flaggedGuest.fakeWs);
  const hostId = manager.registerConnection(host.fakeWs);

  manager.handleMessage(
    hostId,
    JSON.stringify({
      type: 'create_room',
      preferredColor: 'w',
      timeControl: {presetId: 'blitz-3-0'},
      identity: {id: 'auth-user-1', username: 'AuthHost'},
    })
  );
  const created = host.sent.find((m) => m.type === 'room_created');
  assert.ok(created);
  const roomId = created.roomId as string;

  // Unauthenticated socket without identity cannot queue or create/join rooms
  manager.handleMessage(
    anonId,
    JSON.stringify({
      type: 'join_queue',
      preferredColor: 'random',
      timeControl: {presetId: 'blitz-3-0'},
    })
  );
  manager.handleMessage(
    anonId,
    JSON.stringify({
      type: 'create_room',
      preferredColor: 'w',
      timeControl: {presetId: 'blitz-3-0'},
    })
  );
  manager.handleMessage(
    anonId,
    JSON.stringify({
      type: 'join_room',
      roomId,
      identity: {id: 'guest-tab-1', username: 'Гость'},
    })
  );

  // Explicit isGuest flag is also rejected even with non-guest looking ID
  manager.handleMessage(
    flaggedGuestId,
    JSON.stringify({
      type: 'join_queue',
      preferredColor: 'random',
      timeControl: {presetId: 'blitz-3-0'},
      identity: {id: 'spoofed-id', username: 'Гость', isGuest: true},
    })
  );
  manager.handleMessage(
    flaggedGuestId,
    JSON.stringify({
      type: 'make_move',
      move: {from: 'e2', to: 'e4'},
      identity: {id: 'spoofed-id', username: 'Гость', isGuest: true},
    })
  );

  assert.equal(anon.sent.filter((m) => m.type === 'error').length, 3);
  assert.equal(anon.sent.some((m) => m.type === 'queue_joined'), false);
  assert.equal(anon.sent.some((m) => m.type === 'room_created'), false);
  assert.equal(anon.sent.some((m) => m.type === 'match_started'), false);

  assert.equal(flaggedGuest.sent.filter((m) => m.type === 'error').length, 2);
  assert.equal(flaggedGuest.sent.some((m) => m.type === 'queue_joined'), false);
  assert.equal(manager.getStats().queuedPlayers, 0);
  assert.equal(manager.getStats().activeGames, 0);
});

