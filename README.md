# physics-sandbox-game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Batsy437/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Batsy437/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Gravity Yard （重力工坊） is a 2D physics sandbox that runs fully offline in a desktop browser: build towers, bridges, domino rows and a drivable car from parts, then knock them down, blow them up, or drive across them. It ships its own rigid-body engine — circles and oriented boxes, restitution, friction, pin joints and sleeping bodies — with three scored challenges and a Moon / Earth / Jupiter gravity switch.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network requests, no dependencies.

## How to play

- **Tools (keys 1–7):** grab and drag bodies, drop balls, boxes, planks and wheels, plant a bomb (0.6 s fuse), or erase parts.
- **One-click builds:** tower, plank bridge, domino row, car, and clear.
- **Drive:** A / D or the arrow keys drive the car; Space pauses, R resets, G cycles gravity.
- **Challenges:** topple the tower (+150), roll a ball across the river (+200), tip a domino run (+150). Your best score is saved in the browser.
- **Language:** the EN / 中文 button swaps the whole interface between English and Chinese.

## Layout

- `game/` — the playable game as static files (`index.html`, `style.css`, `src/*.js` ES modules)
- `screenshots/` — real renders of the game
- `main.ts` — the Node 22 entrypoint that writes the dossier (`MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `serve.ts` — the local static server

---

Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards
