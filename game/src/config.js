// Gravity Yard — every tuning number lives here, so the engine, the world
// and the renderer all agree on the size of the yard and the feel of gravity.
// The play field is a fixed 1280x720 logical area; the renderer scales it to
// fit any window, so no rule below depends on the screen size.

export const VIEW = { w: 1280, h: 720, groundY: 620 };

// The river gap cut into the ground: nothing solid between x0 and x1 until
// the riverbed, 80 px below the ground line.
export const GAP = { x0: 560, x1: 720, bedY: 700 };

/** Fixed simulation step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;
/** Substeps per fixed step, for stiffer stacks. */
export const SUBSTEPS = 2;
/** Velocity-solver passes per substep. */
export const VEL_ITERS = 20;
/** Joint-solver passes per substep. */
export const JOINT_ITERS = 10;
/** How hard the solver pushes overlapping bodies apart (0..1). */
export const BAUMGARTE = 0;
/** Overlap smaller than this is tolerated, not corrected. */
export const SLOP = 0.5;
/** A body slower than this, for this long, falls asleep. */
export const SLEEP_SPEED = 10;
export const SLEEP_TIME = 0.1;

/** Most bodies that can exist at once; spawning stops past this. */
export const MAX_BODIES = 170;

export const GRAVITY = {
  moon: { x: 0, y: 520, label: 'moon' },
  earth: { x: 0, y: 1500, label: 'earth' },
  jupiter: { x: 0, y: 2800, label: 'jupiter' },
};

/** Material table: density, bounce, grip and the colours the renderer uses. */
export const MATS = {
  wood: { density: 0.0012, rest: 0.06, fric: 0.55, color: '#c98a4b', dark: '#9d6527', light: '#e2ab6d' },
  steel: { density: 0.0028, rest: 0.16, fric: 0.32, color: '#8d9bb0', dark: '#5f6d84', light: '#b6c3d6' },
  rubber: { density: 0.0009, rest: 0.72, fric: 0.5, color: '#e5534b', dark: '#b23a33', light: '#ff7a6e' },
  stone: { density: 0.0022, rest: 0.04, fric: 0.65, color: '#9a938a', dark: '#6f6862', light: '#c0b8ae' },
};

export const PALETTE = {
  skyTop: '#1d2f4a',
  skyMid: '#33507a',
  skyLow: '#7d9cc4',
  hillFar: '#2c4a6e',
  hillNear: '#24405f',
  sun: '#ffd166',
  ground: '#5b4632',
  groundTop: '#7fb069',
  river: '#3f8fbf',
  riverDeep: '#2a6a94',
  ink: '#f4efe6',
  dim: '#b9c4d4',
  accent: '#ffb703',
  danger: '#ef476f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

export const BEST_KEY = 'gravity-yard.best';
export const LANG_KEY = 'gravity-yard.lang';
