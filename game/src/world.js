// world.js — builds the seeded pass: nine connected regions in a 3x3
// knot, one quest on the high shoulder, gear sleeping in the low
// regions, and two gated ways into region 9 (an icefall that wants an
// axe, a chasm that wants a rope). The trailhead clue is generated
// from the actual placements, so it is true by construction.

import { Rng, hashSeed } from './rng.js';
import { REGIONS, GEAR, QUESTS } from './data.js';

export const W = 46;
export const H = 24;

// Region index <-> position in the 3x3 knot (row 0 is the south row).
export const regionXY = (i) => ({ x: i % 3, y: Math.floor(i / 3) });
export const regionAt = (x, y) => (x < 0 || y < 0 || x > 2 || y > 2 ? -1 : y * 3 + x);
export const DIRS = {
  n: { dx: 0, dy: -1, rx: 0, ry: 1, label: 'north' },
  s: { dx: 0, dy: 1, rx: 0, ry: -1, label: 'south' },
  e: { dx: 1, dy: 0, rx: 1, ry: 0, label: 'east' },
  w: { dx: -1, dy: 0, rx: -1, ry: 0, label: 'west' },
};
export const OPPOSITE = { n: 's', s: 'n', e: 'w', w: 'e' };

const FOE_TABLE = [
  ['marmot'],
  ['marmot', 'wolf'],
  ['marmot', 'marmot', 'lynx'],
  ['wolf', 'marmot', 'lynx'],
  ['wolf', 'raven', 'lynx'],
  ['raven', 'raven', 'lynx', 'wolf'],
  ['wolf', 'lynx', 'marmot'],
  ['raven', 'wolf', 'lynx'],
  [], // region 9 gets its guardian plus two listeners, added below
];

// Which low regions each piece of gear may sleep in. The axe and rope
// are never in region 9: the gate must be openable before you reach it.
const GEAR_HOMES = {
  felt: [0, 1, 2],
  rope: [1, 2, 4],
  axe: [2, 3, 4],
  pitons: [3, 4, 6],
  cloak: [2, 6, 7],
  trumpet: [4, 5, 6],
  lantern: [0, 4, 7],
};

function blankTiles() {
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      row.push({ ground: 'floor', solid: null, gate: null, exit: null });
    }
    tiles.push(row);
  }
  return tiles;
}

// Exit gaps sit mid-edge, three tiles wide, on every side that has a
// neighbour region. The gap tiles remember which way they lead.
function carveExits(tiles, index) {
  const { x, y } = regionXY(index);
  const midX = Math.floor(W / 2);
  const midY = Math.floor(H / 2);
  const exits = {};
  const open = (dir, tx, ty) => {
    tiles[ty][tx].solid = null;
    tiles[ty][tx].exit = dir;
    (exits[dir] ??= []).push({ x: tx, y: ty });
  };
  if (regionAt(x, y + 1) >= 0) for (let d = -1; d <= 1; d++) open('n', midX + d, 0);
  if (regionAt(x, y - 1) >= 0) for (let d = -1; d <= 1; d++) open('s', midX + d, H - 1);
  if (regionAt(x + 1, y) >= 0) for (let d = -1; d <= 1; d++) open('e', W - 1, midY + d);
  if (regionAt(x - 1, y) >= 0) for (let d = -1; d <= 1; d++) open('w', 0, midY + d);
  return exits;
}

function scatter(rng, region, index) {
  const def = REGIONS[index];
  const tiles = blankTiles();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = tiles[y][x];
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
        t.solid = '#';
        continue;
      }
      // Ground patches: the region's own ground dominates, with drifts
      // of quieter and louder footing to route through.
      const roll = rng.next();
      if (roll < 0.55) t.ground = def.ground;
      else if (roll < 0.7) t.ground = 'floor';
      else if (roll < 0.8) t.ground = rng.pick(['moss', 'snow']);
      else if (roll < 0.92) t.ground = rng.pick(['gravel', 'scree']);
      else t.ground = 'ice';
    }
  }
  const place = (glyph, count) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < 400) {
      const x = rng.int(2, W - 3);
      const y = rng.int(2, H - 3);
      const t = tiles[y][x];
      if (t.solid || t.exit) continue;
      if (Math.abs(x - W / 2) < 3 && Math.abs(y - H / 2) < 3) continue;
      t.solid = glyph;
      placed++;
    }
  };
  place('T', def.trees);
  place('^', def.rocks);
  region.tiles = tiles;
  region.exits = carveExits(tiles, index);
}

// Breadth-first reachability inside one region, treating solids and
// shut gates as walls. Used to guarantee the pass can actually be
// crossed before a seed is accepted.
export function reachable(region, from, passGate) {
  const seen = new Set([from.x + ',' + from.y]);
  const queue = [from];
  while (queue.length) {
    const { x, y } = queue.pop();
    for (const d of Object.values(DIRS)) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const key = nx + ',' + ny;
      if (seen.has(key)) continue;
      const t = region.tiles[ny][nx];
      if (t.solid) continue;
      if (t.gate && !passGate(t.gate)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

function freeTile(rng, region, taken, minDistFromCenter = 0) {
  for (let tries = 0; tries < 600; tries++) {
    const x = rng.int(2, W - 3);
    const y = rng.int(2, H - 3);
    const t = region.tiles[y][x];
    if (t.solid || t.exit || t.gate) continue;
    if (taken.has(x + ',' + y)) continue;
    const dc = Math.hypot(x - W / 2, y - H / 2);
    if (dc < minDistFromCenter) continue;
    taken.add(x + ',' + y);
    return { x, y };
  }
  return { x: Math.floor(W / 2), y: Math.floor(H / 2) };
}

export function buildWorld(seedText) {
  const seed = String(seedText);
  const rng = new Rng(hashSeed(seed));
  const questKind = rng.pick(Object.keys(QUESTS));
  const quest = QUESTS[questKind];

  const regions = REGIONS.map((def, i) => ({
    index: i,
    name: def.name,
    short: def.short,
    tiles: null,
    exits: {},
    items: [], // {kind:'gear'|'pebbles'|'salve', id, x, y}
    foeSpawns: [], // {kind, x, y}
    target: null, // quest target tile in region 9
  }));

  // Scatter each region until its exits and centre connect. A region
  // that cannot be crossed is re-scattered from the same stream, so
  // the seed still determines everything.
  for (const region of regions) {
    for (let attempt = 0; attempt < 60; attempt++) {
      scatter(rng, region, region.index);
      const centre = { x: Math.floor(W / 2), y: Math.floor(H / 2) };
      region.tiles[centre.y][centre.x].solid = null;
      const seen = reachable(region, centre, () => true);
      const allExits = Object.values(region.exits).flat();
      if (allExits.every((e) => seen.has(e.x + ',' + e.y))) break;
    }
  }

  // The two gates into region 9: icefall from the Wind Col (west),
  // chasm from the Raven Crags (south). Gate tiles sit on both sides
  // of the border so the requirement is visible before you commit.
  const gateEdge = (fromIndex, dir, gate) => {
    const { x, y } = regionXY(fromIndex);
    const toIndex = regionAt(x + DIRS[dir].rx, y + DIRS[dir].ry);
    for (const e of regions[fromIndex].exits[dir]) {
      regions[fromIndex].tiles[e.y][e.x].gate = gate;
    }
    for (const e of regions[toIndex].exits[OPPOSITE[dir]]) {
      regions[toIndex].tiles[e.y][e.x].gate = gate;
    }
  };
  gateEdge(7, 'e', 'icefall');
  gateEdge(5, 'n', 'chasm');

  // Gear placement, then pebbles and salves as small mercies.
  const takenByRegion = regions.map(() => new Set());
  const gearHomes = {};
  for (const [id, homes] of Object.entries(GEAR_HOMES)) {
    const home = rng.pick(homes);
    const spot = freeTile(rng, regions[home], takenByRegion[home], 4);
    regions[home].items.push({ kind: 'gear', id, x: spot.x, y: spot.y });
    gearHomes[id] = home;
  }
  for (const region of regions) {
    const pebbles = rng.int(1, 2);
    for (let i = 0; i < pebbles; i++) {
      const spot = freeTile(rng, region, takenByRegion[region.index], 3);
      region.items.push({ kind: 'pebbles', id: 'pebbles', x: spot.x, y: spot.y });
    }
    if (region.index % 3 === 1) {
      const spot = freeTile(rng, region, takenByRegion[region.index], 3);
      region.items.push({ kind: 'salve', id: 'salve', x: spot.x, y: spot.y });
    }
  }

  // Quest target on the shoulder, away from both gates.
  const shoulder = regions[8];
  const targetSpot = freeTile(rng, shoulder, takenByRegion[8], 9);
  shoulder.target = { x: targetSpot.x, y: targetSpot.y, glyph: quest.targetGlyph };

  // Foes: the table per region, plus the guardian by the target.
  for (const region of regions) {
    for (const kind of FOE_TABLE[region.index]) {
      const spot = freeTile(rng, region, takenByRegion[region.index], 6);
      region.foeSpawns.push({ kind, x: spot.x, y: spot.y });
    }
  }
  const guardianSpot = {
    x: Math.min(W - 3, Math.max(2, targetSpot.x + rng.int(-3, 3))),
    y: Math.min(H - 3, Math.max(2, targetSpot.y + rng.int(-2, 2))),
  };
  shoulder.tiles[guardianSpot.y][guardianSpot.x].solid = null;
  shoulder.foeSpawns.push({ kind: quest.guardian, x: guardianSpot.x, y: guardianSpot.y, guardian: true });
  for (const kind of ['raven', 'lynx']) {
    const spot = freeTile(rng, shoulder, takenByRegion[8], 5);
    shoulder.foeSpawns.push({ kind, x: spot.x, y: spot.y });
  }

  // The true clue: quest, both gates, and where the two gate-keys
  // sleep. Generated from the placements above, so it cannot lie.
  const clue =
    `True clue: ${quest.title.toLowerCase()} waits in region 9. ` +
    `Icefall from 8 wants an axe (sleeps in region ${gearHomes.axe + 1}); ` +
    `chasm from 6 wants a rope (region ${gearHomes.rope + 1}). Walk quiet, or wait for wind.`;

  return { seed, questKind, quest, regions, gearHomes, clue };
}

// When the quest is settled the mountain answers: an avalanche seals
// two region borders (never the last way home), scree spills across
// the low regions, and the wind that masked your steps dies. Returns
// a plain-language list of what changed, for the log and the panel.
export function changePassForReturn(world, rng) {
  const edges = [];
  for (let i = 0; i < 9; i++) {
    const { x, y } = regionXY(i);
    for (const dir of ['e', 'n']) {
      const j = regionAt(x + DIRS[dir].rx, y + DIRS[dir].ry);
      if (j >= 0) edges.push({ from: i, to: j, dir });
    }
  }
  const blocked = new Set();
  const stillConnected = () => {
    const seen = new Set([8]);
    const queue = [8];
    while (queue.length) {
      const cur = queue.pop();
      for (const e of edges) {
        if (blocked.has(e.from + '-' + e.to)) continue;
        const next = e.from === cur ? e.to : e.to === cur ? e.from : -1;
        if (next >= 0 && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen.has(0);
  };

  const changes = [];
  for (const e of rng.shuffle(edges)) {
    if (changes.length >= 2) break;
    // Never seal the border the player is about to cross out of 9 if
    // it is one of the two gated ways — the avalanche is a reroute,
    // not a trap.
    if (e.to === 8 && (e.from === 7 || e.from === 5)) continue;
    blocked.add(e.from + '-' + e.to);
    if (!stillConnected()) {
      blocked.delete(e.from + '-' + e.to);
      continue;
    }
    for (const spot of world.regions[e.from].exits[e.dir]) {
      world.regions[e.from].tiles[spot.y][spot.x].gate = 'rockfall';
    }
    for (const spot of world.regions[e.to].exits[OPPOSITE[e.dir]]) {
      world.regions[e.to].tiles[spot.y][spot.x].gate = 'rockfall';
    }
    changes.push(
      `rockfall seals region ${e.from + 1} ${DIRS[e.dir].label} into region ${e.to + 1}`,
    );
  }

  // Scree spills: a share of soft ground in every region turns loud.
  for (const region of world.regions) {
    for (const row of region.tiles) {
      for (const t of row) {
        if (!t.solid && !t.exit && (t.ground === 'moss' || t.ground === 'snow') && rng.chance(0.22)) {
          t.ground = 'scree';
        }
      }
    }
  }
  changes.push('fresh scree spills over the soft ground');
  changes.push('the wind dies: nothing masks your steps now');
  return changes;
}
