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

test('ChessGameServerManager creates tournament match rooms with fixed White/Black slots, reconnect, and draw tiebreak guard', () => {
  const manager = new ChessGameServerManager();
  const blackPlayer = createMockSocket();
  const whitePlayer = createMockSocket();
  const outsider = createMockSocket();

  const blackSocketId = manager.registerConnection(blackPlayer.fakeWs);
  const whiteSocketId = manager.registerConnection(whitePlayer.fakeWs);
  const outsiderSocketId = manager.registerConnection(outsider.fakeWs);

  const matchPayload = {
    type: 'join_tournament_match',
    tournamentId: 'trn-1',
    tournamentName: 'Кубок клуба',
    format: 'single_elimination',
    matchId: 'trn-1-r1-m1',
    roundName: 'Финал',
    expectedWhiteId: 'u-white',
    expectedBlackId: 'u-black',
    expectedWhiteName: 'WhiteSeed',
    expectedBlackName: 'BlackSeed',
    timeControl: {id: '5+0', initialSeconds: 300, incrementSeconds: 0},
  };

  // Outsider is rejected
  manager.handleMessage(
    outsiderSocketId,
    JSON.stringify({
      ...matchPayload,
      identity: {id: 'u-outsider', username: 'Outsider', rating: 1400},
    })
  );
  assert.equal(outsider.sent.some((m) => m.type === 'error'), true);

  // Black player joins first -> gets assigned 'b' and waits
  manager.handleMessage(
    blackSocketId,
    JSON.stringify({
      ...matchPayload,
      identity: {id: 'u-black', username: 'BlackSeed', rating: 1550},
    })
  );
  const createdBlack = blackPlayer.sent.find((m) => m.type === 'room_created');
  assert.ok(createdBlack);
  assert.equal(createdBlack.myColor, 'b');

  // White player joins second -> match starts with exact colors and tournament mode
  manager.handleMessage(
    whiteSocketId,
    JSON.stringify({
      ...matchPayload,
      identity: {id: 'u-white', username: 'WhiteSeed', rating: 1620},
    })
  );
  const startedWhite = whitePlayer.sent.find((m) => m.type === 'match_started');
  const startedBlack = blackPlayer.sent.find((m) => m.type === 'match_started');
  assert.ok(startedWhite);
  assert.ok(startedBlack);
  assert.equal(startedWhite.myColor, 'w');
  assert.equal(startedBlack.myColor, 'b');
  assert.equal(
    (startedWhite.game as {mode: string; timeControl: {displayTime: string}}).mode,
    'tournament'
  );
  assert.equal(
    (startedWhite.game as {timeControl: {displayTime: string}}).timeControl.displayTime,
    '5+0'
  );

  // Play 1. e4 e5 and agree to draw -> rematch IS allowed on single_elimination draw
  manager.handleMessage(
    whiteSocketId,
    JSON.stringify({type: 'make_move', move: {from: 'e2', to: 'e4'}})
  );
  manager.handleMessage(
    blackSocketId,
    JSON.stringify({type: 'make_move', move: {from: 'e7', to: 'e5'}})
  );
  manager.handleMessage(whiteSocketId, JSON.stringify({type: 'offer_draw'}));
  manager.handleMessage(blackSocketId, JSON.stringify({type: 'accept_draw'}));

  manager.handleMessage(whiteSocketId, JSON.stringify({type: 'request_rematch'}));
  manager.handleMessage(blackSocketId, JSON.stringify({type: 'request_rematch'}));

  // Colors swap in the tiebreak game
  const tiebreakWhite = [...whitePlayer.sent]
    .reverse()
    .find((m) => m.type === 'match_started');
  assert.ok(tiebreakWhite);
  assert.equal(tiebreakWhite.myColor, 'b');

  // Reconnect by user ID restores active slot without token
  manager.handleDisconnect(whiteSocketId);
  const whiteReconnect = createMockSocket();
  const whiteReconnectId = manager.registerConnection(whiteReconnect.fakeWs);
  manager.handleMessage(
    whiteReconnectId,
    JSON.stringify({
      ...matchPayload,
      identity: {id: 'u-white', username: 'WhiteSeed', rating: 1620},
    })
  );
  const rejoinedWhite = whiteReconnect.sent.find((m) => m.type === 'match_started');
  assert.ok(rejoinedWhite);
  assert.equal(rejoinedWhite.myColor, 'b');

  // Resign decisive game -> further rematch must be rejected
  manager.handleMessage(whiteReconnectId, JSON.stringify({type: 'resign'}));
  manager.handleMessage(whiteReconnectId, JSON.stringify({type: 'request_rematch'}));
  assert.equal(whiteReconnect.sent.some((m) => m.type === 'error'), true);
});

test('getConnectedUsersSnapshot excludes guests and reflects immediate ping, queue, and room activity', () => {
  const manager = new ChessGameServerManager();
  const guest = createMockSocket();
  const guestSocketId = manager.registerConnection(guest.fakeWs);
  const guestConnected = guest.sent.find((m) => m.type === 'connected');
  assert.ok(guestConnected);
  assert.deepEqual(guestConnected.capabilities, ['tournament_match']);
  manager.handleMessage(guestSocketId, JSON.stringify({type: 'ping'}));

  const lobbyUser = createMockSocket();
  const lobbySocketId = manager.registerConnection(lobbyUser.fakeWs);
  manager.handleMessage(
    lobbySocketId,
    JSON.stringify({
      type: 'ping',
      identity: {id: 'user-lobby', username: 'Michael', rating: 1400},
    })
  );

  const searcher = createMockSocket();
  const searcherSocketId = manager.registerConnection(searcher.fakeWs);
  manager.handleMessage(
    searcherSocketId,
    JSON.stringify({
      type: 'join_queue',
      timeControl: {presetId: 'blitz-3-0'},
      identity: {id: 'user-1', username: 'Alice', rating: 1450},
    })
  );

  const host = createMockSocket();
  const hostSocketId = manager.registerConnection(host.fakeWs);
  manager.handleMessage(
    hostSocketId,
    JSON.stringify({
      type: 'create_room',
      timeControl: {presetId: 'rapid-10-0'},
      identity: {id: 'user-2', username: 'Bob', rating: 1500},
    })
  );

  const snapshot = manager.getConnectedUsersSnapshot();
  assert.equal(snapshot.length, 3);
  const michael = snapshot.find((u) => u.userId === 'user-lobby');
  const alice = snapshot.find((u) => u.userId === 'user-1');
  const bob = snapshot.find((u) => u.userId === 'user-2');
  assert.equal(michael?.activity, 'online');
  assert.equal(alice?.activity, 'searching');
  assert.equal(alice?.timeControl, '3+0');
  assert.equal(bob?.activity, 'waiting_room');
  assert.equal(bob?.timeControl, '10+0');
});




