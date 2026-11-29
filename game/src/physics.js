// Gravity Yard physics: a small rigid-body engine written for this game.
// Circles and oriented boxes, gravity, sequential-impulse contacts with
// restitution and Coulomb friction, and pin / distance joints solved as
// position constraints. No library, no network: every number lives here.
//
// Units are pixels and seconds. A body is a plain object:
//   { kind: 'circle' | 'box', x, y, vx, vy, angle, av, invMass, invInertia,
//     restitution, friction, static, r | w, h, material, color, label, id }
import { ITERATIONS, JOINT_ITERATIONS, MAX_BODIES } from './config.js';

let nextId = 1;

export function bodyMass(body) {
  if (body.static) return 0;
  const area = body.kind === 'circle' ? Math.PI * body.r * body.r : body.w * body.h;
  return area * body.density;
}

export function createCircle(x, y, r, opts = {}) {
  const body = {
    id: nextId++, kind: 'circle', x, y, vx: 0, vy: 0, angle: 0, av: 0,
    r, density: opts.density ?? 0.001, restitution: opts.restitution ?? 0.3,
    friction: opts.friction ?? 0.5, static: !!opts.static,
    material: opts.material ?? 'rubber', color: opts.color ?? '#e5534b',
    label: opts.label ?? '', born: opts.born ?? 0, dead: false,
  };
  finishBody(body);
  return body;
}

export function createBox(x, y, w, h, opts = {}) {
  const body = {
    id: nextId++, kind: 'box', x, y, vx: 0, vy: 0, angle: opts.angle ?? 0, av: 0,
    w, h, density: opts.density ?? 0.0012, restitution: opts.restitution ?? 0.1,
    friction: opts.friction ?? 0.55, static: !!opts.static,
    material: opts.material ?? 'wood', color: opts.color ?? '#c98a4b',
    label: opts.label ?? '', born: opts.born ?? 0, dead: false,
  };
  finishBody(body);
  return body;
}

function finishBody(body) {
  const mass = bodyMass(body);
  body.invMass = mass > 0 ? 1 / mass : 0;
  let inertia = 0;
  if (mass > 0) {
    inertia = body.kind === 'circle'
      ? 0.5 * mass * body.r * body.r
      : (mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  body.invInertia = inertia > 0 ? 1 / inertia : 0;
  // Sleeping: a body that has sat almost still for a while freezes. This
  // is what keeps a tall stack and a thin domino row standing: without it
  // the solver's tiny per-step residual leans them until they fall over.
  body.sleeping = false;
  body.sleepTimer = 0;
}

/** Wake a sleeping body (something hit it, or the player grabbed it). */
export function wakeBody(body) {
  if (!body) return;
  body.sleeping = false;
  body.sleepTimer = 0;
}

/** World axes of a box's local axes. */
function boxAxes(body) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function boxCorners(body) {
  const hw = body.w / 2, hh = body.h / 2;
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([lx, ly]) => ({ x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c }));
}

function project(corners, axis) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function overlap(a, b) {
  return Math.min(a.max, b.max) - Math.max(a.min, b.min);
}

function cross(ax, ay, bx, by) { return ax * by - ay * bx; }

/**
 * Narrow phase. Returns an array of contacts (a box pair resting face to
 * face needs two, or a stack pivots on one point and topples on its own).
 * Each contact: {a, b, nx, ny, penetration, px, py} (normal points from a to b).
 */
export function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const c = circleCircle(a, b);
    return c ? [c] : [];
  }
  // circleBox's normal always points from the BOX to the CIRCLE, so the
  // (circle, box) order flips it and the (box, circle) order keeps it: the
  // contact normal must always point from a to b.
  if (a.kind === 'circle' && b.kind === 'box') {
    const c = circleBox(a, b);
    if (!c) return [];
    return [{ a, b, nx: -c.nx, ny: -c.ny, penetration: c.penetration, px: c.px, py: c.py }];
  }
  if (a.kind === 'box' && b.kind === 'circle') {
    const c = circleBox(b, a);
    if (!c) return [];
    return [{ a, b, nx: c.nx, ny: c.ny, penetration: c.penetration, px: c.px, py: c.py }];
  }
  return boxBox(a, b);
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = a.r + b.r;
  if (distSq >= minDist * minDist || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return { a, b, nx: dx / dist, ny: dy / dist, penetration: minDist - dist, px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r };
}

function circleBox(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const ddx = lx - cx, ddy = ly - cy;
  const distSq = ddx * ddx + ddy * ddy;
  if (distSq >= circle.r * circle.r) return null;
  let nx, ny, penetration, px, py;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    // Closest point back to world space.
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    const wx = cx * cc - cy * ss, wy = cx * ss + cy * cc;
    px = box.x + wx; py = box.y + wy;
    nx = (circle.x - px) / dist; ny = (circle.y - py) / dist;
    penetration = circle.r - dist;
  } else {
    // Centre inside the box: push out along the smallest exit axis.
    const exits = [
      { d: hw - Math.abs(lx), nx: lx >= 0 ? 1 : -1, ny: 0 },
      { d: hh - Math.abs(ly), nx: 0, ny: ly >= 0 ? 1 : -1 },
    ];
    const e = exits[0].d < exits[1].d ? exits[0] : exits[1];
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    nx = e.nx * cc - e.ny * ss; ny = e.nx * ss + e.ny * cc;
    penetration = circle.r + e.d;
    px = circle.x - nx * circle.r; py = circle.y - ny * circle.r;
  }
  return { a: circle, b: box, nx, ny, penetration, px, py };
}

function pointInBox(p, box, tol) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = p.x - box.x, dy = p.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= box.w / 2 + tol && Math.abs(ly) <= box.h / 2 + tol;
}

function boxBox(a, b) {
  const cornersA = boxCorners(a), cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity, bestAxis = null;
  for (const axis of axes) {
    const pa = project(cornersA, axis), pb = project(cornersB, axis);
    const o = overlap(pa, pb);
    if (o <= 0) return [];
    if (o < minOverlap) { minOverlap = o; bestAxis = axis; }
  }
  // Normal from a to b.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: every corner of either box that lies inside the other.
  // A face resting on a face gives two points, which is what keeps a stack
  // from pivoting on a single point and toppling by itself.
  const points = [];
  for (const p of [...cornersA, ...cornersB]) {
    const inside = cornersA.includes(p) ? pointInBox(p, b, 1.5) : pointInBox(p, a, 1.5);
    if (!inside) continue;
    if (points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 4)) continue;
    points.push(p);
    if (points.length >= 3) break;
  }
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  return points.map((p) => ({ a, b, nx, ny, penetration: minOverlap, px: p.x, py: p.y }));
}

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0 || body.sleeping) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x, ry = py - body.y;
  body.av += body.invInertia * cross(rx, ry, ix, iy);
}

function solveContact(c) {
  const { a, b } = c;
  // A sleeping body acts as a static one inside the solver.
  const aIM = a.sleeping ? 0 : a.invMass, aII = a.sleeping ? 0 : a.invInertia;
  const bIM = b.sleeping ? 0 : b.invMass, bII = b.sleeping ? 0 : b.invInertia;
  const rx1 = c.px - a.x, ry1 = c.py - a.y;
  const rx2 = c.px - b.x, ry2 = c.py - b.y;
  // Normal impulse, accumulated across iterations (Box2D-lite style):
  // without accumulation the two corners of a resting face are solved
  // in a fixed order and the leftover rotation biases one way, which is
  // what made tall stacks lean and thin dominoes tip on their own.
  const rvx = (b.vx - b.av * ry2) - (a.vx - a.av * ry1);
  const rvy = (b.vy + b.av * rx2) - (a.vy + a.av * rx1);
  const vn = rvx * c.nx + rvy * c.ny;
  const rn1 = cross(rx1, ry1, c.nx, c.ny);
  const rn2 = cross(rx2, ry2, c.nx, c.ny);
  const massSum = aIM + bIM + aII * rn1 * rn1 + bII * rn2 * rn2;
  if (massSum === 0) return;
  let lambda = -(vn - (c.bias || 0)) / massSum;
  const oldJn = c.jnAccum;
  c.jnAccum = Math.max(0, oldJn + lambda);
  lambda = c.jnAccum - oldJn;
  const ix = lambda * c.nx, iy = lambda * c.ny;
  applyImpulse(a, -ix, -iy, c.px, c.py);
  applyImpulse(b, ix, iy, c.px, c.py);
  // Friction, clamped by Coulomb's law, accumulated the same way.
  const tx = -c.ny, ty = c.nx;
  const rvx2 = (b.vx - b.av * ry2) - (a.vx - a.av * ry1);
  const rvy2 = (b.vy + b.av * rx2) - (a.vy + a.av * rx1);
  const vt = rvx2 * tx + rvy2 * ty;
  const rt1 = cross(rx1, ry1, tx, ty);
  const rt2 = cross(rx2, ry2, tx, ty);
  const massT = aIM + bIM + aII * rt1 * rt1 + bII * rt2 * rt2;
  if (massT > 0) {
    const mu = Math.sqrt(a.friction * b.friction);
    let lambdaT = -vt / massT;
    const oldJt = c.jtAccum;
    const maxJt = mu * c.jnAccum;
    c.jtAccum = Math.max(-maxJt, Math.min(maxJt, oldJt + lambdaT));
    lambdaT = c.jtAccum - oldJt;
    applyImpulse(a, -lambdaT * tx, -lambdaT * ty, c.px, c.py);
    applyImpulse(b, lambdaT * tx, lambdaT * ty, c.px, c.py);
  }
}

function positionalCorrection(c) {
  const { a, b } = c;
  const percent = 0.45, slop = 0.5;
  const aIM = a.sleeping ? 0 : a.invMass;
  const bIM = b.sleeping ? 0 : b.invMass;
  const correction = Math.max(c.penetration - slop, 0) / (aIM + bIM) * percent;
  if (aIM + bIM === 0 || correction === 0) return;
  if (!a.sleeping) {
    a.x -= c.nx * correction * aIM;
    a.y -= c.ny * correction * aIM;
  }
  if (!b.sleeping) {
    b.x += c.nx * correction * bIM;
    b.y += c.ny * correction * bIM;
  }
}

/**
 * A joint pins two anchor points together (pin) or holds them at a distance.
 * { a, b, ax, ay, bx, by, rest, stiff } — anchors in each body's local space.
 */
export function createJoint(a, b, ax, ay, bx, by, rest = 0) {
  return { a, b, ax, ay, bx, by, rest, dead: false };
}

function worldAnchor(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function solveJoint(joint) {
  const { a, b } = joint;
  const pa = worldAnchor(a, joint.ax, joint.ay);
  const pb = worldAnchor(b, joint.bx, joint.by);
  let dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const error = dist - joint.rest;
  if (Math.abs(error) < 0.05) return;
  dx /= dist; dy /= dist;
  const r1x = pa.x - a.x, r1y = pa.y - a.y;
  const r2x = pb.x - b.x, r2y = pb.y - b.y;
  const c1 = cross(r1x, r1y, dx, dy);
  const c2 = cross(r2x, r2y, dx, dy);
  const aIM = a.sleeping ? 0 : a.invMass, aII = a.sleeping ? 0 : a.invInertia;
  const bIM = b.sleeping ? 0 : b.invMass, bII = b.sleeping ? 0 : b.invInertia;
  const mass = aIM + bIM + aII * c1 * c1 + bII * c2 * c2;
  if (mass === 0) return;
  const lambda = error / mass;
  const ix = lambda * dx, iy = lambda * dy;
  if (aIM > 0) {
    a.x += ix * aIM; a.y += iy * aIM;
    a.angle += aII * cross(r1x, r1y, ix, iy);
  }
  if (bIM > 0) {
    b.x -= ix * bIM; b.y -= iy * bIM;
    b.angle -= bII * cross(r2x, r2y, ix, iy);
  }
}

export function createEngine() {
  const bodies = [];
  const joints = [];
  return {
    bodies,
    joints,
    gravity: { x: 0, y: 1400 },
    add(body) {
      if (bodies.length >= MAX_BODIES) return null;
      bodies.push(body);
      return body;
    },
    addJoint(joint) { joints.push(joint); return joint; },
    remove(body) { body.dead = true; },
    clear() {
      bodies.length = 0;
      joints.length = 0;
    },
    /**
     * Advance the world by dt seconds. Returns the contacts found this step
     * (each with its peak normal impulse, for sound and particles).
     */
    step(dt, onContact) {
      const h = dt / 2;
      const hits = [];
      for (let sub = 0; sub < 2; sub++) {
        for (const b of bodies) {
          if (b.static || b.dead || b.sleeping) continue;
          b.vy += this.gravity.y * h;
          b.vx += this.gravity.x * h;
          b.vx *= 0.9995; b.vy *= 0.9995; b.av *= 0.995;
          b.x += b.vx * h; b.y += b.vy * h; b.angle += b.av * h;
        }
        for (let i = 0; i < JOINT_ITERATIONS; i++) {
          for (const j of joints) if (!j.dead) solveJoint(j);
        }
        const contacts = [];
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          if (a.dead) continue;
          for (let k = i + 1; k < bodies.length; k++) {
            const b = bodies[k];
            if (b.dead || (a.static && b.static)) continue;
            contacts.push(...collide(a, b));
          }
        }
        // Restitution bias from the pre-solve velocity, and fresh
        // accumulated impulses for this substep. A sleeping body wakes
        // when something hits it or pushes it.
        for (const c of contacts) {
          const rx1 = c.px - c.a.x, ry1 = c.py - c.a.y;
          const rx2 = c.px - c.b.x, ry2 = c.py - c.b.y;
          const rvx = (c.b.vx - c.b.av * ry2) - (c.a.vx - c.a.av * ry1);
          const rvy = (c.b.vy + c.b.av * rx2) - (c.a.vy + c.a.av * rx1);
          const vn = rvx * c.nx + rvy * c.ny;
          const e = vn < -40 ? Math.min(c.a.restitution, c.b.restitution) : 0;
          c.bias = e > 0 ? -e * vn : 0;
          c.jnAccum = 0;
          c.jtAccum = 0;
          const speedA = Math.hypot(c.a.vx, c.a.vy), speedB = Math.hypot(c.b.vx, c.b.vy);
          if ((c.a.sleeping && (vn < -30 || speedB > 40)) || (c.b.sleeping && (vn < -30 || speedA > 40))) {
            wakeBody(c.a);
            wakeBody(c.b);
          }
        }
        for (let i = 0; i < ITERATIONS; i++) {
          for (const c of contacts) solveContact(c);
        }
        for (const c of contacts) {
          positionalCorrection(c);
          if (onContact) onContact(c);
        }
        // Put bodies that have sat almost still for a while to sleep.
        // The thresholds are deliberately loose: a stack still sinking a
        // few px/s is for all practical purposes at rest, and freezing it
        // is what stops the slow lean from ever starting.
        for (const b of bodies) {
          if (b.static || b.dead || b.sleeping) continue;
          if (Math.abs(b.vx) < 6 && Math.abs(b.vy) < 15 && Math.abs(b.av) < 0.2) {
            b.sleepTimer += h;
            if (b.sleepTimer > 0.6) {
              b.sleeping = true;
              b.sleepTimer = 0;
              b.vx = 0; b.vy = 0; b.av = 0;
            }
          } else {
            b.sleepTimer = 0;
          }
        }
        // Drop bodies that fell out of the world.
        for (const b of bodies) {
          if (!b.static && b.y > 1600) b.dead = true;
        }
        // Prune dead bodies and their joints.
        for (let i = bodies.length - 1; i >= 0; i--) {
          if (bodies[i].dead) bodies.splice(i, 1);
        }
        for (let i = joints.length - 1; i >= 0; i--) {
          if (joints[i].dead || joints[i].a.dead || joints[i].b.dead) joints.splice(i, 1);
        }
      }
      return hits;
    },
  };
}
