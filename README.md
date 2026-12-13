# Ashen Banner — a turn-based tactics game

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zevabagus-spec/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zevabagus-spec/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

Command five Dawn Wardens against the Hollow Court in a three-battle campaign.
Units activate fastest-first on a visible turn-order ribbon; on each activation
you may move once and act once, in any order. Hovering any enemy opens a full
forecast — hit chance with every modifier named, damage, crit, and the
counterattack you would eat — so positioning is a decision, never a gamble you
didn't see. Flanking, cinderwood cover, high ground, walls that break sight,
shrines that mend and ember vents that burn all change the plan, and the five
signature abilities (Shield Wall, Piercing Shot, Ember Nova, Radiant Mend,
Shadowstep) are built to combine. Between battles you pick a boon and carry
your wounds forward. Three difficulties, full keyboard play, synthesised sound
and music, zero downloads: it runs offline from its own files.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## How it's built

Plain ES modules, no library, no build step, no network request:

- `game/src/maps-and-units.js` — every class, terrain kind and battlefield as data
- `game/src/combat-rules.js` — movement (Dijkstra over terrain costs), sight lines,
  forecasts, attack/counter resolution, statuses, initiative
- `game/src/enemy-ai.js` — the Hollow Court scores every reachable tile against
  every target: kills first, expected damage, minus exposure
- `game/src/board-render.js` — tiles, class silhouettes, turn ribbon, forecast panel
- `game/src/main.js` — campaign flow, mouse/keyboard input, narrating resolution
- `game/src/sound.js` — all audio synthesised with WebAudio, nothing loaded
- `game/src/shot-scenes.js` — staged states behind `?shot=` for the screenshots

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/`
and `screenshots/` to `out/` and writes `out/dossier.json` with the vendored
make.fun library in `vendor/makefun-game.ts`.

Built for the make.fun bounty "Make the best turn-based tactics game":
https://make.fun/c/best-turn-based-tactics-game-20261213-1600

New to make.fun? Join with my referral: https://make.fun/r/pkrtjm47
