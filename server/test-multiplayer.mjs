// BLOCK WAR — automated 2-client multiplayer verification
// Connects two real Colyseus clients, starts a match, exchanges movement + shots,
// and verifies both receive synced state. Run with server already up.
import { Client } from '@colyseus/sdk';

const URL = process.env.TEST_SERVER_URL || 'ws://localhost:2567';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

async function main() {
  const c1 = new Client(URL);
  const c2 = new Client(URL);
  const events = { c1: [], c2: [] };

  const r1 = await c1.joinOrCreate('game', { name: 'Alice', skin: 'soldier', weapon: 'rifle', mapId: 'city' });
  console.log('Client1 joined room:', r1.roomId);
  check('Client 1 joins room', !!r1.roomId, r1.roomId);

  const r2 = await c2.joinById(r1.roomId, { name: 'Bob', skin: 'desert', weapon: 'smg', mapId: 'city' });
  console.log('Client2 joined room:', r2.roomId);
  check('Client 2 joins same room', r2.roomId === r1.roomId);

  for (const [tag, room] of [['c1', r1], ['c2', r2]]) {
    for (const t of ['shot', 'hit', 'kill', 'matchStart', 'matchEnd', 'lobby', 'chat', 'reload', 'reloaded', 'respawn']) {
      room.onMessage(t, (m) => events[tag].push(t));
    }
  }

  await sleep(500);
  const pCount = r1.state.players.size;
  check('Both players in synced state', pCount === 2, `players=${pCount}`);
  const names = [...r1.state.players.values()].map(p => p.name).sort();
  check('Player names synced', names.join(',') === 'Alice,Bob', names.join(','));

  // Start match
  r1.send('start');
  await sleep(800);
  check('Match phase = playing', r1.state.match.phase === 'playing', `phase=${r1.state.match.phase}`);
  check('matchStart broadcast received', events.c1.includes('matchStart') && events.c2.includes('matchStart'));

  // Movement sync: move client1, verify client2 sees it
  const before = r2.state.players.get(r1.sessionId);
  const bx = before.x, bz = before.z;
  r1.send('move', { x: bx + 5, y: 1.7, z: bz, yaw: 0.5, pitch: 0, crouching: false, sprinting: true, weapon: 'rifle' });
  await sleep(600);
  const after = r2.state.players.get(r1.sessionId);
  check('Movement synced to other client', Math.abs(after.x - (bx + 5)) < 0.01, `x ${bx} -> ${after.x}`);

  // Teleport cheat rejected: huge jump should be ignored
  r1.send('move', { x: 9999, y: 1.7, z: 9999, yaw: 0, pitch: 0, crouching: false, sprinting: false, weapon: 'rifle' });
  await sleep(400);
  const afterCheat = r2.state.players.get(r1.sessionId);
  check('Teleport cheat rejected', Math.abs(afterCheat.x) < 100, `x=${afterCheat.x}`);

  // Shooting: aim client1 at client2 and fire
  const me = r1.state.players.get(r1.sessionId);
  const foe = r1.state.players.get(r2.sessionId);
  // Place foe directly ahead of me
  const fx = me.x + 10, fz = me.z;
  r2.send('move', { x: fx, y: 1.7, z: fz, yaw: Math.PI, pitch: 0, crouching: false, sprinting: false, weapon: 'smg' });
  await sleep(500);
  // Aim: yaw such that forward (-sin,-cos) points +X → yaw = -PI/2
  r1.send('move', { x: me.x, y: 1.7, z: me.z, yaw: -Math.PI / 2, pitch: 0, crouching: false, sprinting: false, weapon: 'rifle' });
  await sleep(400);
  const foeHealthBefore = r1.state.players.get(r2.sessionId).health;
  for (let i = 0; i < 5; i++) { r1.send('shoot', {}); await sleep(150); }
  await sleep(600);
  const foeHealthAfter = r1.state.players.get(r2.sessionId).health;
  check('Shot broadcast received by both', events.c1.includes('shot') && events.c2.includes('shot'), `c1=${events.c1.filter(e => e === 'shot').length} c2=${events.c2.filter(e => e === 'shot').length}`);
  check('Authoritative damage applied', foeHealthAfter < foeHealthBefore, `health ${foeHealthBefore} -> ${foeHealthAfter}`);

  // Fire-rate cheat: spam 20 shots instantly → server should throttle
  const ammoBefore = r1.state.players.get(r1.sessionId).ammo;
  for (let i = 0; i < 20; i++) r1.send('shoot', {});
  await sleep(500);
  const ammoAfter = r1.state.players.get(r1.sessionId).ammo;
  const used = ammoBefore - ammoAfter;
  check('Fire-rate cheat throttled', used <= 4, `ammo used in burst: ${used}`);

  // Chat
  r1.send('chat', { text: 'Hello from Alice' });
  await sleep(400);
  check('Chat relayed', events.c2.includes('chat'));

  // Timer ticking
  const t1 = r1.state.match.timeLeft;
  await sleep(2100);
  const t2 = r1.state.match.timeLeft;
  check('Match timer ticking', t2 < t1, `${t1} -> ${t2}`);

  // Disconnect handling
  await r2.leave();
  await sleep(600);
  check('Disconnect removes player', r1.state.players.size === 1, `players=${r1.state.players.size}`);

  await r1.leave();
  const failed = results.filter(r => !r.ok);
  console.log(`\n=== ${results.length - failed.length}/${results.length} checks passed ===`);
  process.exit(failed.length ? 1 : 0);
}
main().catch(e => { console.error('TEST ERROR:', e); process.exit(1); });
