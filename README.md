# Lantern Vale

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/cadel69/lantern-vale/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/cadel69/lantern-vale/reward.svg)

Built for the [make.fun](https://make.fun) open-world game bounty.

A tiny open-world village at dusk, in the rain. Explore nine districts —
Night Market, Lake Harbour, The Lighthouse, Rice Terraces, Pine Forest,
Hill Temple, Lantern Falls, Suspension Bridge and Vale Station — on foot
or by bicycle, following lantern-lit roads between the landmarks.

Everything is procedural canvas art and WebAudio chimes: no image, sound,
font or library files, and the game makes zero network requests. It plays
offline from its own static files in a desktop browser.

## How to play

Serve the game folder with any static HTTP server (ES modules need http,
not `file://`), for example from this repository root:

```sh
node serve.ts
```

then open <http://localhost:8080>. Press **Enter** or click to begin.

### Controls

| Key | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Run |
| E | Talk, light lanterns, hand over items |
| F | Get on / off your bicycle |
| M | Big map of the Vale |
| R | Toggle the rain |
| H | Help screen |

## Features

- A 3400×2500 world with a following camera, district banners, a minimap
  and a labelled big map that matches the road network.
- Five chained quests: light five dark lanterns, deliver Mira's parcel to
  Pip at the station, gather eight fireflies, ride four bicycle
  checkpoints against the clock, then hunt five hidden shrine stones
  tucked behind the falls, in the pines, on the lighthouse shore, among
  the terraces and below the temple. Free roam afterwards.
- Ten named neighbours wandering their districts, each with three
  rotating lines of dialog (E) and a name plate when you are near — and
  they remember your deeds: finish a quest and its echo joins that
  neighbour's lines ("The vale glows again because of you"). Plus
  a dozen umbrella-carrying villagers crowding the market, harbour and
  station. Everyone steers around stalls, houses and the fountain —
  nobody walks through solid things.
- A bicycle you can park anywhere (it stays where you leave it and is
  marked on the minimap), a steam train that rolls through the station, sailboats, a
  rotating lighthouse beam, animated waterfall and fountain.
- Dusk sliding into night, lantern glows, a paper-lantern festival canopy
  over the market plaza, wet-stone sheen and road puddles, fireflies,
  and toggleable rain.
- Quest guidance everywhere: progress pips and distance-to-target in the
  quest panel, a gold diamond over the target in the world, a pulsing
  ring on the minimap, and an edge arrow when it is off-screen. The big
  map draws the terrace rings, pine forest, mountain rim and a compass.

## Architecture

Static files under `game/`, no build step. `game/index.html` is a thin
shell; the game is split into ES modules with one job each:

- `game/src/config.js` — world constants, seeded RNG, map data (lake,
  river, roads, districts).
- `game/src/world.js` — terrain tests, generation of houses, stalls,
  trees, lanterns and colliders, and the static ground pre-render.
- `game/src/npcs.js` — the ten neighbours, their dialog and wandering.
- `game/src/state.js` — shared state and the five-quest chain.
- `game/src/input.js` — keyboard input and the E/F interactions.
- `game/src/update.js` — clock, weather, movement, collision, quest
  progress by walking.
- `game/src/painters.js` — procedural painters for every entity.
- `game/src/hud.js` — quest panel, banners, dialog, maps, title, help.
- `game/src/render.js` — camera, animated scenery, y-sorted entities,
  dusk grade and glows, rain.
- `game/src/audio.js` — procedural WebAudio quest chimes.
- `game/src/main.js` — canvas sizing and the frame loop.

`main.ts` at the repository root hands the entry in: it copies `game/`
and `screenshots/` to the output directory and writes `dossier.json`
with `buildDossier` from `vendor/makefun-game.ts` (the make.fun kit
library, unchanged). `serve.ts` is the kit's local static server.
`shots.json` lists the screenshot scenes (`?shot=1|lake|temple|station|map`
starts the game at a landmark for capture).

## How it was built and verified

Built as a single-file prototype first, then split into the modules above
without changing gameplay. Verified locally with Node 24 and headless
Chromium at 1280×800:

- `node --check` passes on every `game/src/*.js` module.
- No external references: no `http(s)://` URLs, fetches or sockets in
  `game/`; every import is a relative path inside `game/`.
- The four screenshots in `screenshots/` are direct JPEG renders of the
  game in headless Chromium (1280×800, each under the 256 KiB cap).
- A headless smoke test with real key events: Enter starts the game,
  WASD moves the player, E beside a dark lantern advances quest 1 to
  1/5, F mounts the bicycle and riding moves player and bike together,
  with zero console errors.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` produces
  `out/game/`, `out/screenshots/` and `out/dossier.json` with no refusal.

## Known limitations

- Quests are linear with no branches, and there is no save or progress
  persistence between loads.
- Desktop keyboard only — no touch or mouse controls.
- HUD emoji depend on the system font and may render monochrome on
  machines without a colour emoji font.
