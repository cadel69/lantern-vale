# Lantern Vale

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/cadel69/lantern-vale/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/cadel69/lantern-vale/reward.svg)

Built for the [make.fun](https://make.fun) open-world game bounty.

A tiny **3D** open-world village at dusk, in the rain. Explore nine
districts — Night Market, Lake Harbour, The Lighthouse, Rice Terraces,
Pine Forest, Hill Temple, Lantern Falls, Suspension Bridge and Vale
Station — on foot or by bicycle, following lantern-lit roads between the
landmarks. Every building, tree, boat and lantern is procedural geometry;
the only library is a vendored Three.js build, and the game makes zero
network requests. It plays offline from its own static files in a desktop
browser.

## How to play

Serve the game folder with any static HTTP server (ES modules need http,
not `file://`), for example from this repository root:

```
node serve.ts
```

then open <http://localhost:8080>. Press **Enter** or click to begin.

### Controls

| Key | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Run / pedal faster |
| E | Talk, light lanterns, hand over items |
| F | Get on / off your bicycle |
| Mouse drag | Orbit the camera |
| Mouse wheel | Zoom |
| R | Toggle the rain |
| H | Help screen |

## Features

- A 340×250-unit 3D valley with a following orbit camera, district
  banners, a minimap, and nine named districts joined by lantern-lit
  roads, a river, a lake and a suspension bridge.
- Five chained quests: light five dark lanterns, deliver Mira's parcel
  to Pip at the station, gather eight fireflies, ride four bicycle
  checkpoint rings, then hunt five hidden shrine stones tucked behind
  the falls, in the pines, on the lighthouse shore, among the terraces
  and below the temple. Free roam afterwards.
- Ten named neighbours and a festival crowd wandering their districts,
  each with rotating dialog (E); they remember your deeds — finish a
  quest and its echo joins that neighbour's lines ("The vale glows
  again because of you").
- A bicycle you can park anywhere (marked on the minimap), a steam
  train rolling through Vale Station, sailboats on the lake, a rotating
  lighthouse beam, an animated waterfall and fountain, rice terraces
  holding the sky, and a pagoda above a walk of torii gates.
- Dusk sliding into night: indigo sky, stars, moon, drifting clouds,
  mist over the lake, rising festival sky-lanterns, fireflies, toggleable
  rain, and hundreds of warm lanterns against the blue hour.
- Quest guidance everywhere: progress pips and distance-to-target in the
  quest panel, a floating gold diamond over the target, a pulsing ring
  on the minimap.

## Architecture

Static files under `game/`, no build step. `game/index.html` is a thin
shell with an import map to the vendored Three.js build; the game is
split into ES modules with one job each:

- `game/src3d/world.js` — the whole procedural valley: terrain, water,
  roads, districts, buildings, temple, station and train, lighthouse,
  waterfall, bridge, terraces, forest, mountains, lanterns, colliders,
  and the animated scenery update.
- `game/src3d/actors.js` — chibi villagers with swinging limbs and
  umbrellas, the bicycle, and glow sprites.
- `game/src3d/effects.js` — gradient sky dome, twinkling stars, moon,
  clouds, mist bands and rising sky-lanterns.
- `game/src3d/hud.js` — quest panel, banners, dialog, minimap, title
  and help overlays (DOM, navy-and-gold glass).
- `game/src3d/audio.js` — procedural WebAudio chimes and rain.
- `game/src3d/main.js` — renderer, camera, movement and collision,
  NPC wandering, the five-quest chain, bicycle, rain, screenshot
  staging (`?shot=1|lake|temple|station`).
- `game/vendor/three.min.js` — Three.js r160 (MIT), vendored minified.

`main.ts` at the repository root hands the entry in: it copies `game/`
and `screenshots/` to the output directory and writes `dossier.json`
with `buildDossier` from `vendor/makefun-game.ts` (the make.fun kit
library, unchanged). `serve.ts` is the kit's local static server.
`shots.json` lists the screenshot scenes.

## How it was built and verified

Built first as a 2D canvas game, then rebuilt in 3D with Three.js:
the world module, sky effects, actors, HUD and gameplay were written
by cooperating coding agents and integrated by hand. Verified locally
with Node 24 and headless Chromium (SwiftShader WebGL) at 1280×800:

- `node --check` passes on every `game/src3d/*.js` module.
- No external references: the only import is the vendored
  `game/vendor/three.min.js`; the game makes zero network requests.
- The four screenshots in `screenshots/` are direct JPEG renders of
  the game in headless Chromium (1280×800, each under the 256 KiB cap).
- A headless smoke test with real key events: Enter starts the game,
  WASD moves the player, E beside a dark lantern advances quest 1 to
  1/5, F mounts the bicycle and riding moves player and bike together,
  with zero console errors.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` produces
  `out/game/`, `out/screenshots/` and `out/dossier.json` with no refusal.

## Known limitations

- Quests are linear with no branches, and there is no save or progress
  persistence between loads.
- Desktop keyboard and mouse only — no touch controls.
- Raised areas (temple stairs, terraces) are scenery; walkable ground
  is the valley floor.
- HUD emoji depend on the system font and may render monochrome on
  machines without a colour emoji font.
