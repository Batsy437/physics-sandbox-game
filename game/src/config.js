// Gravity Yard — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;
/** Substeps per fixed step, for stiffer stacks. */
export const SUBSTEPS = 2;
/** Contact solver iterations per substep. */
export const ITERATIONS = 32;
/** Joint (pin / distance) solver iterations per substep. */
export const JOINT_ITERATIONS = 16;

export const GRAVITY = {
  moon: { x: 0, y: 480, label: 'moon' },
  earth: { x: 0, y: 1400, label: 'earth' },
  jupiter: { x: 0, y: 2600, label: 'jupiter' },
};

/** Most bodies that can exist at once; the world stops spawning past this. */
export const MAX_BODIES = 160;

export const MATERIALS = {
  wood: { density: 0.0012, restitution: 0.08, friction: 0.55, color: '#c98a4b', dark: '#a06a32', light: '#e0aa6e' },
  steel: { density: 0.0028, restitution: 0.18, friction: 0.3, color: '#8d9bb0', dark: '#66748a', light: '#b3c0d4' },
  rubber: { density: 0.0009, restitution: 0.72, friction: 0.85, color: '#e5534b', dark: '#b23a33', light: '#ff7a6e' },
  stone: { density: 0.0022, restitution: 0.05, friction: 0.7, color: '#9a938a', dark: '#6f6862', light: '#bdb5ab' },
  glass: { density: 0.001, restitution: 0.35, friction: 0.2, color: '#7fd4d1', dark: '#4ea8a5', light: '#a9e8e5' },
};

export const PALETTE = {
  skyTop: '#1c2b4a',
  skyBottom: '#3d5a80',
  ground: '#5a4632',
  groundTop: '#7a5c40',
  gap: '#101623',
  panel: '#202634',
  panelEdge: '#39415a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#f2c94c',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gravity-yard.best';
export const LANG_KEY = 'gravity-yard.lang';
