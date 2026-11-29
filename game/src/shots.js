// Screenshot staging: instead of running the live loop, `?shot=<name>` builds
// a scene, lets the physics run a fixed number of steps, and leaves the game
// frozen mid-action for the screenshot driver, which waits for
// window.__shotReady. The scenes are the ones the bounty asks to see: a
// structure mid-collapse, a vehicle mid-crossing, a domino chain mid-topple.

import { GAP, MATS, VIEW } from './config.js';
import { makeBody } from './engine.js';

export function stageScene(name, world) {
  const engine = world.engine;
  if (name === 'tower') {
    world.buildDefault();
    // A heavy steel wrecking ball, already flying at the tower's midriff.
    const ball = makeBody({
      shape: 'circle', x: 90, y: VIEW.groundY - 130, r: 26,
      density: MATS.steel.density, rest: MATS.steel.rest, fric: MATS.steel.fric,
      mat: 'steel', color: '#5f6d84', tag: 'ball',
    });
    ball.vx = 720;
    ball.vy = -60;
    engine.add(ball);
    return { steps: 52, drive: 0 };
  }
  if (name === 'bridge') {
    world.buildDefault();
    // The car drives itself right: caught mid-river after a short run-up.
    return { steps: 62, drive: 1 };
  }
  if (name === 'domino') {
    world.buildDefault();
    // Lean the first domino just past its balance point and let gravity
    // run the chain.
    const first = engine.bodies.find((b) => b.tag === 'domino' && !b.dead);
    if (first) {
      // Wake it first: a sleeping domino ignores a preset spin.
      // A preset lean alone gets corrected back by the ground contact,
      // so shove it over hard with a fast spin.
      first.sleep = false;
      first.sleepT = 0;
      first.rot = 0.05;
      first.av = 6;
      first.vx = 100;
    }
    return { steps: 58, drive: 0 };
  }
  // 'phone' and anything else: the untouched default scene, for the layout.
  world.buildDefault();
  void GAP;
  return { steps: 0, drive: 0 };
}
