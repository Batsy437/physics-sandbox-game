// Gravity Yard renderer: paints the fixed 1280x720 yard on a canvas, scaled
// to fit the window, with material shading, joint bolts, particles and the
// drag ghost. No images and no emoji in the canvas: everything is drawn.

import { FONT, GAP, PALETTE, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offX = 0;
  let offY = 0;
  let cssW = 0;
  let cssH = 0;

  function resize() {
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = w;
    cssH = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    scale = Math.min(w / VIEW.w, h / VIEW.h) * dpr;
    offX = (canvas.width - VIEW.w * scale) / 2;
    offY = (canvas.height - VIEW.h * scale) / 2;
  }

  function toWorld(px, py) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sx = (px - rect.left) * dpr;
    const sy = (py - rect.top) * dpr;
    return { x: (sx - offX) / scale, y: (sy - offY) / scale };
  }

  function drawBody(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    const dark = shade(b.color, -28);
    const light = shade(b.color, 26);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = dark;
      ctx.stroke();
      // Hub and a spoke, so a rolling wheel reads as rolling.
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, b.r * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = dark;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.85, 0);
      ctx.lineWidth = Math.max(2, b.r * 0.16);
      ctx.strokeStyle = light;
      ctx.stroke();
      if (b.tag === 'bomb') {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#f4efe6';
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.font = `bold ${Math.round(b.r)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
      }
    } else {
      const hw = b.w / 2;
      const hh = b.h / 2;
      roundRect(-hw, -hh, b.w, b.h, Math.min(5, hh));
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = dark;
      ctx.stroke();
      // A lighter top edge and a darker bottom edge give the slab depth.
      ctx.beginPath();
      ctx.moveTo(-hw + 3, -hh + 2.5);
      ctx.lineTo(hw - 3, -hh + 2.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = light;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-hw + 3, hh - 2.5);
      ctx.lineTo(hw - 3, hh - 2.5);
      ctx.strokeStyle = dark;
      ctx.stroke();
      if (b.mat === 'wood' && b.h >= 12) {
        ctx.beginPath();
        ctx.moveTo(-hw + 6, 0);
        ctx.lineTo(hw - 6, 0);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = dark;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (b.mat === 'steel') {
        ctx.fillStyle = dark;
        for (const sx of [-hw + 8, hw - 8]) {
          ctx.beginPath();
          ctx.arc(sx, 0, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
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

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
    const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
    return `rgb(${r},${g},${b})`;
  }

  function drawGround(t) {
    // Left bank, right bank and the riverbed.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, VIEW.groundY, GAP.x0, VIEW.h - VIEW.groundY);
    ctx.fillRect(GAP.x1, VIEW.groundY, VIEW.w - GAP.x1, VIEW.h - VIEW.groundY);
    ctx.fillRect(GAP.x0, GAP.bedY, GAP.x1 - GAP.x0, VIEW.h - GAP.bedY);
    // Grass tops.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, VIEW.groundY, GAP.x0, 10);
    ctx.fillRect(GAP.x1, VIEW.groundY, VIEW.w - GAP.x1, 10);
    // The river: two tones and a moving shimmer line.
    ctx.fillStyle = PALETTE.riverDeep;
    ctx.fillRect(GAP.x0, VIEW.groundY, GAP.x1 - GAP.x0, GAP.bedY - VIEW.groundY);
    ctx.fillStyle = PALETTE.river;
    ctx.fillRect(GAP.x0, VIEW.groundY, GAP.x1 - GAP.x0, 26);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = GAP.x0 + 8; x <= GAP.x1 - 8; x += 16) {
      const y = VIEW.groundY + 12 + Math.sin((x + t * 60) * 0.05) * 3;
      if (x === GAP.x0 + 8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function drawBackdrop(t) {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Sun.
    ctx.beginPath();
    ctx.arc(1120, 110, 44, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sun;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(1120, 110, 60, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,209,102,0.18)';
    ctx.fill();
    // Distant crane silhouettes and sheds.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.fillRect(60, 470, 180, 150);
    ctx.fillRect(90, 430, 26, 40);
    ctx.fillRect(980, 500, 220, 120);
    ctx.fillStyle = PALETTE.hillNear;
    ctx.fillRect(0, 540, 260, 80);
    ctx.fillRect(1020, 560, 260, 60);
    // Crane arm.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.fillRect(300, 400, 10, 220);
    ctx.fillRect(300, 400, 190, 10);
    ctx.beginPath();
    ctx.moveTo(490, 410);
    ctx.lineTo(490, 470);
    ctx.lineTo(478, 470);
    ctx.lineTo(478, 410);
    ctx.closePath();
    ctx.fill();
    void t;
  }

  function drawJoints(engine) {
    ctx.fillStyle = '#22252c';
    ctx.strokeStyle = 'rgba(34,37,44,0.9)';
    ctx.lineWidth = 2;
    for (const j of engine.joints) {
      if (j.a.dead || (j.b && j.b.dead)) continue;
      const pa = anchorOf(j.a, j.ax, j.ay);
      const pb = j.b ? anchorOf(j.b, j.bx, j.by) : { x: j.wx, y: j.wy };
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      for (const p of [pa, pb]) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function anchorOf(b, lx, ly) {
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
  }

  function drawText(text, x, y, size, color, align = 'center', weight = '700') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  return {
    resize,
    toWorld,
    draw(world, screen, opts = {}) {
      resize();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#10141c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, offX, offY);
      const t = world.state.time;
      drawBackdrop(t);
      drawGround(t);
      drawJoints(world.engine);
      for (const b of world.engine.bodies) {
        if (!b.dead && !b.fixed) drawBody(b);
      }
      // Particles and flashes.
      for (const p of world.state.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (const f of world.state.flashes) {
        ctx.globalAlpha = Math.max(0, f.life / f.max) * 0.7;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Ghost preview under the pointer.
      if (opts.ghost) {
        const g = opts.ghost;
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#f4efe6';
        ctx.strokeStyle = '#f4efe6';
        ctx.lineWidth = 2;
        if (g.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(g.x, g.y);
          ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      // Drag line.
      if (opts.dragLine) {
        const d = opts.dragLine;
        ctx.strokeStyle = 'rgba(255,183,3,0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(d.x1, d.y1);
        ctx.lineTo(d.x2, d.y2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (screen === SCREEN_TITLE) {
        ctx.fillStyle = 'rgba(10,14,22,0.55)';
        ctx.fillRect(0, 0, VIEW.w, VIEW.h);
        drawText('重力工坊', VIEW.w / 2, 250, 84, PALETTE.ink);
        drawText('GRAVITY YARD', VIEW.w / 2, 320, 30, PALETTE.accent, 'center', '600');
        drawText(opts.titleText || 'Build it up. Knock it down.', VIEW.w / 2, 372, 24, PALETTE.dim, 'center', '400');
        drawText(opts.startText || 'Click or press Enter to play', VIEW.w / 2, 440, 26, PALETTE.ink);
      } else if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(10,14,22,0.5)';
        ctx.fillRect(0, 0, VIEW.w, VIEW.h);
        drawText(opts.pausedText || 'Paused', VIEW.w / 2, VIEW.h / 2, 56, PALETTE.ink);
      }
    },
  };
}
