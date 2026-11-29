// Gravity Yard physics: a small rigid-body engine written for this game.
// Circles and oriented rectangles, gravity, sequential-impulse contacts with
// restitution and Coulomb friction, pin joints, and sleeping bodies so tall
// stacks settle instead of jittering. No library, no network: every number
// lives in this file and in config.js.
//
// Units are pixels and seconds. A body is a plain object:
//   { shape: 'circle' | 'rect', x, y, vx, vy, rot, av, invM, invI,
//     rest, fric, density, fixed, r | w, h, mat, color, tag,
//     bornX, bornY, homeX, homeY, sleep, sleepT, dead }

import {
  BAUMGARTE, JOINT_ITERS, SLEEP_SPEED, SLEEP_TIME, SLOP, SUBSTEPS, VEL_ITERS,
} from './config.js';

let nextId = 1;

export function makeBody(o = {}) {
  const shape = o.shape || 'circle';
  const body = {
    id: nextId++,
    shape,
    x: o.x ?? 0,
    y: o.y ?? 0,
    vx: 0,
    vy: 0,
    rot: o.rot ?? 0,
    av: 0,
    r: shape === 'circle' ? (o.r ?? 20) : 0,
    w: shape === 'rect' ? (o.w ?? 40) : 0,
    h: shape === 'rect' ? (o.h ?? 40) : 0,
    density: o.density ?? 0.001,
    rest: o.rest ?? 0.3,
    fric: o.fric ?? 0.5,
    fixed: !!o.fixed,
    mat: o.mat ?? 'wood',
    color: o.color ?? '',
    tag: o.tag ?? '',
    bornX: o.x ?? 0,
    bornY: o.y ?? 0,
    homeX: o.x ?? 0,
    homeY: o.y ?? 0,
    sleep: false,
    sleepT: 0, sleepX: 0, sleepY: 0, sleepRot: 0,
    dead: false,
    invM: 0,
    invI: 0,
  };
  finishMass(body);
  return body;
}

function finishMass(b) {
  if (b.fixed) {
    b.invM = 0;
    b.invI = 0;
    return;
  }
  const m = b.shape === 'circle'
    ? Math.PI * b.r * b.r * b.density
    : b.w * b.h * b.density;
  b.invM = m > 0 ? 1 / m : 0;
  const inertia = b.shape === 'circle'
    ? 0.5 * m * b.r * b.r
    : (m * (b.w * b.w + b.h * b.h)) / 12;
  b.invI = inertia > 0 ? 1 / inertia : 0;
}

/** Pin joint: holds a local point of `a` to a local point of `b`, `rest` apart. */
export function makePin(a, b, ax, ay, bx, by, rest = 0) {
  return { kind: 'pin', a, b, ax, ay, bx, by, rest, acc: 0 };
}

/** Anchor joint: holds a local point of `a` to a fixed world point. */
export function makeAnchor(a, lx, ly, wx, wy) {
  return { kind: 'anchor', a, b: null, ax: lx, ay: ly, wx, wy, rest: 0, acc: 0 };
}

export function wakeBody(b) {
  if (!b) return;
  b.sleep = false;
  b.sleepT = 0;
}

function pointVel(b, px, py) {
  const rx = px - b.x;
  const ry = py - b.y;
  return { x: b.vx - b.av * ry, y: b.vy + b.av * rx, rx, ry };
}

function applyImpulse(b, jx, jy, px, py) {
  if (b.invM === 0 || b.sleep) return;
  b.vx += jx * b.invM;
  b.vy += jy * b.invM;
  const rx = px - b.x;
  const ry = py - b.y;
  b.av += b.invI * (rx * jy - ry * jx);
}

function effMass(a, b, px, py, nx, ny) {
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const ca = rax * ny - ray * nx;
  const cb = rbx * ny - rby * nx;
  // A sleeping body acts as a static wall: zero inverse mass/inertia, so
  // the awake partner gets the full impulse it needs to rest on it.
  const invMa = a.sleep ? 0 : a.invM;
  const invMb = b.sleep ? 0 : b.invM;
  const invIa = a.sleep ? 0 : a.invI;
  const invIb = b.sleep ? 0 : b.invI;
  const k = invMa + invMb + invIa * ca * ca + invIb * cb * cb;
  return k > 0 ? 1 / k : 0;
}

// ---- narrow phase -------------------------------------------------------

function circleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 === 0) {
    if (d2 === 0) out.push(contact(a, b, 1, 0, a.x + a.r, a.y, rr));
    return;
  }
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  out.push(contact(a, b, nx, ny, a.x + nx * a.r, a.y + ny * a.r, rr - d));
}

function localPoint(b, wx, wy) {
  const dx = wx - b.x;
  const dy = wy - b.y;
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function worldPoint(b, lx, ly) {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

function circleRect(circle, rect, out) {
  const lp = localPoint(rect, circle.x, circle.y);
  const hw = rect.w / 2;
  const hh = rect.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lp.x));
  const cy = Math.max(-hh, Math.min(hh, lp.y));
  if (cx === lp.x && cy === lp.y) {
    // Circle centre is inside the rectangle: push out along the nearest face.
    const px = hw - Math.abs(lp.x);
    const py = hh - Math.abs(lp.y);
    let lnx = 0;
    let lny = 0;
    let pen = 0;
    let faceX = 0;
    let faceY = 0;
    if (px < py) {
      lnx = lp.x >= 0 ? 1 : -1;
      pen = px;
      faceX = lnx * hw;
      faceY = lp.y;
    } else {
      lny = lp.y >= 0 ? 1 : -1;
      pen = py;
      faceX = lp.x;
      faceY = lny * hh;
    }
    const c = Math.cos(rect.rot);
    const s = Math.sin(rect.rot);
    const nx = lnx * c - lny * s;
    const ny = lnx * s + lny * c;
    const wp = worldPoint(rect, faceX, faceY);
    out.push(contact(rect, circle, nx, ny, wp.x, wp.y, pen + circle.r));
    return;
  }
  const wp = worldPoint(rect, cx, cy);
  const dx = circle.x - wp.x;
  const dy = circle.y - wp.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= circle.r * circle.r) return;
  const d = Math.sqrt(d2) || 0.0001;
  out.push(contact(rect, circle, dx / d, dy / d, wp.x, wp.y, circle.r - d));
}

function rectCorners(b) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  return [
    worldPoint(b, -hw, -hh),
    worldPoint(b, hw, -hh),
    worldPoint(b, hw, hh),
    worldPoint(b, -hw, hh),
  ];
}

function pointInRect(p, b, eps) {
  const lp = localPoint(b, p.x, p.y);
  return Math.abs(lp.x) <= b.w / 2 + eps && Math.abs(lp.y) <= b.h / 2 + eps;
}

function rectRect(a, b, out) {
  // Separating-axis test on the four face axes; keep the shallowest axis.
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.rot);
    const s = Math.sin(body.rot);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity;
  let bestAxis = null;
  const radiusOn = (body, ax) => {
    const c = Math.cos(body.rot);
    const s = Math.sin(body.rot);
    // The rect's own axes in world space: (c, s) and (-s, c).
    const alongX = Math.abs(ax.x * c + ax.y * s);
    const alongY = Math.abs(ax.x * -s + ax.y * c);
    return (body.w / 2) * alongX + (body.h / 2) * alongY;
  };
  for (const ax of axes) {
    const ra = radiusOn(a, ax);
    const rb = radiusOn(b, ax);
    const dc = (b.x - a.x) * ax.x + (b.y - a.y) * ax.y;
    const overlap = ra + rb - Math.abs(dc);
    if (overlap < 0) return;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = dc < 0 ? { x: -ax.x, y: -ax.y } : { x: ax.x, y: ax.y };
    }
  }
  // Contact points: every corner of either box lying inside the other.
  const eps = 1.0;
  let found = 0;
  for (const p of rectCorners(a)) {
    if (pointInRect(p, b, eps)) {
      out.push(contact(a, b, bestAxis.x, bestAxis.y, p.x, p.y, bestOverlap));
      found++;
    }
  }
  for (const p of rectCorners(b)) {
    if (pointInRect(p, a, eps)) {
      out.push(contact(a, b, bestAxis.x, bestAxis.y, p.x, p.y, bestOverlap));
      found++;
    }
  }
  if (found === 0) {
    if (!bestAxis) return;
    out.push(contact(a, b, bestAxis.x, bestAxis.y, (a.x + b.x) / 2, (a.y + b.y) / 2, bestOverlap));
  }
}

function contact(a, b, nx, ny, px, py, pen) {
  return {
    a, b, nx, ny, px, py, pen,
    jn: 0, jt: 0, massN: 0, massT: 0, bias: 0, mu: 0,
  };
}

// A contact's identity for deduping and for warm starting: the two bodies
// (in the order the narrow phase always emits them) and the contact point.
function contactKey(c) {
  return `${c.a.id}|${c.b.id}|${Math.round(c.px)}|${Math.round(c.py)}`;
}

// ---- engine -------------------------------------------------------------

export function makeEngine() {
  const engine = {
    bodies: [],
    joints: [],
    gravity: { x: 0, y: 1500 },
    hits: 0,
    // Warm-start cache for NORMAL impulses only (keyed by contactKey).
    // Friction is deliberately not warmed: a persisted friction impulse
    // fed back into the wheel spin and made the car accelerate on its
    // own. Normal impulses for resting contacts are just the weight
    // above, so they are stable to carry across substeps — and they are
    // what lets a tall stack converge instead of leaning.
    cache: new Map(),

    add(body) {
      this.bodies.push(body);
      return body;
    },

    remove(body) {
      body.dead = true;
    },

    addJoint(j) {
      this.joints.push(j);
      return j;
    },

    setGravity(g) {
      this.gravity = { x: g.x, y: g.y };
      for (const b of this.bodies) wakeBody(b);
    },

    pick(x, y) {
      for (let i = this.bodies.length - 1; i >= 0; i--) {
        const b = this.bodies[i];
        if (b.dead || b.fixed) continue;
        if (b.shape === 'circle') {
          if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
        } else {
          const lp = localPoint(b, x, y);
          if (Math.abs(lp.x) <= b.w / 2 + 4 && Math.abs(lp.y) <= b.h / 2 + 4) return b;
        }
      }
      return null;
    },

    explode(x, y, radius, power) {
      for (const b of this.bodies) {
        if (b.dead || b.fixed) continue;
        const dx = b.x - x;
        const dy = b.y - y;
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        const fall = 1 - d / radius;
        const nx = d > 0.01 ? dx / d : 0;
        const ny = d > 0.01 ? dy / d : -1;
        wakeBody(b);
        b.vx += nx * power * fall;
        b.vy += (ny * power - power * 0.35) * fall;
        b.av += (Math.random() - 0.5) * 6 * fall;
      }
    },

    findContacts() {
      const out = [];
      const list = this.bodies;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.dead) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (b.dead) continue;
          if (a.fixed && b.fixed) continue;
          if (a.sleep && b.sleep) continue;
          // A fast awake body wakes a sleeper it is about to hit. A slow
          // one still gets the sleeper as a static support (see effMass),
          // so resting stacks no longer sink into sleeping bodies.
          if (a.sleep && b.sleep) continue;
          if (a.sleep || b.sleep) {
            const fast = a.sleep ? b : a;
            const slow = a.sleep ? a : b;
            if (Math.hypot(fast.vx, fast.vy) > 60 || Math.abs(fast.av) > 1.5) wakeBody(slow);
          }
          if (a.shape === 'circle' && b.shape === 'circle') circleCircle(a, b, out);
          else if (a.shape === 'circle') circleRect(a, b, out);
          else if (b.shape === 'circle') circleRect(b, a, out);
          else rectRect(a, b, out);
        }
      }
      // Dedupe: a face resting on a face reports each shared corner twice
      // (once from each box); solving the same point twice per pass makes
      // the solver converge far slower, so keep one contact per point.
      const seen = new Set();
      const deduped = [];
      for (const c of out) {
        const key = contactKey(c);
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push(c);
      }
      return deduped;
    },

    prepareContacts(contacts, h) {
      for (const c of contacts) {
        const va = pointVel(c.a, c.px, c.py);
        const vb = pointVel(c.b, c.px, c.py);
        const vn0 = (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
        if (vn0 < -200) this.hits++;
        const rest = Math.max(c.a.rest, c.b.rest);
        // Restitution only for a real impact; resting contacts get no
        // velocity bias at all — the positional-correction pass below is
        // what removes overlap, so a stack does not gain energy and lean.
        const biasRest = vn0 < -60 ? -rest * vn0 : 0;
        c.bias = biasRest;
        c.massN = effMass(c.a, c.b, c.px, c.py, c.nx, c.ny);
        c.massT = effMass(c.a, c.b, c.px, c.py, -c.ny, c.nx);
        c.mu = Math.sqrt(c.a.fric * c.b.fric);
        // Warm start the normal impulse only (see cache comment above),
        // and only for box-on-box contacts: a warmed contact hands the
        // first friction iteration a big budget, which pumps a rolling
        // wheel's spin out of control.
        const warm = (c.a.shape === 'rect' && c.b.shape === 'rect')
          ? this.cache.get(contactKey(c))
          : null;
        if (warm && warm.jn > 0) {
          c.jn = warm.jn;
          applyImpulse(c.b, warm.jn * c.nx, warm.jn * c.ny, c.px, c.py);
          applyImpulse(c.a, -warm.jn * c.nx, -warm.jn * c.ny, c.px, c.py);
        } else {
          c.jn = 0;
        }
        c.jt = 0;
      }
    },

    solveContacts(contacts) {
      for (const c of contacts) {
        const va = pointVel(c.a, c.px, c.py);
        const vb = pointVel(c.b, c.px, c.py);
        const vn = (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
        let lambda = c.massN * (c.bias - vn);
        const oldJn = c.jn;
        c.jn = Math.max(0, oldJn + lambda);
        lambda = c.jn - oldJn;
        applyImpulse(c.b, lambda * c.nx, lambda * c.ny, c.px, c.py);
        applyImpulse(c.a, -lambda * c.nx, -lambda * c.ny, c.px, c.py);
        // Friction, clamped by the normal impulse already applied.
        const va2 = pointVel(c.a, c.px, c.py);
        const vb2 = pointVel(c.b, c.px, c.py);
        const tx = -c.ny;
        const ty = c.nx;
        const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
        let lambdaT = -c.massT * vt;
        const maxF = c.mu * c.jn;
        const oldJt = c.jt;
        c.jt = Math.max(-maxF, Math.min(maxF, oldJt + lambdaT));
        lambdaT = c.jt - oldJt;
        applyImpulse(c.b, lambdaT * tx, lambdaT * ty, c.px, c.py);
        applyImpulse(c.a, -lambdaT * tx, -lambdaT * ty, c.px, c.py);
      }
    },

    solveJoints(h) {
      for (const j of this.joints) {
        if (j.a.dead || (j.b && j.b.dead)) continue;
        const pa = worldPoint(j.a, j.ax, j.ay);
        let pb;
        let invMb = 0;
        let invIb = 0;
        if (j.b) {
          pb = worldPoint(j.b, j.bx, j.by);
          invMb = j.b.invM;
          invIb = j.b.invI;
        } else {
          pb = { x: j.wx, y: j.wy };
        }
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.001) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const target = -(BAUMGARTE / h) * (dist - j.rest);
        // Effective mass along the joint axis at the two anchor points.
        const rax = pa.x - j.a.x;
        const ray = pa.y - j.a.y;
        const ca = rax * ny - ray * nx;
        let k = j.a.invM + j.a.invI * ca * ca;
        if (j.b) {
          const rbx = pb.x - j.b.x;
          const rby = pb.y - j.b.y;
          const cb = rbx * ny - rby * nx;
          k += invMb + invIb * cb * cb;
        }
        if (k <= 0) continue;
        const mass = 1 / k;
        const va = pointVel(j.a, pa.x, pa.y);
        const vb = j.b ? pointVel(j.b, pb.x, pb.y) : { x: 0, y: 0 };
        const vn = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
        const lambda = mass * (target - vn);
        j.acc += lambda;
        applyImpulse(j.a, -lambda * nx, -lambda * ny, pa.x, pa.y);
        if (j.b) applyImpulse(j.b, lambda * nx, lambda * ny, pb.x, pb.y);
      }
    },

    correctPositions(contacts) {
      for (const c of contacts) {
        if (c.pen <= SLOP) continue;
        const corr = (c.pen - SLOP) * 0.4;
        // Sleepers do not move: the awake partner takes the whole push.
        const invMa = c.a.sleep ? 0 : c.a.invM;
        const invMb = c.b.sleep ? 0 : c.b.invM;
        const total = invMa + invMb;
        if (total <= 0) continue;
        const pushA = corr * (invMa / total);
        const pushB = corr * (invMb / total);
        c.a.x -= c.nx * pushA;
        c.a.y -= c.ny * pushA;
        c.b.x += c.nx * pushB;
        c.b.y += c.ny * pushB;
      }
    },

    // Enforce pin-joint rest lengths by moving bodies directly (split
    // impulse). This keeps a joint rigid without any velocity bias, so
    // it transmits drive force from a wheel to the chassis instead of
    // stretching like a spring, and it cannot pump energy into the
    // system the way a Baumgarte term does.
    correctJoints() {
      for (const j of this.joints) {
        const a = j.a, b = j.b;
        if (!a || !b || a.dead || b.dead) continue;
        const ca = Math.cos(a.rot), sa = Math.sin(a.rot);
        const cb = Math.cos(b.rot), sb = Math.sin(b.rot);
        const pax = a.x + j.ax * ca - j.ay * sa;
        const pay = a.y + j.ax * sa + j.ay * ca;
        const pbx = b.x + j.bx * cb - j.by * sb;
        const pby = b.y + j.bx * sb + j.by * cb;
        const dx = pbx - pax, dy = pby - pay;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const err = dist - j.rest;
        if (Math.abs(err) < 0.01) continue;
        const nx = dx / dist, ny = dy / dist;
        const aInv = (a.fixed || a.sleep) ? 0 : a.invM;
        const bInv = (b.fixed || b.sleep) ? 0 : b.invM;
        const total = aInv + bInv;
        if (total <= 0) continue;
        const pushA = err * (aInv / total);
        const pushB = err * (bInv / total);
        a.x += nx * pushA; a.y += ny * pushA;
        b.x -= nx * pushB; b.y -= ny * pushB;
      }
    },
    updateSleep(h) {
      for (const b of this.bodies) {
        if (b.dead || b.fixed || b.sleep) continue;
        // The drivable car never sleeps: it must respond to drive input
        // the instant the player presses a key, and drive() does not
        // wake sleeping wheels.
        if (b.tag === 'car' || b.tag === 'wheel') continue;
        // A body that is actually spinning must not sleep, even if it has
        // barely moved in this short window: it was just hit and is still
        // picking up speed (a domino starting to tip). The threshold sits
        // above the solver's resting jitter so a shivering stack can
        // still fall asleep. (Linear speed is left to the displacement
        // check below: a fast body moves far in one window and cannot
        // sleep, while a shivering stack moves almost nowhere.)
        if (Math.abs(b.av) > 1.5) {
          b.sleepT = 0;
          b.sleepX = b.x;
          b.sleepY = b.y;
          b.sleepRot = b.rot;
          continue;
        }
        // A tilted box must not sleep: on flat ground it is mid-tip, and
        // freezing it leaves dominoes standing at 45 degrees forever.
        if (b.shape === 'rect') {
          const q = Math.PI / 2;
          let t = Math.abs(b.rot) % q;
          if (t > q / 2) t = q - t;
          if (t > 0.08) {
            b.sleepT = 0;
            b.sleepX = b.x;
            b.sleepY = b.y;
            b.sleepRot = b.rot;
            continue;
          }
        }
        // Sleep by displacement, not instantaneous speed: a resting stack
        // shivers in place (high instantaneous speed, ~zero net movement),
        // so a speed test never lets it sleep. If the body has barely
        // moved or turned over a whole sleep window, freeze it.
        if (b.sleepX === undefined) {
          b.sleepX = b.x;
          b.sleepY = b.y;
          b.sleepRot = b.rot;
        }
        b.sleepT += h;
        if (b.sleepT >= SLEEP_TIME) {
          const moved = Math.max(Math.abs(b.x - b.sleepX), Math.abs(b.y - b.sleepY));
          const turned = Math.abs(b.rot - b.sleepRot);
          if (moved < 3 && turned < 0.03) {
            b.sleep = true;
            b.vx = 0;
            b.vy = 0;
            b.av = 0;
            // Clear warm-start impulses involving this body: they were
            // sized for its pre-sleep velocity, and re-applying them to
            // a body whose velocity was just zeroed would kick it.
            for (const key of this.cache.keys()) {
              if (key.startsWith(b.id + '|') || key.includes('|' + b.id + '|')) this.cache.delete(key);
            }
          }
          b.sleepT = 0;
          b.sleepX = b.x;
          b.sleepY = b.y;
          b.sleepRot = b.rot;
        }
      }
    },

    step(dt) {
      const h = dt / SUBSTEPS;
      for (let s = 0; s < SUBSTEPS; s++) {
        for (const b of this.bodies) {
          if (b.dead || b.fixed || b.sleep) continue;
          b.vx += this.gravity.x * h;
          b.vy += this.gravity.y * h;
        }
        for (let it = 0; it < JOINT_ITERS; it++) this.solveJoints(h);
        const contacts = this.findContacts();
        this.prepareContacts(contacts, h);
        for (let it = 0; it < VEL_ITERS; it++) this.solveContacts(contacts);
        if (this.cache.size > 4000) this.cache.clear();
        for (const c of contacts) this.cache.set(contactKey(c), { jn: c.jn });
        for (const b of this.bodies) {
          if (b.dead || b.fixed || b.sleep) continue;
          // A little air drag drains solver jitter so resting stacks settle
          // and sleep instead of shivering forever. 0.9995 per substep is
          // about 6% per second — invisible in play, decisive for stability.
          b.vx *= 0.9995;
          b.vy *= 0.9995;
          b.av *= 0.999;
          b.x += b.vx * h;
          b.y += b.vy * h;
          b.rot += b.av * h;
        }
        this.correctPositions(contacts);
        this.correctJoints();
        this.updateSleep(h);
      }
      // Sweep away bodies the game removed.
      if (this.bodies.some((b) => b.dead)) {
        this.bodies = this.bodies.filter((b) => !b.dead);
        this.joints = this.joints.filter((j) => !j.a.dead && !(j.b && j.b.dead));
      }
    },
  };
  return engine;
}
