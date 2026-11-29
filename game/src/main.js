// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there.
//
// ?seed=N fixes the random pattern. ?shot=tower|bridge|domino|phone (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { FIELD, GRAVITY, MATERIALS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createCircle, createBox, wakeBody } from './physics.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const TOOL_KEYS = { 1: 'grab', 2: 'ball', 3: 'box', 4: 'plank', 5: 'wheel', 6: 'bomb', 7: 'erase' };
const BALL_COLORS = ['#e5534b', '#f2c94c', '#4fc3f7', '#9b7ede', '#58c98a'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem('gravity-yard.best') ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem('gravity-yard.best', String(value)); }
  catch { /* storage off */ }
}

let tool = 'grab';
let gravityName = 'earth';
let screen = SCREEN_TITLE;
let paused = false;
let best = readBest();
let grabbed = null;
let bombs = [];
let lastHits = 0;
let lastChallenges = { tower: false, bridge: false, domino: false };
let ghost = null;

const ui = createUI({
  onTool: (name) => { tool = name; ui.setTool(name); },
  onPreset: (name) => {
    sound.unlock();
    if (screen === SCREEN_TITLE) startGame();
    if (name === 'tower') world.buildTower(240);
    else if (name === 'bridge') world.buildBridge();
    else if (name === 'domino') world.buildDomino(880);
    else if (name === 'car') world.buildCar(420, FIELD.groundY);
    sound.pop();
  },
  onClear: () => { world.clearDynamic(); sound.erase(); },
  onPause: () => togglePause(),
  onReset: () => { world.reset(); bombs = []; grabbed = null; if (screen !== SCREEN_PLAY) startGame(); },
  onSound: () => { sound.setEnabled(!sound.enabled); ui.setSound(sound.enabled); },
  onLang: (lang) => { ui.applyLang(); },
  onGravity: (name) => {
    gravityName = name;
    world.engine.gravity = { ...GRAVITY[name] };
    for (const b of world.engine.bodies) wakeBody(b);
    ui.setGravity(name);
  },
});
ui.setGravity('earth');
ui.setSound(true);

function announce(message) { status.textContent = message; }

function startGame() {
  world.reset();
  bombs = [];
  grabbed = null;
  screen = SCREEN_PLAY;
  paused = false;
  ui.setPaused(false);
  announce(ui.t('start'));
}

function togglePause() {
  if (screen !== SCREEN_PLAY) return;
  paused = !paused;
  ui.setPaused(paused);
  announce(paused ? ui.t('paused') : ui.t('start'));
}

function bodyAt(p) {
  const bodies = world.engine.bodies;
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.static || b.dead) continue;
    if (b.kind === 'circle') {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = p.x - b.x, dy = p.y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function mat(name) {
  const m = MATERIALS[name];
  return { density: m.density, restitution: m.restitution, friction: m.friction, material: name, color: m.color };
}

function spawnAt(p) {
  const engine = world.engine;
  let body = null;
  if (tool === 'ball') {
    const color = BALL_COLORS[Math.floor(Math.random() * BALL_COLORS.length)];
    body = engine.add(createCircle(p.x, p.y, 22, { ...mat('rubber'), color, label: 'ball' }));
  } else if (tool === 'box') {
    body = engine.add(createBox(p.x, p.y, 56, 56, { ...mat(Math.random() < 0.5 ? 'wood' : 'steel'), label: 'box' }));
  } else if (tool === 'plank') {
    body = engine.add(createBox(p.x, p.y, 110, 16, { ...mat('wood'), label: 'plank' }));
  } else if (tool === 'wheel') {
    body = engine.add(createCircle(p.x, p.y, 24, { ...mat('rubber'), color: '#333a48', label: 'wheel' }));
  }
  if (body) {
    world.state.partsPlaced++;
    sound.pop();
  }
  return body;
}

function placeBomb(p) {
  const body = world.engine.add(createCircle(p.x, p.y, 18, {
    density: 0.001, restitution: 0.1, friction: 0.5, material: 'steel', color: '#333a48', label: 'bomb',
  }));
  if (body) {
    bombs.push({ body, fuse: 0.6 });
    world.state.partsPlaced++;
    sound.pop();
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Paint synchronously, twice: headless screenshot runs do not reliably
  // fire requestAnimationFrame, so a shot that waits for rAF leaves the
  // canvas blank. The staged scene is already fully simulated, so there
  // is nothing to wait for.
  const overlay = {
    titleText: ui.t('titleLine'),
    startText: ui.t('start'),
    pausedText: ui.t('paused'),
  };
  renderer.draw(world, scene.screen, overlay);
  renderer.draw(world, scene.screen, overlay);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas, renderer.toWorld);
  let accumulator = 0;
  let last = performance.now();
  let lastHud = 0;

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) togglePause();
    else if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE) { startGame(); return; }
      if (screen !== SCREEN_PLAY || paused) return;
      const p = input.pointer();
      if (!p) return;
      if (tool === 'grab') {
        const b = bodyAt(p);
        if (b) { wakeBody(b); grabbed = { body: b, ox: p.x - b.x, oy: p.y - b.y }; }
      } else if (tool === 'erase') {
        const b = bodyAt(p);
        if (b) {
          world.engine.remove(b);
          for (const j of world.engine.joints) {
            if (j.a === b || j.b === b) j.dead = true;
          }
          // Whatever was resting on it must fall now, not float.
          for (const other of world.engine.bodies) wakeBody(other);
          sound.erase();
        }
      } else if (tool === 'bomb') {
        placeBomb(p);
      } else {
        spawnAt(p);
      }
    }
  }

  function handleKeys() {
    for (const [key, name] of Object.entries(TOOL_KEYS)) {
      if (input.key(key)) { tool = name; ui.setTool(name); }
    }
    if (input.key('r')) { world.reset(); bombs = []; grabbed = null; }
    if (input.key('g')) {
      const names = ['moon', 'earth', 'jupiter'];
      const next = names[(names.indexOf(gravityName) + 1) % names.length];
      gravityName = next;
      world.engine.gravity = { ...GRAVITY[next] };
      for (const b of world.engine.bodies) wakeBody(b);
      ui.setGravity(next);
    }
  }

  function step() {
    // Drive the car with A/D or arrow keys.
    let drive = 0;
    if (input.key('a') || input.key('arrowleft')) drive = -1;
    if (input.key('d') || input.key('arrowright')) drive = 1;
    if (drive !== 0 && world.car) {
      for (const w of [world.car.wheelL, world.car.wheelR, world.car.chassis, world.car.cabin]) {
        wakeBody(w);
      }
      for (const w of [world.car.wheelL, world.car.wheelR]) {
        if (w) w.av += (drive * 11 - w.av) * 0.2;
      }
      world.car.chassis.vx += drive * 240 * STEP;
    }
    // Dragging a grabbed body: pull it toward the pointer like a spring.
    if (grabbed && !grabbed.body.dead) {
      const p = input.pointer();
      if (p && input.isDown()) {
        const b = grabbed.body;
        wakeBody(b);
        const tx = p.x - grabbed.ox, ty = p.y - grabbed.oy;
        b.vx += ((tx - b.x) * 14 - b.vx) * 0.35;
        b.vy += ((ty - b.y) * 14 - b.vy) * 0.35;
        b.av *= 0.8;
      } else {
        grabbed = null;
      }
    }
    // Bomb fuses.
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i];
      bomb.fuse -= STEP;
      if (bomb.fuse <= 0) {
        world.explode(bomb.body.x, bomb.body.y);
        world.engine.remove(bomb.body);
        sound.boom();
        bombs.splice(i, 1);
      }
    }
    world.step();
    // Sounds and chimes for what just happened.
    if (world.state.hits > lastHits) {
      lastHits = world.state.hits;
      sound.thud(0.4);
    }
    for (const key of ['tower', 'bridge', 'domino']) {
      const done = world.state.challenges[key].done;
      if (done && !lastChallenges[key]) sound.chime();
      lastChallenges[key] = done;
    }
    world.state.best = Math.max(best, world.state.score);
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleKeys();
    if (screen === SCREEN_PLAY && !paused) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        world.step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // Spawn ghost under the pointer.
    const p = input.pointer();
    ghost = null;
    if (p && screen === SCREEN_PLAY && !paused) {
      if (tool === 'ball') ghost = { kind: 'circle', x: p.x, y: p.y, r: 22 };
      else if (tool === 'box') ghost = { kind: 'box', x: p.x, y: p.y, w: 56, h: 56 };
      else if (tool === 'plank') ghost = { kind: 'box', x: p.x, y: p.y, w: 110, h: 16 };
      else if (tool === 'wheel') ghost = { kind: 'circle', x: p.x, y: p.y, r: 24 };
      else if (tool === 'bomb') ghost = { kind: 'circle', x: p.x, y: p.y, r: 18 };
    }
    renderer.draw(world, paused ? SCREEN_PAUSED : screen, {
      ghost,
      dragLine: grabbed && input.pointer() ? { x1: grabbed.body.x, y1: grabbed.body.y, x2: input.pointer().x, y2: input.pointer().y } : null,
      titleText: ui.t('titleLine'),
      startText: ui.t('start'),
      pausedText: ui.t('paused'),
    });
    if (now - lastHud > 200) {
      lastHud = now;
      world.state.best = best;
      ui.update(world.state, tool);
    }
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
