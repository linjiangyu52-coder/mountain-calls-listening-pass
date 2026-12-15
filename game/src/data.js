// data.js — the pass's vocabulary: nine regions, the ground underfoot,
// the gear that changes what a step costs, and the things that listen.
// Nothing here decides anything; world.js and engine.js read these tables.

// The pass is a 3x3 knot of regions. Index runs west to east, south to
// north: region 1 is the trailhead you enter by, region 9 the high
// shoulder where the seed's quest waits. Both ways into region 9 are
// gated, so the gear you found on the way decides your route in.
export const REGIONS = [
  { name: 'Trailhead Pines', short: 'pines', ground: 'moss', trees: 26, rocks: 6 },
  { name: 'Gravel Wash', short: 'wash', ground: 'gravel', trees: 8, rocks: 14 },
  { name: 'Marmot Meadow', short: 'meadow', ground: 'moss', trees: 10, rocks: 8 },
  { name: 'Scree Apron', short: 'scree', ground: 'scree', trees: 2, rocks: 20 },
  { name: 'Frozen Tarn', short: 'tarn', ground: 'ice', trees: 4, rocks: 10 },
  { name: 'Raven Crags', short: 'crags', ground: 'gravel', trees: 3, rocks: 24 },
  { name: 'Snow Bowl', short: 'bowl', ground: 'snow', trees: 6, rocks: 8 },
  { name: 'Wind Col', short: 'col', ground: 'snow', trees: 0, rocks: 16 },
  { name: 'The Listening Shoulder', short: 'shoulder', ground: 'snow', trees: 2, rocks: 12 },
];

// Ground is the game's real currency: how loud a step on it is.
// noise is added to your stance's base noise; a foe hears you when
// your noise ring reaches it (plus its own keen ears).
export const GROUND = {
  moss:   { glyph: ',', noise: -2, label: 'moss (hushes steps)', color: '#7fae6a' },
  snow:   { glyph: '*', noise: -1, label: 'snow (soft)', color: '#dfe9f2' },
  floor:  { glyph: '.', noise: 0, label: 'packed trail', color: '#9aa5ad' },
  gravel: { glyph: ':', noise: 1, label: 'gravel (crunches)', color: '#c2a878' },
  ice:    { glyph: '=', noise: 2, label: 'thin ice (cracks)', color: '#a8d8e8' },
  scree:  { glyph: ';', noise: 3, label: 'scree (clatters)', color: '#d08a5a' },
};

// Gear is found in the pass, never bought. Each piece rewrites one
// decision: a route opens, a ground goes quiet, a foe can be heard
// before it hears you.
export const GEAR = {
  felt: {
    glyph: 'f', name: 'felt overshoes',
    blurb: 'gravel/scree 3 quieter',
  },
  pitons: {
    glyph: 'i', name: 'iron pitons',
    blurb: 'ice never cracks (-2 noise)',
  },
  axe: {
    glyph: 'a', name: 'ice axe',
    blurb: 'opens the icefall to 9; +1 dmg',
  },
  rope: {
    glyph: 'r', name: 'climbing rope',
    blurb: 'crosses the chasm to 9',
  },
  trumpet: {
    glyph: 'e', name: 'ear trumpet',
    blurb: 'every foe intent shown',
  },
  cloak: {
    glyph: 'c', name: 'wool cloak',
    blurb: 'creep costs half breath',
  },
  lantern: {
    glyph: 'L', name: 'storm lantern',
    blurb: 'see far; be seen far',
  },
};

// The listeners. hearing extends how far your noise ring reaches them;
// sight is how far they notice a moving @ in the open. Every foe shows
// its state (z asleep, ? curious, ! hunting) and its next intent, so an
// ordinary encounter is a choice you can price before you commit.
export const FOES = {
  marmot: {
    glyph: 'm', name: 'marmot', hp: 2, bite: 0, hearing: 3, sight: 5,
    habit: 'flees, then squeaks: everything nearby wakes',
  },
  wolf: {
    glyph: 'w', name: 'wolf', hp: 5, bite: 3, hearing: 2, sight: 6,
    habit: 'tracks the last sound it heard',
  },
  lynx: {
    glyph: 'l', name: 'lynx', hp: 4, bite: 2, hearing: 3, sight: 7,
    habit: 'silent itself; pounces from two tiles',
  },
  raven: {
    glyph: 'r', name: 'raven', hp: 2, bite: 1, hearing: 4, sight: 9,
    habit: 'circles loud steps and caws your position to others',
  },
  bear: {
    glyph: 'B', name: 'old bear', hp: 11, bite: 4, hearing: 1, sight: 5,
    habit: 'slow, deaf-ish, and final',
  },
  wraith: {
    glyph: 'W', name: 'curse-wraith', hp: 8, bite: 3, hearing: 5, sight: 8,
    habit: 'hears a held breath; the shrine bell is its leash',
  },
};

// One seed, one quest. The clue carved at the trailhead is always true:
// it names the quest, the gate it waits behind, and where a piece of
// gear that opens that gate is sleeping.
export const QUESTS = {
  relic: {
    title: 'Recover the Listening Relic',
    targetGlyph: 'Ω',
    guardian: 'bear',
    verb: 'take the relic Ω, then walk back out',
  },
  curse: {
    title: 'Break the Shrine Curse',
    targetGlyph: '†',
    guardian: 'wraith',
    verb: 'ring the shrine bell † (bump it), then walk back out',
  },
  beast: {
    title: 'Drive Out the Old Bear',
    targetGlyph: 'B',
    guardian: 'bear',
    verb: 'kill or drive off the old bear B, then walk back out',
  },
};
