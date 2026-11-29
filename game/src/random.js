// A tiny seeded random number generator, so a ?seed=N run is the same every time.
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  }
  return {
    next,
    range(min, max) { return min + (max - min) * next(); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
  };
}
