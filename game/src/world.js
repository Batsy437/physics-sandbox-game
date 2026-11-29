// Gravity Yard world: the static ground, the preset builds (tower, bridge,
// domino row, car), the three challenges, the score, and the particles
// that fly when things hit hard or a bomb goes off.
import { FIELD, MATERIALS, STEP } from './config.js';
import { createBox, createCircle, createEngine, createJoint, wakeBody } from './physics.js';

export const GAP = { x0: 560, x1: 720 }; // the river gap in the ground

function mat(name) {
  const m = MATERIALS[name];
  return { density: m.density, restitution: m.restitution, friction: m.friction, material: name, color: m.color };
}

export function createWorld(random) {
  const engine = createEngine();
  const state = {
    time: 0,
    score: 0,
    best: 0,
    partsPlaced: 0,
    hits: 0,
    particles: [],
    flashes: [],
    challenges: {
      tower: { done: false, progress: 0, label: 'tower' },
      bridge: { done: false, progress: 0, label: 'bridge' },
      domino: { done: false, progress: 0, label: 'domino' },
    },
    events: [],
  };
  let towerBlocks = [];
  let dominoBlocks = [];
  let bridgePlanks = [];
  let leftGround = null;
  let rightGround = null;
  let car = null;
  let ballCrossed = false;

  function ground() {
    // Left ground, right ground, and the pit walls under the gap.
    leftGround = engine.add(createBox(GAP.x0 / 2 - 40, FIELD.groundY + 50, GAP.x0 + 80, 100, { static: true, material: 'stone', color: '#5a4632', label: 'ground' }));
    rightGround = engine.add(createBox((FIELD.width + GAP.x1) / 2 + 40, FIELD.groundY + 50, FIELD.width - GAP.x1 + 80, 100, { static: true, material: 'stone', color: '#5a4632', label: 'ground' }));
    engine.add(createBox(GAP.x0 - 8, FIELD.groundY + 90, 16, 180, { static: true, material: 'stone', color: '#4a3828', label: 'pit' }));
    engine.add(createBox(GAP.x1 + 8, FIELD.groundY + 90, 16, 180, { static: true, material: 'stone', color: '#4a3828', label: 'pit' }));
    engine.add(createBox(FIELD.width / 2, FIELD.groundY + 130, FIELD.width, 40, { static: true, material: 'stone', color: '#3a2d20', label: 'pitfloor' }));
    // Side walls so nothing escapes sideways.
    engine.add(createBox(-20, FIELD.height / 2, 40, FIELD.height, { static: true, material: 'stone', color: '#2a3040', label: 'wall' }));
    engine.add(createBox(FIELD.width + 20, FIELD.height / 2, 40, FIELD.height, { static: true, material: 'stone', color: '#2a3040', label: 'wall' }));
  }

  function spawnParticles(x, y, count, color, speed = 260) {
    for (let i = 0; i < count; i++) {
      const a = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
        life: random.range(0.35, 0.8), max: 0.8, color, size: random.range(2, 6),
      });
    }
    if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
  }

  function addScore(points, why) {
    state.score += points;
    state.events.push({ kind: 'score', points, why, at: state.time });
    if (state.events.length > 40) state.events.shift();
  }

  function buildTower(cx = 240) {
    const blocks = [];
    const w = 84, h = 34;
    for (let row = 0; row < 6; row++) {
      const y = FIELD.groundY - h / 2 - row * h;
      const offset = row % 2 === 0 ? 0 : 0;
      const b = engine.add(createBox(cx + offset, y, w, h, { ...mat(row % 2 ? 'wood' : 'steel'), label: 'tower' }));
      if (b) blocks.push(b);
    }
    // A flat cap on top: a ball crown rolls off at the slightest lean,
    // a wide cap just sits there.
    const crown = engine.add(createBox(cx, FIELD.groundY - 6 * 34 - 10, 100, 20, { ...mat('wood'), label: 'tower' }));
    if (crown) blocks.push(crown);
    towerBlocks = blocks;
    return blocks;
  }

  function buildDomino(x0 = 880) {
    const blocks = [];
    for (let i = 0; i < 8; i++) {
      const b = engine.add(createBox(x0 + i * 42, FIELD.groundY - 42, 14, 84, { ...mat('wood'), label: 'domino' }));
      if (b) blocks.push(b);
    }
    dominoBlocks = blocks;
    return blocks;
  }

  function buildBridge() {
    // Five static planks tiled across the river: a pinned plank chain
    // sagged and twisted under its own weight (the joint solver cannot
    // hold an over-constrained chain flat), so the preset bridge is
    // terrain, like the ground. The player can still lay their own
    // planks across the gap with the plank tool — those are dynamic and
    // sag for real. Static planks never touch each other in the solver
    // (static-static pairs are skipped), so they tile cleanly.
    const planks = [];
    const span = GAP.x1 - GAP.x0 + 40;
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = GAP.x0 - 10 + (span / n) * (i + 0.5);
      // Deck flush with the ground (tops at groundY): a raised deck is a
      // 16 px step the car's wheels cannot climb, so the car stalled at
      // the bridge's edge. The deck still spans the pit below.
      const p = engine.add(createBox(x, FIELD.groundY + 8, span / n, 16, { static: true, ...mat('wood'), label: 'bridge' }));
      if (p) planks.push(p);
    }
    bridgePlanks = planks;
    return planks;
  }

  function buildCar(x = 420, y = FIELD.groundY) {
    const chassis = engine.add(createBox(x, y - 52, 110, 30, { ...mat('steel'), label: 'car' }));
    const cabin = engine.add(createBox(x - 8, y - 82, 56, 30, { ...mat('glass'), label: 'car' }));
    const wheelL = engine.add(createCircle(x - 36, y - 22, 20, { ...mat('rubber'), label: 'wheel' }));
    const wheelR = engine.add(createCircle(x + 36, y - 22, 20, { ...mat('rubber'), label: 'wheel' }));
    if (!chassis || !wheelL || !wheelR) return null;
    engine.addJoint(createJoint(chassis, wheelL, -36, 12, 0, 0, 0));
    engine.addJoint(createJoint(chassis, wheelR, 36, 12, 0, 0, 0));
    if (cabin) engine.addJoint(createJoint(chassis, cabin, -8, -15, 0, 15, 0));
    car = { chassis, cabin, wheelL, wheelR };
    return car;
  }

  function buildPlayground() {
    buildTower(240);
    buildDomino(880);
    buildBridge();
    buildCar(420, FIELD.groundY);
    // A few loose balls to play with, dropped on empty ground clear of the
    // tower, the bridge and the domino row so they cannot set anything off.
    engine.add(createCircle(100, 200, 24, { ...mat('rubber'), color: '#f2c94c', label: 'ball' }));
    engine.add(createCircle(160, 120, 18, { ...mat('rubber'), color: '#4fc3f7', label: 'ball' }));
    engine.add(createCircle(780, 180, 26, { ...mat('rubber'), color: '#9b7ede', label: 'ball' }));
  }

  function reset() {
    engine.clear();
    state.time = 0;
    state.score = 0;
    state.partsPlaced = 0;
    state.hits = 0;
    state.particles.length = 0;
    state.flashes.length = 0;
    state.events.length = 0;
    towerBlocks = [];
    dominoBlocks = [];
    bridgePlanks = [];
    car = null;
    ballCrossed = false;
    for (const c of Object.values(state.challenges)) { c.done = false; c.progress = 0; }
    ground();
    buildPlayground();
  }

  function clearDynamic() {
    for (const b of [...engine.bodies]) {
      if (!b.static) engine.remove(b);
    }
    for (const j of [...engine.joints]) j.dead = true;
    towerBlocks = [];
    dominoBlocks = [];
    bridgePlanks = [];
    car = null;
    ballCrossed = false;
    for (const c of Object.values(state.challenges)) { c.done = false; c.progress = 0; }
  }

  function explode(x, y) {
    const R = 280;
    for (const b of engine.bodies) {
      if (b.static || b.dead) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d < R && d > 1) {
        wakeBody(b);
        const force = 900 * (1 - d / R) + 250;
        b.vx += (dx / d) * force;
        b.vy += (dy / d) * force - 200;
        b.av += (Math.random() - 0.5) * 6;
      }
    }
    spawnParticles(x, y, 42, '#ff9a3c', 520);
    spawnParticles(x, y, 24, '#f2c94c', 380);
    spawnParticles(x, y, 18, '#e5534b', 300);
    state.flashes.push({ x, y, r: 30, life: 0.35, max: 0.35 });
    state.events.push({ kind: 'boom', at: state.time });
  }

  function checkChallenges() {
    // Tower: blocks that have moved far from their start or fallen.
    if (towerBlocks.length > 0 && !state.challenges.tower.done) {
      let fallen = 0;
      for (const b of towerBlocks) {
        if (b.dead) { fallen++; continue; }
        if (Math.abs(b.angle) > 0.6 || b.y > FIELD.groundY - 40) fallen++;
      }
      state.challenges.tower.progress = Math.min(1, fallen / 4);
      if (fallen >= 4) {
        state.challenges.tower.done = true;
        addScore(150, 'tower');
        state.events.push({ kind: 'challenge', which: 'tower', at: state.time });
      }
    }
    // Bridge: a ball or wheel that started left of the gap crosses it above
    // the pit floor. (A ball merely spawned right of the gap does not count.)
    if (!state.challenges.bridge.done && !ballCrossed) {
      for (const b of engine.bodies) {
        if (b.static || b.dead) continue;
        if (b.label === 'ball' || b.label === 'wheel') {
          if (b.x < GAP.x0 - 10) b.wasLeft = true;
          // y < groundY + 30: on the deck or flying over it. A ball in
          // the pit sits at y > 650, so it does not count. (The old
          // groundY - 30 cut-off was above the deck itself: a wheel
          // rolling on the deck sits at y ~ 600 and never counted.)
          if (b.wasLeft && b.x > GAP.x1 + 10 && b.y < FIELD.groundY + 30) {
            ballCrossed = true;
            state.challenges.bridge.done = true;
            state.challenges.bridge.progress = 1;
            addScore(200, 'bridge');
            state.events.push({ kind: 'challenge', which: 'bridge', at: state.time });
            break;
          }
        }
      }
      if (!state.challenges.bridge.done) {
        let spanning = 0;
        for (const p of bridgePlanks) {
          if (!p.dead && Math.abs(p.angle) < 0.35 && p.x > GAP.x0 - 20 && p.x < GAP.x1 + 20) spanning++;
        }
        state.challenges.bridge.progress = Math.min(0.9, spanning / 5 * 0.9);
      }
    }
    // Domino: blocks that have tipped over.
    if (dominoBlocks.length > 0 && !state.challenges.domino.done) {
      let tipped = 0;
      for (const b of dominoBlocks) {
        if (b.dead || Math.abs(b.angle) > 0.5) tipped++;
      }
      state.challenges.domino.progress = Math.min(1, tipped / 6);
      if (tipped >= 6) {
        state.challenges.domino.done = true;
        addScore(150, 'domino');
        state.events.push({ kind: 'challenge', which: 'domino', at: state.time });
      }
    }
  }

  let lastHitAt = 0;
  function onContact(c) {
    const now = state.time;
    const rvx = c.b.vx - c.a.vx, rvy = c.b.vy - c.a.vy;
    const speed = Math.abs(rvx * c.nx + rvy * c.ny);
    if (speed > 260 && now - lastHitAt > 0.06) {
      lastHitAt = now;
      state.hits++;
      const n = Math.min(10, Math.floor(speed / 120));
      spawnParticles(c.px, c.py, n, '#ffffff', 180);
    }
  }

  function step() {
    engine.step(STEP, onContact);
    state.time += STEP;
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= STEP;
      p.vy += 900 * STEP;
      p.x += p.vx * STEP;
      p.y += p.vy * STEP;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      const f = state.flashes[i];
      f.life -= STEP;
      f.r += 900 * STEP;
      if (f.life <= 0) state.flashes.splice(i, 1);
    }
    checkChallenges();
  }

  reset();
  return {
    engine, state, reset, clearDynamic, explode, buildTower, buildDomino, buildBridge, buildCar,
    spawnParticles, addScore, step,
    get car() { return car; },
    get towerBlocks() { return towerBlocks; },
    get dominoBlocks() { return dominoBlocks; },
  };
}
