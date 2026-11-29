// Pointer and keyboard input: the game polls this every frame, so a press
// is never lost between frames and a key held down keeps working.

export const ACT_PAUSE = 1;
export const ACT_CONFIRM = 2;

export function makeInput(canvas, toWorld) {
  const keys = new Set();
  const pressed = new Set();
  let pointer = null;
  let down = false;
  let clicked = false;
  let actions = 0;

  function posOf(e) {
    const rect = canvas.getBoundingClientRect();
    return toWorld(e.clientX - rect.left, e.clientY - rect.top);
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    down = true;
    clicked = true;
    pointer = posOf(e);
    actions |= ACT_CONFIRM;
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer = posOf(e);
  });
  const release = () => { down = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!e.repeat) {
      pressed.add(k);
      if (k === ' ' || k === 'enter') actions |= ACT_PAUSE;
      if (k === 'enter') actions |= ACT_CONFIRM;
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  return {
    pointer: () => pointer,
    isDown: () => down,
    key: (k) => keys.has(k.toLowerCase()),
    wasPressed(k) {
      const hit = pressed.has(k.toLowerCase());
      if (hit) pressed.delete(k.toLowerCase());
      return hit;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeClick() {
      const c = clicked;
      clicked = false;
      return c;
    },
    clearPressed() {
      pressed.clear();
    },
  };
}
