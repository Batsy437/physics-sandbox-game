// Pointer + keyboard input for the canvas. Pointer positions are reported in
// world coordinates; the game decides what each press means for the active tool.
export const ACTION_PAUSE = 1;
export const ACTION_CONFIRM = 2;

export function createInput(canvas, toWorld) {
  const pointers = new Map();
  const keys = new Set();
  let actions = 0;
  let downAt = null;

  function pos(e) {
    return toWorld(e.clientX, e.clientY);
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = pos(e);
    pointers.set(e.pointerId, p);
    downAt = { x: p.x, y: p.y, t: performance.now() };
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pos(e));
  });
  function up(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) downAt = null;
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key === ' ' || e.key.toLowerCase() === 'p') actions |= ACTION_PAUSE;
    if (e.key === 'Enter') actions |= ACTION_CONFIRM;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  return {
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    pointer() {
      const list = [...pointers.values()];
      return list.length ? list[list.length - 1] : null;
    },
    isDown() { return pointers.size > 0; },
    downPoint() { return downAt; },
    key(name) { return keys.has(name.toLowerCase()); },
  };
}
