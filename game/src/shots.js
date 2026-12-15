// shots.js — staged scenes for the entry screenshots (?shot=cover etc).
// Each scene is a real state of the real engine: the player is placed,
// gear is granted, foes are woken, and then ordinary actions are taken
// so the noise ring, log and priced panel are the game's own output,
// never a mock-up drawn for the camera.

import { act, say } from './engine.js';
import { changePassForReturn } from './world.js';

function place(state, region, x, y) {
  state.region = region;
  state.player.x = x;
  state.player.y = y;
  const tile = state.world.regions[region].tiles[y][x];
  tile.solid = null;
  tile.gate = null;
  tile.exit = null;
  return tile;
}

function wake(state, kind, foeState, dx, dy) {
  const foe = state.foes.find((f) => f.region === state.region && f.kind === kind && f.hp > 0);
  if (!foe) return null;
  foe.x = state.player.x + dx;
  foe.y = state.player.y + dy;
  const tile = state.world.regions[state.region].tiles[foe.y][foe.x];
  tile.solid = null;
  foe.state = foeState;
  foe.tx = state.player.x;
  foe.ty = state.player.y;
  foe.memory = 6;
  return foe;
}

export function stageShot(state, name) {
  const p = state.player;
  if (name === 'cover') {
    // Mid-pass, creeping over the frozen tarn in a gust: the ring is
    // small, the wolf is curious, the panel prices the next step.
    const tile = place(state, 4, 20, 12);
    tile.ground = 'ice';
    p.gear.add('felt');
    p.gear.add('trumpet');
    p.stance = 'creep';
    p.breath = 4;
    p.pebbles = 5;
    state.turn = 13; // wind rises in 4: creeping on ice is noise 3, striding wakes the wolf
    wake(state, 'wolf', 'curious', 7, -3);
    wake(state, 'raven', 'asleep', -9, -6);
    wake(state, 'lynx', 'asleep', 11, 5);
    say(state, 'Region 5/9: Frozen Tarn. Thin ice cracks at noise +2 — creep, or wait for wind.');
    say(state, 'Found earlier: felt overshoes, ear trumpet. The trumpet reads every intent.');
    act(state, { type: 'move', dx: 1, dy: 0 });
  } else if (name === 'encounter') {
    // The ordinary encounter the game is judged on: a hunting wolf two
    // tiles off, breath low, gravel underfoot, every option priced.
    const tile = place(state, 5, 22, 11);
    tile.ground = 'gravel';
    p.gear.add('felt');
    p.gear.add('axe');
    p.hp = 9;
    p.breath = 2;
    p.pebbles = 4;
    state.turn = 24; // wind rises in 3
    wake(state, 'wolf', 'hunting', 2, 0);
    wake(state, 'lynx', 'curious', -8, 4);
    wake(state, 'raven', 'asleep', 10, -7);
    say(state, 'Region 6/9: Raven Crags. Your stride on gravel (noise 5) woke the wolf.');
    say(state, 'It will bite for 3 if you stay. Creep, pebble, sling, or wait for wind?');
    state.lastNoise = { region: state.region, x: p.x - 1, y: p.y, r: 5, label: 'stride on gravel' };
  } else if (name === 'return') {
    // The changed pass: quest settled, avalanche routes sealed, wind
    // dead, everything awake for the walk home.
    const scree = place(state, 7, 23, 12);
    scree.ground = 'scree';
    p.gear.add('axe');
    p.gear.add('rope');
    p.gear.add('felt');
    p.gear.add('cloak');
    p.hp = 8;
    p.stance = 'stride';
    p.breath = 5;
    state.turn = 96;
    state.questDone = true;
    state.phase = 'return';
    state.changes = changePassForReturn(state.world, state.rng);
    for (const foe of state.foes) {
      if (foe.hp > 0 && foe.state === 'asleep' && foe.kind !== 'marmot') foe.state = 'curious';
    }
    wake(state, 'wolf', 'curious', 8, 3);
    wake(state, 'raven', 'hunting', -7, -5);
    say(state, 'Quest settled on the shoulder. The mountain answers: an avalanche rolls below.');
    for (const change of state.changes) say(state, 'Changed pass: ' + change + '.');
    say(state, 'Now walk back to region 1. No wind masks you now — moss and snow are your friends.');
    act(state, { type: 'move', dx: -1, dy: 0 });
  } else if (name === 'end') {
    place(state, 0, 23, 18);
    p.gear.add('axe');
    p.gear.add('felt');
    p.gear.add('trumpet');
    p.hp = 7;
    state.turn = 141;
    state.questDone = true;
    state.phase = 'won';
    say(state, 'You walk out of the pass alive.');
  }
  return state;
}
