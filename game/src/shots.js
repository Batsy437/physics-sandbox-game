// The screenshot scenes behind ?shot=tower|bridge|domino|phone. Each one plays
// the real physics forward from a fresh world for a fixed number of steps,
// so the frame is what a short session really looks like and the same seed
// always gives the same frame.
import { FIELD, STEP } from './config.js';
import { createCircle } from './physics.js';
import { MATERIALS } from './config.js';

function stepN(world, n, drive = 0) {
  for (let i = 0; i < n; i++) {
    if (drive !== 0 && world.car) {
      for (const w of [world.car.wheelL, world.car.wheelR]) {
        if (w) w.av += (drive * 11 - w.av) * 0.2;
      }
      // A small engine push as well as the spinning wheels: the wheels alone
      // slip on the plank lips and the car would crawl.
      world.car.chassis.vx += drive * 240 * STEP;
    }
    world.step();
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any unknown name stages the tower scene.
 */
export function stageShot(name, world) {
  const engine = world.engine;
  if (name === 'bridge') {
    world.reset();
    world.clearDynamic();
    world.buildBridge();
    world.buildCar(320, FIELD.groundY);
    // A ball waiting on the left bank, ready to roll across.
    engine.add(createCircle(500, 300, 22, {
      density: MATERIALS.rubber.density, restitution: MATERIALS.rubber.restitution,
      friction: MATERIALS.rubber.friction, material: 'rubber', color: '#f2c94c', label: 'ball',
    }));
    stepN(world, 115, 1); // the car is mid-bridge, over the river
    return { screen: 'play' };
  }
  if (name === 'domino') {
    world.reset();
    world.clearDynamic();
    world.buildDomino(880);
    const first = world.dominoBlocks[0];
    if (first) { first.av = 2.2; first.vx = 70; }
    stepN(world, 84); // the chain is mid-topple
    return { screen: 'play' };
  }
  // 'tower' and 'phone': a steel wrecking ball drops onto the tower.
  world.reset();
  const ball = engine.add(createCircle(240, 90, 30, {
    density: MATERIALS.steel.density, restitution: MATERIALS.steel.restitution,
    friction: MATERIALS.steel.friction, material: 'steel', color: '#8d9bb0', label: 'ball',
  }));
  if (ball) ball.vy = 120;
  engine.add(createCircle(1050, 200, 24, {
    density: MATERIALS.rubber.density, restitution: MATERIALS.rubber.restitution,
    friction: MATERIALS.rubber.friction, material: 'rubber', color: '#4fc3f7', label: 'ball',
  }));
  stepN(world, 78); // the tower is mid-collapse
  return { screen: 'play' };
}
