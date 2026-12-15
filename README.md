# When the Mountain Calls — walk quiet, the pass is listening

[![make.fun competition](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/linjiangyu52-coder/mountain-calls-listening-pass/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/linjiangyu52-coder/mountain-calls-listening-pass/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original ASCII roguelike for the desktop browser, entered in
[When the Mountain Calls: The ASCII Roguelike](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
on make.fun.

One adventurer (`@`) crosses a seeded mountain pass of nine connected
regions. Each seed sets one quest — recover the Listening Relic, break
the Shrine Curse, or drive out the Old Bear — behind two gated ways
into region 9: an icefall that wants an ice axe, a chasm that wants a
rope. The clue carved at the trailhead is always true.

The twist: **every step makes a sound, and the pass is listening.**
Ground, stance, gear and wind set the radius of your noise ring,
drawn on the map. Moss hushes, scree clatters, thin ice cracks.
Foes show their state (asleep `z`, curious `?`, hunting `!`) and
their next intent, and the panel prices every ordinary encounter
before you commit: creep (quiet, costs breath), stride (loud, breath
returns), throw a pebble (a loud lie over there), wait for the wind
gust that masks steps, or strike (and wake everything). Gear found in
the pass rewrites those prices — felt overshoes, iron pitons, an ear
trumpet that reads every intent, a wool cloak, a storm lantern.

Settle the quest and the mountain answers: an avalanche seals routes,
scree spills over the soft ground, the wind dies, and everything wakes
for the walk back. Death ends the run; the outcome is reported either
way.

## Play

Serve `game/` with any static server and open it in a desktop browser
(no network requests, no build step):

```
node serve.ts        # http://localhost:8080
```

Keys: arrows/WASD move (Q E Z X diagonals) · C creep/stride ·
T throw pebble, then a direction · F sling, then a direction ·
`.` wait for wind · L lantern · R retry seed · Shift+N new seed.
Add `?seed=anything` to replay a particular mountain.

## Layout

- `game/src/rng.js` — the seeded stream the whole pass draws from
- `game/src/data.js` — regions, ground noise, gear, listeners, quests
- `game/src/world.js` — builds the nine regions, gates, true clue, and
  the changed pass for the return
- `game/src/engine.js` — pure rules: noise, hearing, foe intent, the
  priced encounter menu
- `game/src/render.js` — the canvas frame: map, panel, log
- `game/src/shots.js` — staged screenshot scenes through the real engine
- `game/src/main.js` — boot and keyboard
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library
- `tools/` — records the game's canvas frame and rasterises the
  screenshots (the build machine has no usable headless Chrome)

Art: pure ASCII drawn by the game's own code — no asset pack, no
library, an original roguelike. MIT licensed.
