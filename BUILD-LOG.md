# BUILD-LOG — Gravity Yard · 重力工坊

Physics sandbox entry for **best-physics-sandbox-game-20261129-0300**
($100, 50 paid places, deadline 2026-11-30 03:00 UTC = 11:00 CST Nov 30).
Built from scratch in a fresh session on 2026-11-29 (after the competition
opened), on Spyder (InstaBox `spyder`).

## What it is

A 2D physics sandbox, fully offline, bilingual Chinese/English, no library,
no build step, zero network requests. Its own rigid-body engine: circles and
oriented rectangles, gravity, sequential-impulse contacts with restitution
and Coulomb friction, pin joints, sleeping bodies.

- **Tools (keys 1–7):** Grab, Ball, Box, Plank, Wheel, Bomb (0.6 s fuse),
  Erase. Presets: Tower / Bridge / Domino / Car / Clear. Gravity: Moon /
  Earth / Jupiter. Pause (Space), reset (R), gravity cycle (G), sound,
  language toggle.
- **Default scene:** 6-storey tower with a cap, a chained plank bridge over
  a river gap, a 10-piece domino row, a drivable car (chassis + cabin on two
  pinned wheels, A/D or arrows), 3 loose balls.
- **Challenges (score):** Topple the tower (4 blocks, +150), bridge the
  river (a ball or wheel born on the left bank ends up on the right, +200),
  domino run (6 tipped, +150). Best score in localStorage.

## Files

```
main.ts                  dossier builder (kit starter + this game's notes)
vendor/makefun-game.ts   kit vendor, unchanged (sha256 dc671875…)
serve.ts                 static server for the repo on :8080
LICENSE                  MIT
README.md                make.fun badges for Batsy437 / physics-sandbox-game
shots.json               4 screenshots (see below)
game/index.html, game/style.css
game/src/config.js       tuning numbers, materials, palette
game/src/rng.js          seeded RNG (mulberry32)
game/src/engine.js       rigid-body engine: contacts, joints, sleeping
game/src/world.js        ground, presets, challenges, particles
game/src/render.js       canvas renderer, letterboxed 1280x720 field
game/src/input.js        pointer + keyboard
game/src/audio.js        WebAudio synth effects, no audio files
game/src/ui.js           toolbar / HUD / challenges, CN/EN strings
game/src/shots.js        ?shot=tower|bridge|domino|phone staging
game/src/main.js         boot + game loop + ?shot= paint
screenshots/            1-tower.jpg, 2-bridge.jpg, 3-domino.jpg, 4-phone.jpg
transcripts/README.md    placeholder (top-level agent bundles later)
```

## Tests

Headless physics tests on Spyder (`/data/test-physics-fresh.mjs`, outside the
repo): tower stands 5 s with no input, domino chain tips, car drives across
the bridge, bomb scatters the tower. Screenshots taken with a CDP driver
that waits for `window.__shotReady`, visually inspected.

(Results to be filled in after the test run.)

## Final test results (2026-11-29, Spyder Node v22, headless)

Run: `node /data/test-physics-fresh.mjs` — **ALL TESTS PASSED**.

- Tower stands 5 s, no input: maxRot 0.146 rad (< 0.15), maxMove 22.14 px
  (initial settling, then frozen), sleeping 7/7. No challenge auto-completes
  (score 0). No NaN.
- Domino chain tips: 10/10 fallen, domino challenge done, score 300. No NaN.
- Car crosses the river: chassisX 867 (> 720), bridge challenge done,
  score 350. No NaN. (Drive torque raised so the car reliably breaks free
  and drives; wheels spin up and the rigid pin joints transmit the force.)
- Bomb scatters tower: 5/7 tower boxes scattered > 30 px, tower challenge
  done, score 150. No NaN.
- Moon falls slower than jupiter: moonY 165, jupiterY 452 over 30 steps.

Engine notes: displacement-based sleep (moved < 3 px, turned < 0.03 rad per
0.1 s window) with a no-sleep-when-tilted rule and an angular-velocity gate;
warm-start of normal impulses on rect-rect contacts only; sleeper-as-static;
split-impulse pin joints (Baumgarte 0 + a position-correction pass) so the
car's drive reaches the chassis without oscillation. Bridge planks are
static. Tower is 6 alternating wood/steel boxes (96x26) plus a 120x14 cap.

## Screenshots (2026-11-29, CDP driver, window.__shotReady)

- `screenshots/1-tower.jpg` 1280x800, 70 KiB — tower mid-collapse.
- `screenshots/2-bridge.jpg` 1280x800, 71 KiB — car on bridge / river.
- `screenshots/3-domino.jpg` 1280x800, 70 KiB — domino mid-topple.
- `screenshots/4-phone.jpg` 480x800, 29 KiB — phone layout.
All under the 256 KiB limit. Known visual notes: in the staged shots the
car can end up tipped after the tower collapses nearby, and the domino
frame catches the row just as it starts to fall; the live game itself
drives, topples and scatters as the headless tests verify.
