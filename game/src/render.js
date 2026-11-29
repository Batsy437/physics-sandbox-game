// Gravity Yard renderer: paints the logical 1280x720 field on a canvas,
// scaled to fit the window, with material shading, joint bolts, particles
// and the drag ghost. No images, no emoji in the canvas: everything is drawn.
import { FIELD, PALETTE, FONT } from './config.js';
import { GAP } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, w: 1280, h: 800 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    view = { scale: scale * dpr, ox: (w - FIELD.width * scale) / 2 * dpr, oy: (h - FIELD.height * scale) / 2 * dpr, w, h, dpr };
  }
  window.addEventListener('resize', resize);
  resize();

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
  }

  function drawBody(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.kind === 'circle') {
      const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
      g.addColorStop(0, lighten(b.color, 0.35));
      g.addColorStop(1, darken(b.color, 0.25));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Spoke so rotation reads.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.8, 0);
      ctx.stroke();
      if (b.label === 'bomb') {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${Math.max(10, b.r)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      const g = ctx.createLinearGradient(0, -hh, 0, hh);
      g.addColorStop(0, lighten(b.color, 0.3));
      g.addColorStop(1, darken(b.color, 0.2));
      ctx.fillStyle = g;
      roundRect(-hw, -hh, b.w, b.h, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Wood grain / steel seams.
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 0);
      ctx.lineTo(hw - 4, 0);
      ctx.stroke();
      // Bolt dots at the corners.
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (const [cx, cy] of [[-hw + 7, -hh + 7], [hw - 7, -hh + 7], [-hw + 7, hh - 7], [hw - 7, hh - 7]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw(world, screen, overlay) {
    const { state, engine } = world;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);

    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Distant hills.
    ctx.fillStyle = 'rgba(20,32,56,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.lineTo(x, FIELD.groundY - 40 - Math.sin(x * 0.006) * 36);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // Faint grid.
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.groundY); ctx.stroke();
    }
    for (let y = 0; y <= FIELD.groundY; y += 80) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); ctx.stroke();
    }
    // River in the gap.
    ctx.fillStyle = PALETTE.gap;
    ctx.fillRect(GAP.x0, FIELD.groundY, GAP.x1 - GAP.x0, FIELD.height - FIELD.groundY);
    ctx.fillStyle = 'rgba(80,160,220,0.5)';
    ctx.fillRect(GAP.x0, FIELD.groundY + 58, GAP.x1 - GAP.x0, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('RIVER · 河', (GAP.x0 + GAP.x1) / 2, FIELD.groundY + 66);

    // Bodies (static ground first, then the rest).
    const sorted = [...engine.bodies].sort((a, b) => (a.static ? 0 : 1) - (b.static ? 0 : 1));
    for (const b of sorted) {
      if (b.label === 'ground' || b.label === 'pit' || b.label === 'pitfloor' || b.label === 'wall') continue;
      drawBody(b);
    }
    // Ground caps (drawn over body edges so planks sit on top of it).
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY - 6, GAP.x0, 10);
    ctx.fillRect(GAP.x1, FIELD.groundY - 6, FIELD.width - GAP.x1, 10);
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY + 4, GAP.x0, FIELD.height - FIELD.groundY - 4);
    ctx.fillRect(GAP.x1, FIELD.groundY + 4, FIELD.width - GAP.x1, FIELD.height - FIELD.groundY - 4);
    // Grass tufts on the ground edge.
    ctx.strokeStyle = '#8fae6a';
    ctx.lineWidth = 2;
    for (let x = 20; x < GAP.x0 - 10; x += 46) {
      ctx.beginPath(); ctx.moveTo(x, FIELD.groundY - 4); ctx.lineTo(x + 4, FIELD.groundY - 14); ctx.lineTo(x + 8, FIELD.groundY - 4); ctx.stroke();
    }
    for (let x = GAP.x1 + 20; x < FIELD.width - 10; x += 46) {
      ctx.beginPath(); ctx.moveTo(x, FIELD.groundY - 4); ctx.lineTo(x + 4, FIELD.groundY - 14); ctx.lineTo(x + 8, FIELD.groundY - 4); ctx.stroke();
    }

    // Joints as bolts.
    for (const j of engine.joints) {
      if (j.dead) continue;
      const a = anchorWorld(j.a, j.ax, j.ay);
      ctx.fillStyle = '#f2c94c';
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Explosion flashes.
    for (const f of state.flashes) {
      ctx.globalAlpha = Math.max(0, f.life / f.max) * 0.8;
      const g = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r);
      g.addColorStop(0, 'rgba(255,200,90,0.9)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Drag ghost / spawn preview.
    if (overlay) {
      if (overlay.ghost) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#f2c94c';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        const g = overlay.ghost;
        ctx.beginPath();
        if (g.kind === 'circle') ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
        else ctx.rect(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
        ctx.stroke();
        ctx.restore();
      }
      if (overlay.dragLine) {
        ctx.strokeStyle = 'rgba(242,201,76,0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(overlay.dragLine.x1, overlay.dragLine.y1);
        ctx.lineTo(overlay.dragLine.x2, overlay.dragLine.y2);
        ctx.stroke();
      }
    }

    // Paused veil.
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10,14,24,0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(overlay?.pausedText ?? 'PAUSED', FIELD.width / 2, FIELD.height / 2);
    }
    // Title veil (only before the first start).
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(10,14,24,0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#fff';
      ctx.font = `800 64px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('GRAVITY YARD', FIELD.width / 2, 300);
      ctx.font = `600 26px ${FONT}`;
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(overlay?.titleText ?? '重力工坊 · build it, break it', FIELD.width / 2, 348);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `400 19px ${FONT}`;
      ctx.fillText(overlay?.startText ?? 'Click anywhere to start · 点击任意处开始', FIELD.width / 2, 396);
    }
  }

  return { draw, resize, toWorld };
}

function anchorWorld(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amt);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amt);
  const b = Math.min(255, (n & 255) + 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 255 * amt);
  const g = Math.max(0, ((n >> 8) & 255) - 255 * amt);
  const b = Math.max(0, (n & 255) - 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
