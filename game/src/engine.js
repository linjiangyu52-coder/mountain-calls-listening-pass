// engine.js — the rules of the listening pass. Pure logic, no DOM:
// main.js feeds it keyboard actions, render.js draws what it returns,
// and the headless tests drive it directly.
//
// The one idea: every action makes a sound with a radius, drawn on the
// map as a ring. Ground, stance, gear and wind all change that radius,
// and every foe shows whether it is asleep, curious or hunting, plus
// what it will do next. An ordinary encounter is therefore a priced
// choice — creep, stride, throw a pebble, wait for wind, or strike —
// never a dice roll you discover afterwards.

import { Rng, hashSeed } from './rng.js';
import { GROUND, GEAR, FOES } from './data.js';
import { buildWorld, changePassForReturn, W, H, DIRS, OPPOSITE, regionXY, regionAt } from './world.js';

export const WIND_CYCLE = 10;
export const WIND_GUST_FROM = 7; // last 3 turns of each cycle gust

export function createGame(seedText) {
  const world = buildWorld(seedText);
  const foes = [];
  for (const region of world.regions) {
    for (const spawn of region.foeSpawns) {
      foes.push({
        kind: spawn.kind,
        region: region.index,
        x: spawn.x,
        y: spawn.y,
        hp: FOES[spawn.kind].hp,
        guardian: !!spawn.guardian,
        state: 'asleep',
        tx: spawn.x,
        ty: spawn.y,
        memory: 0,
        squeaked: false,
      });
    }
  }
  const state = {
    world,
    seed: world.seed,
    region: 0,
    player: {
      x: Math.floor(W / 2),
      y: H - 4,
      hp: 12,
      maxHp: 12,
      breath: 6,
      maxBreath: 6,
      stance: 'stride',
      gear: new Set(),
      pebbles: 3,
      lanternOn: false,
    },
    foes,
    turn: 0,
    phase: 'out', // out -> return -> won | dead
    questDone: false,
    changes: [],
    log: [],
    lastNoise: null, // {region, x, y, r, label}
    aim: null, // 'pebble' | 'sling' while choosing a direction
    rng: new Rng(hashSeed(world.seed + ':foes')),
  };
  say(state, world.clue);
  say(state, 'Arrows/WASD move · C creep/stride · T throw pebble · F sling · . wait · L lantern');
  return state;
}

export function say(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export const regionOf = (state) => state.world.regions[state.region];
export const tileAt = (state, x, y) => regionOf(state).tiles[y]?.[x];
export const foesHere = (state) => state.foes.filter((f) => f.region === state.region && f.hp > 0);
export const foeAt = (state, x, y) => foesHere(state).find((f) => f.x === x && f.y === y);

export function windNow(state) {
  if (state.phase === 'return') return { gust: false, label: 'wind: dead calm (avalanche)' };
  const phase = state.turn % WIND_CYCLE;
  if (phase >= WIND_GUST_FROM) {
    return { gust: true, label: `WIND GUSTING: steps masked -3 noise (${WIND_CYCLE - phase} turns left)` };
  }
  return { gust: false, label: `wind rises in ${WIND_GUST_FROM - phase} turns (then -3 noise)` };
}

// How loud a step onto `tile` is, in tiles of hearing radius. This is
// the number the ring on the map draws and the panel prices.
export function noiseFor(state, tile, stance = state.player.stance) {
  const p = state.player;
  let noise = stance === 'creep' ? 1 : 4;
  noise += GROUND[tile.ground].noise;
  if (p.gear.has('felt') && (tile.ground === 'gravel' || tile.ground === 'scree')) noise -= 3;
  if (p.gear.has('pitons') && tile.ground === 'ice') noise -= 2;
  if (windNow(state).gust) noise -= 3;
  return Math.max(0, Math.min(9, noise));
}

function lineBlocked(state, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    if (tileAt(state, x, y)?.solid) return true;
  }
  return false;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A sound at (x, y) with radius r: who hears it, and how sure are they?
// Heard faintly -> curious (walks to the sound). Heard clearly, or
// heard twice -> hunting (knows where you are). Rock muffles by 2.
function makeSound(state, x, y, r, label, exact = true) {
  state.lastNoise = { region: state.region, x, y, r, label };
  for (const foe of foesHere(state)) {
    const def = FOES[foe.kind];
    let reach = r + def.hearing;
    if (lineBlocked(state, x, y, foe.x, foe.y)) reach -= 2;
    const d = dist(foe, { x, y });
    if (d > reach) continue;
    if (foe.kind === 'marmot') {
      foe.state = 'fleeing';
      foe.tx = x;
      foe.ty = y;
      continue;
    }
    const clear = exact && d <= Math.max(2, r - 1);
    if (clear || foe.state === 'curious' || foe.state === 'hunting') {
      foe.state = exact ? 'hunting' : 'curious';
    } else {
      foe.state = 'curious';
    }
    foe.tx = x;
    foe.ty = y;
    foe.memory = 6;
    if (foe.kind === 'raven' && foe.state === 'hunting') {
      say(state, 'The raven caws your position to the whole region!');
      for (const other of foesHere(state)) {
        if (other !== foe && other.state === 'asleep' && other.kind !== 'marmot') {
          other.state = 'curious';
          other.tx = state.player.x;
          other.ty = state.player.y;
          other.memory = 6;
        }
      }
    }
  }
}

function checkSight(state) {
  const p = state.player;
  for (const foe of foesHere(state)) {
    if (foe.state === 'hunting' || foe.kind === 'marmot') continue;
    const def = FOES[foe.kind];
    let sight = def.sight + (p.lanternOn ? 2 : 0);
    if (p.stance === 'creep') sight = Math.ceil(sight / 2);
    if (dist(foe, p) <= sight && !lineBlocked(state, foe.x, foe.y, p.x, p.y)) {
      foe.state = 'hunting';
      foe.tx = p.x;
      foe.ty = p.y;
      foe.memory = 6;
      say(state, `The ${def.name} sees you.`);
    }
  }
}

function foeStep(state, foe, tx, ty) {
  const options = Object.values(DIRS)
    .map((d) => ({ x: foe.x + d.dx, y: foe.y + d.dy }))
    .filter(({ x, y }) => {
      const t = tileAt(state, x, y);
      if (!t) return false;
      if (foe.kind !== 'raven' && t.solid) return false;
      if (t.gate === 'rockfall') return false;
      if (x === state.player.x && y === state.player.y) return false;
      if (foeAt(state, x, y)) return false;
      return true;
    })
    .sort((a, b) => dist(a, { x: tx, y: ty }) - dist(b, { x: tx, y: ty }));
  const best = options[0];
  if (best && dist(best, { x: tx, y: ty }) < dist(foe, { x: tx, y: ty })) {
    foe.x = best.x;
    foe.y = best.y;
    return true;
  }
  return false;
}

function hurtPlayer(state, amount, source) {
  const p = state.player;
  p.hp -= amount;
  say(state, `The ${source} hits you for ${amount}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
  if (p.hp <= 0) {
    state.phase = 'dead';
    say(state, `You die in region ${state.region + 1}, ${regionOf(state).name}. Death ends the run.`);
  }
}

function foeTurns(state) {
  const p = state.player;
  for (const foe of foesHere(state)) {
    if (state.phase === 'dead') return;
    const def = FOES[foe.kind];
    if (foe.state === 'asleep') continue;
    if (foe.state === 'fleeing') {
      foeStep(state, foe, foe.x + (foe.x - foe.tx), foe.y + (foe.y - foe.ty));
      if (!foe.squeaked) {
        foe.squeaked = true;
        say(state, 'The marmot squeaks an alarm as it bolts!');
        for (const other of foesHere(state)) {
          if (other !== foe && other.state === 'asleep' && other.kind !== 'marmot') {
            other.state = 'curious';
            other.tx = p.x;
            other.ty = p.y;
            other.memory = 5;
          }
        }
      }
      if (dist(foe, p) > 9) {
        foe.state = 'asleep';
        foe.squeaked = false;
      }
      continue;
    }
    if (foe.state === 'curious') {
      if (foe.x === foe.tx && foe.y === foe.ty) {
        if (--foe.memory <= 0) foe.state = 'asleep';
      } else {
        foeStep(state, foe, foe.tx, foe.ty);
        if (foe.kind === 'raven') foeStep(state, foe, foe.tx, foe.ty);
      }
      continue;
    }
    // hunting
    foe.tx = p.x;
    foe.ty = p.y;
    const d = dist(foe, p);
    if (d <= 1.5) {
      hurtPlayer(state, def.bite, def.name);
    } else if (foe.kind === 'lynx' && d <= 2.5 && !lineBlocked(state, foe.x, foe.y, p.x, p.y)) {
      foeStep(state, foe, p.x, p.y);
      say(state, 'The lynx pounces!');
      hurtPlayer(state, def.bite, def.name);
    } else {
      foeStep(state, foe, p.x, p.y);
      if (foe.kind === 'raven') foeStep(state, foe, p.x, p.y);
      if (foe.kind === 'lynx' && state.turn % 2 === 0) foeStep(state, foe, p.x, p.y);
    }
    if (--foe.memory <= 0 && dist(foe, p) > def.sight) foe.state = 'curious';
  }
}

function finishTurn(state) {
  state.turn++;
  checkSight(state);
  foeTurns(state);
}

function settleQuest(state, how) {
  state.questDone = true;
  state.phase = 'return';
  state.changes = changePassForReturn(state.world, state.rng);
  say(state, how);
  say(state, 'The mountain answers: an avalanche rolls somewhere below.');
  for (const change of state.changes) say(state, 'Changed pass: ' + change + '.');
  say(state, 'Now walk back to region 1 and out. Everything is awake now.');
  for (const foe of state.foes) {
    if (foe.hp > 0 && foe.state === 'asleep' && foe.kind !== 'marmot') foe.state = 'curious';
  }
}

function strike(state, foe, ranged = false) {
  const p = state.player;
  const dmg = ranged ? 2 : 2 + (p.gear.has('axe') ? 1 : 0);
  foe.hp -= dmg;
  const def = FOES[foe.kind];
  if (foe.hp <= 0) {
    say(state, `You kill the ${def.name}.`);
    if (foe.guardian && state.world.questKind === 'beast' && !state.questDone) {
      settleQuest(state, 'The old bear is driven out. The pass is yours to leave.');
    }
  } else if (foe.guardian && state.world.questKind === 'beast' && foe.hp <= 2) {
    foe.hp = 0;
    say(state, 'Wounded, the old bear crashes away over the shoulder and does not return.');
    settleQuest(state, 'The beast is driven out. The pass is yours to leave.');
  } else {
    say(state, `You hit the ${def.name} for ${dmg} (HP ${foe.hp}).`);
    foe.state = 'hunting';
    foe.memory = 8;
  }
  makeSound(state, p.x, p.y, ranged ? 2 : 6, ranged ? 'sling snap' : 'struggle');
  if (foe.hp > 0) makeSound(state, foe.x, foe.y, 4, 'thud', false);
}

function pickUp(state) {
  const region = regionOf(state);
  const p = state.player;
  const i = region.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i >= 0) {
    const item = region.items.splice(i, 1)[0];
    if (item.kind === 'gear') {
      p.gear.add(item.id);
      say(state, `Found: ${GEAR[item.id].name} — ${GEAR[item.id].blurb}.`);
      if (item.id === 'lantern') p.lanternOn = true;
    } else if (item.kind === 'pebbles') {
      p.pebbles += 3;
      say(state, `Picked up pebbles (+3, now ${p.pebbles}). T then a direction throws one.`);
    } else if (item.kind === 'salve') {
      const healed = Math.min(p.maxHp - p.hp, 4);
      p.hp += healed;
      say(state, `Pine salve: +${healed} HP (now ${p.hp}/${p.maxHp}).`);
    }
  }
  const target = region.target;
  if (target && target.x === p.x && target.y === p.y && !state.questDone) {
    if (state.world.questKind === 'relic') {
      region.target = null;
      settleQuest(state, 'You take the Listening Relic. It hums against your ribs.');
    } else if (state.world.questKind === 'curse') {
      region.target = null;
      makeSound(state, p.x, p.y, 9, 'shrine bell');
      settleQuest(state, 'The shrine bell tolls once and the curse breaks like ice.');
    }
  }
}

function tryTravel(state, dir) {
  const p = state.player;
  const { x, y } = regionXY(state.region);
  const next = regionAt(x + DIRS[dir].rx, y + DIRS[dir].ry);
  if (next < 0) return false;
  const gate = tileAt(state, p.x, p.y)?.gate;
  if (gate === 'rockfall') {
    say(state, 'Rockfall seals this way. The pass has changed — find another route.');
    return false;
  }
  if (gate === 'icefall' && !p.gear.has('axe')) {
    say(state, `An icefall blocks the way ${DIRS[dir].label} into region ${next + 1}. You need an ice axe (clue: region ${state.world.gearHomes.axe + 1}).`);
    return false;
  }
  if (gate === 'chasm' && !p.gear.has('rope')) {
    say(state, `A chasm cuts the way ${DIRS[dir].label} into region ${next + 1}. You need a climbing rope (clue: region ${state.world.gearHomes.rope + 1}).`);
    return false;
  }
  if (gate === 'icefall') {
    say(state, 'You cut steps through the icefall with the axe. It stays open.');
    for (const region of state.world.regions) {
      for (const row of region.tiles) {
        for (const t of row) if (t.gate === 'icefall') t.gate = null;
      }
    }
  }
  if (gate === 'chasm') say(state, 'You rig the rope and cross the chasm hand over hand.');
  state.region = next;
  const entry = state.world.regions[next].exits[OPPOSITE[dir]][1];
  const inward = DIRS[OPPOSITE[dir]];
  p.x = entry.x - inward.dx * 2;
  p.y = entry.y - inward.dy * 2;
  state.lastNoise = null;
  say(state, `Region ${next + 1}/9: ${state.world.regions[next].name}.`);
  if (state.phase === 'return' && next === 0) {
    state.phase = 'won';
    say(state, `You walk out of the pass alive. Quest settled in ${state.turn} turns, HP ${p.hp}/${p.maxHp}.`);
  }
  return true;
}

export function act(state, action) {
  if (state.phase === 'won' || state.phase === 'dead') return state;
  const p = state.player;

  if (action.type === 'stance') {
    p.stance = p.stance === 'creep' ? 'stride' : 'creep';
    say(state, p.stance === 'creep'
      ? 'You drop into a creep: quiet steps, but each one costs breath.'
      : 'You stride out: louder, and your breath comes back.');
    return state;
  }
  if (action.type === 'lantern') {
    if (!p.gear.has('lantern')) {
      say(state, 'You have no lantern. One sleeps somewhere in the pass.');
    } else {
      p.lanternOn = !p.lanternOn;
      say(state, p.lanternOn ? 'Lantern lit: you see far, and are seen.' : 'Lantern doused.');
    }
    return state;
  }
  if (action.type === 'aim') {
    if (action.weapon === 'pebble' && p.pebbles <= 0) {
      say(state, 'No pebbles left. They lie scattered in every region (o).');
      return state;
    }
    state.aim = action.weapon;
    say(state, action.weapon === 'pebble'
      ? 'Throw a pebble which way? (direction key, Esc cancels)'
      : 'Sling a stone which way? Range 5. (direction key, Esc cancels)');
    return state;
  }
  if (action.type === 'cancel') {
    state.aim = null;
    return state;
  }
  if (action.type === 'wait') {
    p.breath = Math.min(p.maxBreath, p.breath + 3);
    state.lastNoise = { region: state.region, x: p.x, y: p.y, r: 0, label: 'held breath' };
    say(state, `You wait, breathing slow. ${windNow(state).label}.`);
    finishTurn(state);
    return state;
  }
  if (action.type !== 'move') return state;

  const { dx, dy } = action;

  if (state.aim === 'pebble') {
    state.aim = null;
    p.pebbles--;
    let lx = p.x;
    let ly = p.y;
    for (let i = 0; i < 5; i++) {
      const nx = lx + dx;
      const ny = ly + dy;
      if (!tileAt(state, nx, ny) || tileAt(state, nx, ny).solid) break;
      lx = nx;
      ly = ny;
    }
    say(state, `The pebble clatters down at (${lx}, ${ly}) — a loud lie about where you are.`);
    makeSound(state, lx, ly, 7, 'pebble clatter', false);
    finishTurn(state);
    return state;
  }
  if (state.aim === 'sling') {
    state.aim = null;
    for (let i = 1; i <= 5; i++) {
      const x = p.x + dx * i;
      const y = p.y + dy * i;
      const foe = foeAt(state, x, y);
      if (foe) {
        strike(state, foe, true);
        finishTurn(state);
        return state;
      }
      if (!tileAt(state, x, y) || tileAt(state, x, y).solid) break;
    }
    say(state, 'The stone cracks off rock and is gone.');
    makeSound(state, p.x, p.y, 2, 'sling snap');
    finishTurn(state);
    return state;
  }

  const nx = p.x + dx;
  const ny = p.y + dy;
  const foe = foeAt(state, nx, ny);
  if (foe) {
    strike(state, foe);
    finishTurn(state);
    return state;
  }
  const tile = tileAt(state, nx, ny);
  if (!tile || tile.solid) {
    say(state, tile?.solid === 'T' ? 'Pines block the way — and muffle sound behind them.' : 'Rock. No way through.');
    return state;
  }

  // Stepping onto a border exit travels, if the gate allows it.
  if (tile.exit) {
    const px = p.x;
    const py = p.y;
    p.x = nx;
    p.y = ny;
    if (!tryTravel(state, tile.exit)) {
      p.x = px;
      p.y = py;
      return state;
    }
    makeSound(state, p.x, p.y, noiseFor(state, tileAt(state, p.x, p.y)), 'arrival steps');
    finishTurn(state);
    return state;
  }

  // Breath is the price of quiet. Out of breath, a creep becomes a
  // stride whether you like it or not — the panel warns you first.
  let stance = p.stance;
  if (stance === 'creep') {
    const cost = p.gear.has('cloak') ? 0.5 : 1;
    if (p.breath < cost) {
      stance = 'stride';
      say(state, 'Out of breath — you stumble into a loud stride. Wait (.) to recover.');
    } else {
      p.breath -= cost;
    }
  }
  if (stance === 'stride') p.breath = Math.min(p.maxBreath, p.breath + 2);

  p.x = nx;
  p.y = ny;
  const noise = noiseFor(state, tile, stance);
  makeSound(state, nx, ny, noise, `${stance} on ${tile.ground}`);
  pickUp(state);
  finishTurn(state);
  return state;
}

// What the nearest listener will do next, in plain words. With an ear
// trumpet you read every foe in the region; without one, only foes
// close enough to judge (or already hunting you).
export function foeIntent(state, foe) {
  const def = FOES[foe.kind];
  const d = Math.round(dist(foe, state.player));
  if (foe.state === 'asleep') return `${def.name} ${def.glyph}: asleep, hears radius +${def.hearing}, ${d} away`;
  if (foe.state === 'fleeing') return `${def.name} ${def.glyph}: fleeing, will squeak the alarm`;
  if (foe.state === 'curious') return `${def.name} ${def.glyph}: curious — walking to the last sound (${foe.tx}, ${foe.ty})`;
  if (d <= 1) return `${def.name} ${def.glyph}: HUNTING — will bite for ${def.bite} next turn unless you move/strike`;
  if (foe.kind === 'lynx' && d <= 2) return `lynx l: HUNTING — will pounce and bite for ${def.bite}`;
  return `${def.name} ${def.glyph}: HUNTING — closing on you, bite ${def.bite}, ${d} away`;
}

// The priced menu for the nearest ordinary encounter. Every number is
// computed from the live state, so the screenshot panel is the game
// telling the truth about its own rules.
export function encounterAdvice(state) {
  const p = state.player;
  const here = foesHere(state).sort((a, b) => dist(a, p) - dist(b, p));
  const foe = here[0];
  if (!foe) return ['No listener in this region. The quiet is yours.'];
  const def = FOES[foe.kind];
  const d = Math.round(dist(foe, p));
  const tile = tileAt(state, p.x, p.y);
  const creepNoise = noiseFor(state, tile, 'creep');
  const strideNoise = noiseFor(state, tile, 'stride');
  const hears = (r) => d <= r + def.hearing;
  const wind = windNow(state);
  const lines = [
    `Nearest listener: ${def.name} ${def.glyph} (${foe.state}), ${d} tiles away, ears +${def.hearing}.`,
    `Creep (C): noise ${creepNoise} — ${hears(creepNoise) ? 'still heard at this range!' : 'unheard'}, costs breath (${Math.ceil(p.breath)}/${p.maxBreath}).`,
    `Stride: noise ${strideNoise} — ${hears(strideNoise) ? `wakes the ${def.name}` : 'unheard here'}, breath returns.`,
    `Pebble (T+dir, ${p.pebbles} left): noise 7 over there — it walks to the lie.`,
    wind.gust
      ? 'Wind is gusting NOW: even scree is masked. Move loud, free.'
      : `Wait (.) for wind: ${wind.label}.`,
    `Strike (bump) / sling (F+dir): ${2 + (p.gear.has('axe') ? 1 : 0)} dmg, but the struggle is noise 6.`,
  ];
  return lines;
}

export function questBearing(state) {
  const from = regionXY(state.region);
  const to = regionXY(state.phase === 'return' ? 0 : 8);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return state.phase === 'return' ? 'the way out is here' : 'the quest is in this region';
  const ns = dy > 0 ? 'north' : dy < 0 ? 'south' : '';
  const ew = dx > 0 ? 'east' : dx < 0 ? 'west' : '';
  const away = Math.abs(dx) + Math.abs(dy);
  return `${away} region${away > 1 ? 's' : ''} ${[ns, ew].filter(Boolean).join('-')}`;
}
