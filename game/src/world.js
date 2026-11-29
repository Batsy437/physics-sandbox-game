// Gravity Yard world: the static ground with its river gap, the preset builds
// (tower, bridge, domino row, car), the three scored challenges, the score,
// and the particles that fly when things hit hard or a bomb goes off.

import { GAP, MATS, MAX_BODIES, STEP, VIEW } from './config.js';
import { makeBody, makeAnchor, makeEngine, makePin, wakeBody } from './engine.js';

function mat(name) {
  const m = MATS[name];
  return { density: m.density, rest: m.rest, fric: m.fric, mat: name, color: m.color };
}

export function makeWorld(rng) {
  const engine = makeEngine();
  const state = {
    time: 0,
    score: 0,
    best: 0,
    parts: 0,
    hits: 0,
    particles: [],
    flashes: [],
    events: [],
    challenges: {
      tower: { done: false, prog: 0, label: 'tower' },
      bridge: { done: false, prog: 0, label: 'bridge' },
      domino: { done: false, prog: 0, label: 'domino' },
    },
  };
  let towerBlocks = [];
  let dominoes = [];
  let car = null;
  let lastHits = 0;

  function addGround() {
    const g = { ...mat('stone'), fixed: true, shape: 'rect' };
    // Left bank, right bank, riverbed, and the two side walls.
    engine.add(makeBody({ ...g, x: GAP.x0 / 2, y: VIEW.groundY + 50, w: GAP.x0, h: 100, tag: 'ground' }));
    engine.add(makeBody({ ...g, x: (GAP.x1 + VIEW.w) / 2, y: VIEW.groundY + 50, w: VIEW.w - GAP.x1, h: 100, tag: 'ground' }));
    engine.add(makeBody({ ...g, x: (GAP.x0 + GAP.x1) / 2, y: GAP.bedY + 10, w: GAP.x1 - GAP.x0, h: 20, tag: 'riverbed' }));
    engine.add(makeBody({ ...g, x: -12, y: VIEW.h / 2, w: 24, h: VIEW.h, tag: 'wall' }));
    engine.add(makeBody({ ...g, x: VIEW.w + 12, y: VIEW.h / 2, w: 24, h: VIEW.h, tag: 'wall' }));
  }

  function spawn(body) {
    if (engine.bodies.length >= MAX_BODIES) return null;
    engine.add(body);
    state.parts++;
    return body;
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const v = rng.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.4,
        life: rng.range(0.4, 0.9),
        max: 0.9,
        size: rng.range(2, 5),
        color,
      });
    }
    if (state.particles.length > 400) state.particles.splice(0, state.particles.length - 400);
  }

  const world = {
    engine,
    state,
    rng,
    car: null,

    reset() {
      engine.bodies = [];
      engine.joints = [];
      engine.hits = 0;
      state.time = 0;
      state.score = 0;
      state.parts = 0;
      state.hits = 0;
      state.particles = [];
      state.flashes = [];
      state.events = [];
      state.challenges.tower = { done: false, prog: 0, label: 'tower' };
      state.challenges.bridge = { done: false, prog: 0, label: 'bridge' };
      state.challenges.domino = { done: false, prog: 0, label: 'domino' };
      towerBlocks = [];
      dominoes = [];
      car = null;
      this.car = null;
      lastHits = 0;
      addGround();
    },

    clearDynamic() {
      for (const b of [...engine.bodies]) {
        if (!b.fixed) engine.remove(b);
      }
      engine.joints = [];
      towerBlocks = [];
      dominoes = [];
      car = null;
      this.car = null;
      state.challenges.tower = { done: false, prog: 0, label: 'tower' };
      state.challenges.bridge = { done: false, prog: 0, label: 'bridge' };
      state.challenges.domino = { done: false, prog: 0, label: 'domino' };
    },

    buildTower(cx) {
      const w = 96;
      const h = 26;
      const base = VIEW.groundY;
      const blocks = [];
      for (let i = 0; i < 6; i++) {
        const b = spawn(makeBody({
          shape: 'rect', x: cx, y: base - h / 2 - i * h,
          w, h, ...mat(i % 2 === 0 ? 'wood' : 'steel'), tag: 'tower',
        }));
        if (b) blocks.push(b);
      }
      const cap = spawn(makeBody({
        shape: 'rect', x: cx, y: base - 6 * h - 7,
        w: 120, h: 14, ...mat('wood'), tag: 'tower',
      }));
      if (cap) blocks.push(cap);
      towerBlocks = blocks;
      return blocks;
    },

    buildBridge() {
      // Six planks chained with pin joints, ends anchored to the banks:
      // a bridge that sags a little, holds a car, and can be blown apart.
      const n = 6;
      const span = GAP.x1 - GAP.x0;
      const plankLen = span / (n - 1) + 26;
      const y = VIEW.groundY - 7;
      const planks = [];
      for (let i = 0; i < n; i++) {
        const x = GAP.x0 + (span * i) / (n - 1);
        const p = spawn(makeBody({
          shape: 'rect', x, y, w: plankLen, h: 14, ...mat('wood'), tag: 'plank', fixed: true,
        }));
        if (p) planks.push(p);
      }
      for (let i = 0; i + 1 < planks.length; i++) {
        const a = planks[i];
        const b = planks[i + 1];
        // The planks overlap: keep the two pinned ends their built distance
        // apart instead of yanking them together.
        const rest = (b.x - b.w / 2) - (a.x + a.w / 2);
        engine.addJoint(makePin(a, b, a.w / 2, 0, -b.w / 2, 0, Math.abs(rest)));
      }
      // Skip-one pins turn the chain into a truss: without them the deck
      // folds at every joint and sags halfway to the riverbed.
      for (let i = 0; i + 2 < planks.length; i++) {
        const a = planks[i];
        const b = planks[i + 2];
        const rest = (b.x - b.w / 2) - (a.x + a.w / 2);
        engine.addJoint(makePin(a, b, a.w / 2, 0, -b.w / 2, 0, Math.abs(rest)));
      }
      if (planks.length > 0) {
        const first = planks[0];
        const last = planks[planks.length - 1];
        // Anchor each end exactly where that plank's end already is: an
        // anchor stretched even a few pixels whips the whole chain.
        engine.addJoint(makeAnchor(first, -first.w / 2, 0, first.x - first.w / 2, y));
        engine.addJoint(makeAnchor(last, last.w / 2, 0, last.x + last.w / 2, y));
      }
      return planks;
    },

    buildDomino(x0) {
      const row = [];
      for (let i = 0; i < 10; i++) {
        const d = spawn(makeBody({
          shape: 'rect', x: x0 + i * 30, y: VIEW.groundY - 32,
          w: 16, h: 64, ...mat('wood'), tag: 'domino',
        }));
        if (d) row.push(d);
      }
      dominoes = row;
      return row;
    },

    buildCar(x, y) {
      const gy = y ?? VIEW.groundY;
      const chassis = spawn(makeBody({
        shape: 'rect', x, y: gy - 34, w: 118, h: 24, ...mat('steel'), tag: 'car',
      }));
      const cabin = spawn(makeBody({
        shape: 'rect', x: x - 6, y: gy - 58, w: 62, h: 26, ...mat('rubber'), tag: 'car',
      }));
      const wheelL = spawn(makeBody({
        shape: 'circle', x: x - 38, y: gy - 22, r: 22, ...mat('rubber'), color: '#333a48', tag: 'wheel',
      }));
      const wheelR = spawn(makeBody({
        shape: 'circle', x: x + 38, y: gy - 22, r: 22, ...mat('rubber'), color: '#333a48', tag: 'wheel',
      }));
      if (!chassis || !wheelL || !wheelR) return null;
      engine.addJoint(makePin(chassis, wheelL, -38, 12, 0, 0));
      engine.addJoint(makePin(chassis, wheelR, 38, 12, 0, 0));
      if (cabin) engine.addJoint(makePin(chassis, cabin, -6, -12, 0, 13));
      car = { chassis, cabin, wheelL, wheelR };
      this.car = car;
      return car;
    },

    buildDefault() {
    // Ground first: two fixed banks with the river gap between them.
    // Without these, every body is in free fall through the floor.
    // Only add it once: reset() calls buildDefault again on a world
    // that already has its banks.
    if (!engine.bodies.some((b) => b.tag === 'ground')) {
      const leftBank = makeBody({ shape: 'rect', x: GAP.x0 / 2, y: VIEW.groundY + 50, w: GAP.x0, h: 100, fixed: true, density: 0.0022, rest: 0.04, fric: 0.65, mat: 'stone', tag: 'ground' });
      const rightBank = makeBody({ shape: 'rect', x: (GAP.x1 + 1280) / 2, y: VIEW.groundY + 50, w: 1280 - GAP.x1, h: 100, fixed: true, density: 0.0022, rest: 0.04, fric: 0.65, mat: 'stone', tag: 'ground' });
      engine.add(leftBank);
      engine.add(rightBank);
    }
      // Layout, left to right: tower, car with a clear run to the bridge,
      // the bridge over the river, the domino row, then loose balls — nothing
      // overlaps anything else at spawn.
      this.buildTower(330);
      this.buildBridge();
      this.buildDomino(800);
      this.buildCar(480);
      const colors = ['#e5534b', '#f2c94c', '#4fc3f7'];
      for (let i = 0; i < 3; i++) {
        spawn(makeBody({
          shape: 'circle', x: 1120 + i * 52, y: VIEW.groundY - 24 - i * 8,
          r: 22, ...mat('rubber'), color: colors[i], tag: 'ball',
        }));
      }
    },

    explode(x, y) {
      engine.explode(x, y, 190, 620);
      burst(x, y, '#ffb703', 26, 420);
      burst(x, y, '#ef476f', 14, 300);
      state.flashes.push({ x, y, r: 30, life: 0.25, max: 0.25 });
    },

    step() {
      engine.step(STEP);
      state.time += STEP;
      // Collision sounds: count fresh hard hits since the last step.
      if (engine.hits > lastHits) {
        state.hits = engine.hits;
        state.events.push({ kind: 'hit', at: state.time });
        lastHits = engine.hits;
      }
      // Particles.
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= STEP;
        p.vy += 900 * STEP;
        p.x += p.vx * STEP;
        p.y += p.vy * STEP;
        if (p.life <= 0 || p.y > VIEW.h) state.particles.splice(i, 1);
      }
      for (let i = state.flashes.length - 1; i >= 0; i--) {
        const f = state.flashes[i];
        f.life -= STEP;
        f.r += 500 * STEP;
        if (f.life <= 0) state.flashes.splice(i, 1);
      }
      this.updateChallenges();
    },

    drive(dir) {
    if (!this.car) return;
    for (const w of this.engine.bodies) {
      if (w.tag === 'wheel' && !w.dead) w.av += dir * 2.5;
    }
  },

    updateChallenges() {
      // Tower: a block counts as toppled when it tips over or slides away.
      if (towerBlocks.length > 0) {
        let toppled = 0;
        for (const b of towerBlocks) {
          if (b.dead) { toppled++; continue; }
          const tipped = Math.abs(b.rot) > 0.65;
          const moved = Math.hypot(b.x - b.homeX, b.y - b.homeY) > 70;
          if (tipped || moved) toppled++;
        }
        const c = state.challenges.tower;
        c.prog = Math.min(1, toppled / 4);
        if (!c.done && toppled >= 4) this.complete('tower', 150);
      }
      // Bridge: a ball or wheel born on the left bank ends up on the right.
      if (!state.challenges.bridge.done) {
        for (const b of engine.bodies) {
          if (b.dead || b.fixed || b.shape !== 'circle') continue;
          if ((b.tag === 'ball' || b.tag === 'wheel') && b.bornX < GAP.x0 && b.x > GAP.x1 && b.y < VIEW.groundY + 30) {
            this.complete('bridge', 200);
            break;
          }
        }
      }
      // Domino: count the fallen pieces of the row.
      if (dominoes.length > 0) {
        let fallen = 0;
        for (const d of dominoes) {
          if (d.dead || Math.abs(d.rot) > 0.6) fallen++;
        }
        const c = state.challenges.domino;
        c.prog = Math.min(1, fallen / 6);
        if (!c.done && fallen >= 6) this.complete('domino', 150);
      }
    },

    complete(key, points) {
      const c = state.challenges[key];
      if (c.done) return;
      c.done = true;
      c.prog = 1;
      state.score += points;
      if (state.score > state.best) state.best = state.score;
      state.events.push({ kind: 'challenge', key, at: state.time });
    },
  };
  return world;
}
