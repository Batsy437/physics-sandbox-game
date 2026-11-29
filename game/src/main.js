// Gravity Yard boot and the one game loop: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. ?seed=N fixes the random pattern. ?shot=tower|bridge|domino|phone
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, GRAVITY, MATS, STEP, VIEW } from './config.js';
import { mulberry32 } from './rng.js';
import { makeWorld } from './world.js';
import { makeBody } from './engine.js';
import { ACT_CONFIRM, ACT_PAUSE, makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { makeUI } from './ui.js';
import { stageScene } from './shots.js';

const MAX_FRAME = 0.25;
const TOOL_KEYS = { 1: 'grab', 2: 'ball', 3: 'box', 4: 'plank', 5: 'wheel', 6: 'bomb', 7: 'erase' };
const BALL_COLORS = ['#e5534b', '#f2c94c', '#4fc3f7', '#9b7ede', '#58c98a'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = makeWorld(mulberry32(seed));
const renderer = makeRenderer(canvas);
const audio = makeAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch { /* storage off */ }
}

let tool = 'grab';
let gravityName = 'earth';
let screen = SCREEN_TITLE;
let paused = false;
let best = readBest();
let grabbed = null;
let bombs = [];
let ghost = null;

world.state.best = best;
world.reset();
world.buildDefault();

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function removeTag(tag) {
  for (const b of [...world.engine.bodies]) {
    if (!b.fixed && b.tag === tag) world.engine.remove(b);
  }
}

const ui = makeUI({
  onTool: (name) => { tool = name; ui.setTool(name); },
  onPreset: (name) => {
    audio.unlock();
    if (screen === SCREEN_TITLE) startGame();
    if (name === 'tower') {
      removeTag('tower');
      world.state.challenges.tower = { done: false, prog: 0, label: 'tower' };
      world.buildTower(330);
    } else if (name === 'bridge') {
      removeTag('plank');
      world.buildBridge();
    } else if (name === 'domino') {
      removeTag('domino');
      world.state.challenges.domino = { done: false, prog: 0, label: 'domino' };
      world.buildDomino(800);
    } else if (name === 'car') {
      const old = world.car;
      if (old) {
        for (const part of [old.chassis, old.cabin, old.wheelL, old.wheelR]) {
          if (part) world.engine.remove(part);
        }
      }
      world.buildCar(480);
    }
    audio.pop();
  },
  onClear: () => {
    world.clearDynamic();
    audio.erase();
    announce(ui.t('cleared'));
  },
  onPause: () => togglePause(),
  onReset: () => {
    world.reset();
    world.buildDefault();
    bombs = [];
    grabbed = null;
    if (screen !== SCREEN_PLAY) startGame();
  },
  onSound: () => {
    audio.setEnabled(!audio.enabled);
    ui.setSound(audio.enabled);
  },
  onLang: () => { /* texts already swapped by the UI layer */ },
  onGravity: (name) => {
    gravityName = name;
    world.engine.setGravity({ ...GRAVITY[name] });
    ui.setGravity(name);
  },
});
ui.setGravity('earth');
ui.setSound(true);

function startGame() {
  screen = SCREEN_PLAY;
  paused = false;
  ui.setPaused(false);
  announce(ui.t('ready'));
}

function togglePause() {
  if (screen !== SCREEN_PLAY) return;
  paused = !paused;
  ui.setPaused(paused);
  announce(paused ? ui.t('paused') : ui.t('ready'));
}

function mat(name) {
  const m = MATS[name];
  return { density: m.density, rest: m.rest, fric: m.fric, mat: name, color: m.color };
}

function spawnBody(body) {
  world.engine.add(body);
  world.state.parts++;
  return body;
}

function spawnAt(p) {
  let body = null;
  if (tool === 'ball') {
    const color = BALL_COLORS[Math.floor(Math.random() * BALL_COLORS.length)];
    body = spawnBody(makeBody({ shape: 'circle', x: p.x, y: p.y, r: 22, ...mat('rubber'), color, tag: 'ball' }));
  } else if (tool === 'box') {
    body = spawnBody(makeBody({
      shape: 'rect', x: p.x, y: p.y, w: 56, h: 56,
      ...mat(Math.random() < 0.5 ? 'wood' : 'steel'), tag: 'box',
    }));
  } else if (tool === 'plank') {
    body = spawnBody(makeBody({ shape: 'rect', x: p.x, y: p.y, w: 120, h: 16, ...mat('wood'), tag: 'plank' }));
  } else if (tool === 'wheel') {
    body = spawnBody(makeBody({ shape: 'circle', x: p.x, y: p.y, r: 24, ...mat('rubber'), color: '#333a48', tag: 'wheel' }));
  }
  if (body) audio.pop();
  return body;
}

function placeBomb(p) {
  const body = spawnBody(makeBody({
    shape: 'circle', x: p.x, y: p.y, r: 18,
    density: 0.001, rest: 0.1, fric: 0.5, mat: 'steel', color: '#333a48', tag: 'bomb',
  }));
  if (body) {
    bombs.push({ body, fuse: 0.6 });
    audio.pop();
  }
}

function runShot(name) {
  const scene = stageScene(name, world);
  for (let i = 0; i < scene.steps; i++) {
    if (scene.drive) world.drive(scene.drive);
    world.step();
  }
  ui.update(world.state, tool);
  let painted = 0;
  function paint() {
    renderer.draw(world, SCREEN_PLAY, {
      titleText: ui.t('titleLine'),
      startText: ui.t('start'),
      pausedText: ui.t('paused'),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = makeInput(canvas, renderer.toWorld);
  let accumulator = 0;
  let last = performance.now();
  let lastHud = 0;
  let lastEvents = 0;

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & (ACT_CONFIRM | ACT_PAUSE)) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (actions & ACT_PAUSE && screen === SCREEN_PLAY) togglePause();
    else if (actions & ACT_CONFIRM) {
      audio.unlock();
      if (screen !== SCREEN_PLAY || paused) return;
      const p = input.pointer();
      if (!p) return;
      if (tool === 'grab') {
        const b = world.engine.pick(p.x, p.y);
        if (b) grabbed = { body: b, ox: p.x - b.x, oy: p.y - b.y };
      } else if (tool === 'erase') {
        const b = world.engine.pick(p.x, p.y);
        if (b) {
          world.engine.remove(b);
          audio.erase();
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
      if (input.wasPressed(key)) {
        tool = name;
        ui.setTool(name);
      }
    }
    if (input.wasPressed('r')) {
      world.reset();
      world.buildDefault();
      bombs = [];
      grabbed = null;
    }
    if (input.wasPressed('g')) {
      const names = ['moon', 'earth', 'jupiter'];
      const next = names[(names.indexOf(gravityName) + 1) % names.length];
      gravityName = next;
      world.engine.setGravity({ ...GRAVITY[next] });
      ui.setGravity(next);
    }
  }

  function stepWorld() {
    let drive = 0;
    if (input.key('a') || input.key('arrowleft')) drive = -1;
    if (input.key('d') || input.key('arrowright')) drive = 1;
    if (drive !== 0) world.drive(drive);
    if (grabbed && !grabbed.body.dead) {
      const p = input.pointer();
      if (p && input.isDown()) {
        const b = grabbed.body;
        const tx = p.x - grabbed.ox;
        const ty = p.y - grabbed.oy;
        b.vx += ((tx - b.x) * 14 - b.vx) * 0.35;
        b.vy += ((ty - b.y) * 14 - b.vy) * 0.35;
        b.av *= 0.8;
      } else {
        grabbed = null;
      }
    }
    for (let i = bombs.length - 1; i >= 0; i--) {
      const bomb = bombs[i];
      bomb.fuse -= STEP;
      if (bomb.fuse <= 0) {
        world.explode(bomb.body.x, bomb.body.y);
        world.engine.remove(bomb.body);
        audio.boom();
        bombs.splice(i, 1);
      }
    }
    world.step();
    // Sounds and announcements for what just happened.
    const events = world.state.events;
    for (let i = lastEvents; i < events.length; i++) {
      const e = events[i];
      if (e.kind === 'hit') audio.thud(0.4);
      else if (e.kind === 'challenge') {
        audio.chime();
        announce(`${ui.t(`${e.key}Name`)} · ${ui.t('done')}`);
      }
    }
    lastEvents = events.length;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    world.state.best = Math.max(best, world.state.score);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleKeys();
    if (screen === SCREEN_PLAY && !paused) {
      while (accumulator >= STEP) {
        stepWorld();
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
    const p = input.pointer();
    ghost = null;
    if (p && screen === SCREEN_PLAY && !paused) {
      if (tool === 'ball') ghost = { kind: 'circle', x: p.x, y: p.y, r: 22 };
      else if (tool === 'box') ghost = { kind: 'box', x: p.x, y: p.y, w: 56, h: 56 };
      else if (tool === 'plank') ghost = { kind: 'box', x: p.x, y: p.y, w: 120, h: 16 };
      else if (tool === 'wheel') ghost = { kind: 'circle', x: p.x, y: p.y, r: 24 };
      else if (tool === 'bomb') ghost = { kind: 'circle', x: p.x, y: p.y, r: 18 };
    }
    renderer.draw(world, paused ? SCREEN_PAUSED : screen, {
      ghost,
      dragLine: grabbed && input.pointer()
        ? { x1: grabbed.body.x, y1: grabbed.body.y, x2: input.pointer().x, y2: input.pointer().y }
        : null,
      titleText: ui.t('titleLine'),
      startText: ui.t('start'),
      pausedText: ui.t('paused'),
    });
    if (now - lastHud > 200) {
      lastHud = now;
      world.state.best = best;
      ui.update(world.state);
    }
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
