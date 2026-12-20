// Chase-view renderer: projected terrain, paired rings, storm cells,
// the aircraft in frame, lit instruments and labelled systems panels.
import { COUNT_STRIP, ROUTE } from './config.js';
import { terrainHeightAt } from './world.js';

const FIELD_COLORS = ['#7fa653', '#97b45e', '#c2a15c', '#6d9a5b', '#a8b465', '#8fae57'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class FlightRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.w = 1280; this.h = 800;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  project(state, x, y, z) {
    const p = state.player;
    const dz = z - p.z;
    if (dz < 14) return null;
    const f = this.h * 0.92;
    const scale = f / dz;
    const horizon = this.horizonY(state);
    return {
      x: this.w / 2 + (x - p.x) * scale,
      y: horizon + (p.y - y) * scale,
      scale, dz,
    };
  }

  horizonY(state) {
    return this.h * 0.455 + clamp((state.player.y - 92) * 0.5, -46, 64)
      + state.player.pitchVel * 1.1;
  }

  draw(state) {
    const { ctx, w, h } = this;
    const p = state.player;
    // Trauma shake, squared falloff, never on the HUD layer.
    const shake = state.reducedMotion ? 0 : state.trauma * state.trauma * 15;
    const sx = Math.sin(state.time * 71) * shake;
    const sy = Math.cos(state.time * 83) * shake * 0.7;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.rotate(state.reducedMotion ? 0 : -p.bank * 0.16);
    ctx.translate(-w / 2, -h / 2);
    this.drawSky(state);
    this.drawMountains(state);
    this.drawGround(state);
    this.drawObjects(state);
    this.drawParticles(state);
    ctx.restore();

    this.drawPlaneShadow(state);
    this.drawPlane(state);
    this.drawFloaters(state);
    if (state.flash > 0 && !state.reducedMotion) {
      ctx.fillStyle = `rgba(255,240,200,${state.flash * 0.35})`;
      ctx.fillRect(0, 0, w, h);
    }
    return this.drawHud(state);
  }

  drawSky(state) {
    const { ctx, w, h } = this;
    const sky = state.district.weather.sky;
    const horizon = this.horizonY(state);
    const grad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
    grad.addColorStop(0, sky[0]); grad.addColorStop(0.62, sky[1]); grad.addColorStop(1, sky[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(-80, -80, w + 160, horizon + 140);
    // Low sun with a warm halo, drifting with heading.
    const sunX = w * 0.72 - state.player.x * 0.7;
    const sunY = horizon - h * 0.17;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    halo.addColorStop(0, 'rgba(255,236,190,0.95)');
    halo.addColorStop(0.25, 'rgba(255,190,120,0.45)');
    halo.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // Parallax cloud bands.
    ctx.fillStyle = 'rgba(255,235,220,0.5)';
    for (let i = 0; i < 16; i++) {
      const cx = ((i * 317 - state.player.z * (0.25 + (i % 4) * 0.12) - state.player.x * 2) % (w + 360) + w + 360) % (w + 360) - 180;
      const cy = 36 + (i * 53) % Math.max(60, horizon - 130);
      const s = 0.7 + (i % 5) * 0.22;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 74 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44 * s, cy + 5, 52 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawMountains(state) {
    const { ctx, w } = this;
    const horizon = this.horizonY(state);
    for (const [parallax, color, amp, base] of [
      [0.012, 'rgba(74,84,120,0.75)', 92, 6],
      [0.03, 'rgba(58,76,84,0.9)', 64, 14],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-80, horizon + base);
      for (let x = -80; x <= w + 80; x += 46) {
        const n = Math.sin((x + state.player.z * parallax * 10 + state.player.x * parallax * 60) * 0.011)
          + Math.sin(x * 0.027 + parallax * 90) * 0.55;
        ctx.lineTo(x, horizon + base - Math.max(8, (n * 0.5 + 0.72) * amp));
      }
      ctx.lineTo(w + 80, horizon + base);
      ctx.closePath(); ctx.fill();
      // Snow-lit crests.
      ctx.strokeStyle = 'rgba(255,226,190,0.35)';
      ctx.lineWidth = 2; ctx.stroke();
    }
  }

  drawGround(state) {
    const { ctx, w, h } = this;
    const p = state.player;
    const horizon = this.horizonY(state);
    ctx.fillStyle = '#5d8a4c';
    ctx.fillRect(-80, horizon, w + 160, h - horizon + 80);
    const zStart = Math.floor(p.z / 50) * 50;
    // Patchwork fields in perspective, tinted by district.
    for (let zi = 19; zi >= 0; zi--) {
      const z0 = zStart + zi * 50, z1 = z0 + 50;
      for (let xi = -4; xi < 4; xi++) {
        const x0 = xi * 78, x1 = x0 + 78;
        const a = this.project(state, x0, terrainHeightAt(x0, z0) * 0.36, z0 + 50);
        const b = this.project(state, x1, terrainHeightAt(x1, z0) * 0.36, z0 + 50);
        const c = this.project(state, x1, terrainHeightAt(x1, z1) * 0.36, z1 + 50);
        const d = this.project(state, x0, terrainHeightAt(x0, z1) * 0.36, z1 + 50);
        if (!a || !b || !c || !d) continue;
        const cell = Math.floor(p.z / 50) + zi;
        const idx = Math.abs((cell * 2654435761 + xi * 40503 + state.district.index * 97) >> 8) % FIELD_COLORS.length;
        ctx.fillStyle = FIELD_COLORS[idx];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(46,74,40,0.35)';
        ctx.lineWidth = 1; ctx.stroke();
      }
    }
    this.drawRiver(state);
    this.drawRunway(state);
    this.drawHamlets(state);
  }

  // Rooftops and tree clumps scattered by a hash of their cell, so the
  // patchwork reads as inhabited country the post route serves.
  drawHamlets(state) {
    const { ctx } = this;
    const p = state.player;
    const zStart = Math.floor(p.z / 90) * 90;
    for (let zi = 10; zi >= 0; zi--) {
      const z = zStart + zi * 90;
      for (let xi = -3; xi <= 3; xi++) {
        const hash = Math.abs(((z / 90) * 73856093) ^ (xi * 19349663)) % 100;
        if (hash > 42) continue;
        const x = xi * 72 + (hash % 29) - 14;
        if (Math.abs(x) < 26) continue; // keep the corridor clear
        const base = this.project(state, x, 0.5, z + 60);
        if (!base) continue;
        const s = clamp(5.2 * base.scale, 2, 42);
        if (hash % 3 === 0) {
          ctx.fillStyle = '#3f6b3a';
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - s * 1.5);
          ctx.lineTo(base.x - s * 0.55, base.y);
          ctx.lineTo(base.x + s * 0.55, base.y);
          ctx.closePath(); ctx.fill();
        } else {
          ctx.fillStyle = '#e6d7bd';
          ctx.fillRect(base.x - s * 0.7, base.y - s * 0.62, s * 1.4, s * 0.62);
          ctx.fillStyle = hash % 2 ? '#b5523f' : '#8a5a44';
          ctx.beginPath();
          ctx.moveTo(base.x - s * 0.85, base.y - s * 0.62);
          ctx.lineTo(base.x, base.y - s * 1.12);
          ctx.lineTo(base.x + s * 0.85, base.y - s * 0.62);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }

  drawRiver(state) {
    const { ctx } = this;
    const p = state.player;
    ctx.fillStyle = 'rgba(84,166,196,0.85)';
    const zStart = Math.floor(p.z / 60) * 60;
    for (let zi = 15; zi >= 0; zi--) {
      const z0 = zStart + zi * 60, z1 = z0 + 60;
      const cx0 = Math.sin(z0 * 0.0016) * 96 - 40;
      const cx1 = Math.sin(z1 * 0.0016) * 96 - 40;
      const pts = [
        this.project(state, cx0 - 15, 0.4, z0 + 60),
        this.project(state, cx0 + 15, 0.4, z0 + 60),
        this.project(state, cx1 + 15, 0.4, z1 + 60),
        this.project(state, cx1 - 15, 0.4, z1 + 60),
      ];
      if (pts.some((q) => !q)) continue;
      ctx.beginPath();
      pts.forEach((q, i) => i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y));
      ctx.closePath(); ctx.fill();
    }
  }

  drawRunway(state) {
    const { ctx } = this;
    const rw = state.route.runway;
    const corners = [
      this.project(state, -rw.halfWidth, 0.6, rw.z),
      this.project(state, rw.halfWidth, 0.6, rw.z),
      this.project(state, rw.halfWidth, 0.6, rw.z + rw.length),
      this.project(state, -rw.halfWidth, 0.6, rw.z + rw.length),
    ];
    if (corners.some((q) => !q)) return;
    ctx.fillStyle = '#39404e';
    ctx.beginPath();
    corners.forEach((q, i) => i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y));
    ctx.closePath(); ctx.fill();
    // Threshold stripes and centreline dashes.
    ctx.strokeStyle = '#f5f2e4';
    for (let i = 0; i < 9; i++) {
      const z = rw.z + 30 + i * 66;
      const a = this.project(state, 0, 0.8, z);
      const b = this.project(state, 0, 0.8, z + 34);
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1, a.scale * 1.1);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    const label = this.project(state, 0, 4, rw.z + 6);
    if (label && label.dz < 900) {
      ctx.fillStyle = '#ffe9a8';
      ctx.font = `700 ${clamp(label.scale * 7, 11, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('LASTLIGHT STRIP — LAND HERE', label.x, label.y - 8);
    }
  }

  drawObjects(state) {
    const p = state.player;
    const items = [];
    for (const gate of state.route.gates) {
      const dz = gate.z - p.z;
      if (dz > -30 && dz < 840) items.push({ kind: 'gate', dz, gate });
    }
    for (const pad of state.route.pads) {
      const dz = pad.z - p.z;
      if (dz > 0 && dz < 760) items.push({ kind: 'pad', dz, pad });
    }
    for (const tower of state.route.towers) {
      const dz = tower.z - p.z;
      if (dz > 0 && dz < ROUTE.viewDistance) items.push({ kind: 'tower', dz, tower });
    }
    for (const storm of state.route.storms) {
      const dz = storm.z - p.z;
      if (dz > -40 && dz < ROUTE.viewDistance) items.push({ kind: 'storm', dz, storm });
    }
    for (const parcel of state.parcelsFlying) {
      const dz = parcel.z - p.z;
      if (dz > -10) items.push({ kind: 'parcel', dz, parcel });
    }
    items.sort((a, b) => b.dz - a.dz);
    for (const item of items) {
      if (item.kind === 'gate') this.drawGate(state, item.gate);
      else if (item.kind === 'pad') this.drawPad(state, item.pad);
      else if (item.kind === 'tower') this.drawTower(state, item.tower);
      else if (item.kind === 'storm') this.drawStorm(state, item.storm);
      else this.drawParcel(state, item.parcel);
    }
  }

  drawGate(state, gate) {
    const { ctx } = this;
    const isNext = gate.index === state.nextGateIdx && !gate.done;
    for (const [ring, gilt] of [[gate.safe, false], [gate.gilt, true]]) {
      const c = this.project(state, ring.x, ring.y, gate.z);
      if (!c) continue;
      const r = ring.r * c.scale;
      if (r < 3) continue;
      const pulse = isNext && !state.reducedMotion ? 1 + Math.sin(state.time * 5) * 0.035 : 1;
      ctx.save();
      ctx.globalAlpha = gate.done ? 0.28 : 1;
      ctx.strokeStyle = gilt ? '#ffc93c' : '#2fe0c8';
      ctx.lineWidth = clamp(r * (gilt ? 0.11 : 0.08), 2, 13);
      ctx.shadowColor = gilt ? 'rgba(255,180,40,0.9)' : 'rgba(40,220,200,0.8)';
      ctx.shadowBlur = isNext ? 18 : 7;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r * pulse, r * 0.94 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Segment ticks so the ring reads as built, not a plain circle.
      ctx.strokeStyle = gilt ? '#fff0b8' : '#c9fff6';
      ctx.lineWidth = clamp(r * 0.035, 1, 4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + state.time * (gilt ? 0.5 : -0.35);
        ctx.beginPath();
        ctx.moveTo(c.x + Math.cos(a) * r * 0.9, c.y + Math.sin(a) * r * 0.85);
        ctx.lineTo(c.x + Math.cos(a) * r * 1.06, c.y + Math.sin(a) * r);
        ctx.stroke();
      }
      if (isNext && c.dz < 620) {
        ctx.font = `800 ${clamp(r * 0.24, 10, 25)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = gilt ? '#ffd94d' : '#8ff5e4';
        ctx.strokeStyle = 'rgba(10,18,30,0.85)';
        ctx.lineWidth = 4;
        const label = gate.done
          ? (gate.result === (gilt ? 'gilt' : 'safe') ? '✓ TAKEN' : '')
          : (gilt ? 'GILT ×3 · LOW' : 'SAFE +100');
        if (label) {
          ctx.strokeText(label, c.x, c.y - r - 8);
          ctx.fillText(label, c.x, c.y - r - 8);
        }
      }
      ctx.restore();
    }
    if (isNext) {
      // Dotted guide lines from the aircraft toward both choices.
      for (const [ring, color] of [[gate.safe, 'rgba(80,240,220,0.55)'], [gate.gilt, 'rgba(255,205,70,0.65)']]) {
        const c = this.project(state, ring.x, ring.y, gate.z);
        if (!c) continue;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 9]);
        ctx.beginPath();
        ctx.moveTo(this.w / 2, this.h * 0.66);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawPad(state, pad) {
    const { ctx } = this;
    const c = this.project(state, pad.x, 0.7, pad.z);
    if (!c) return;
    const r = 13 * c.scale;
    if (r < 2) return;
    ctx.save();
    ctx.globalAlpha = pad.hit ? 0.45 : 1;
    ctx.fillStyle = pad.hit ? '#8a9a6a' : '#e8763a';
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3dc';
    ctx.lineWidth = clamp(r * 0.09, 1, 5);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r * 0.72, r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    if (c.dz < 420 && !pad.hit) {
      ctx.fillStyle = '#fff3dc';
      ctx.font = `800 ${clamp(r * 0.5, 9, 20)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('POST', c.x, c.y + r * 0.14);
    }
    ctx.restore();
  }

  drawTower(state, tower) {
    const { ctx } = this;
    const base = this.project(state, tower.x, 0, tower.z);
    const top = this.project(state, tower.x, tower.h, tower.z);
    if (!base || !top) return;
    const wdt = clamp(4.4 * base.scale, 2, 34);
    ctx.fillStyle = tower.hit ? '#6a5548' : '#d8cfc0';
    ctx.beginPath();
    ctx.moveTo(base.x - wdt, base.y); ctx.lineTo(base.x + wdt, base.y);
    ctx.lineTo(top.x + wdt * 0.42, top.y); ctx.lineTo(top.x - wdt * 0.42, top.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c94f42';
    for (let i = 1; i <= 3; i++) {
      const y = base.y + (top.y - base.y) * (i / 4);
      ctx.fillRect(base.x - wdt * (1 - i * 0.14), y - wdt * 0.16, wdt * 2 * (1 - i * 0.14), wdt * 0.32);
    }
    const blink = Math.sin(state.time * 3.4 + tower.z) > 0;
    ctx.fillStyle = blink ? '#ffdf5e' : '#9a7b2d';
    ctx.beginPath(); ctx.arc(top.x, top.y - wdt * 0.3, clamp(wdt * 0.34, 2, 9), 0, Math.PI * 2); ctx.fill();
  }

  drawStorm(state, storm) {
    const { ctx } = this;
    const c = this.project(state, storm.x, storm.y, storm.z);
    if (!c) return;
    const r = storm.r * c.scale;
    if (r < 4) return;
    ctx.save();
    ctx.globalAlpha = clamp(1.15 - c.dz / ROUTE.viewDistance, 0.35, 0.96);
    for (const [ox, oy, s, col] of [
      [0, 0, 1, '#2c3448'], [-0.55, 0.16, 0.72, '#39435c'],
      [0.55, 0.14, 0.76, '#333d55'], [0, -0.34, 0.66, '#454f6b'],
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(c.x + ox * r, c.y + oy * r, r * s, r * s * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rain curtain under the cell.
    ctx.strokeStyle = 'rgba(170,205,235,0.5)';
    ctx.lineWidth = clamp(r * 0.02, 1, 3);
    for (let i = -4; i <= 4; i++) {
      const x = c.x + i * r * 0.19;
      const fall = state.reducedMotion ? 0 : (state.time * 130 + i * 37) % (r * 0.8);
      ctx.beginPath();
      ctx.moveTo(x, c.y + r * 0.4 + fall * 0.3);
      ctx.lineTo(x - r * 0.07, c.y + r * 1.15 + fall * 0.3);
      ctx.stroke();
    }
    // Lightning forks when the cell is close and charged.
    if (c.dz < 430 && Math.sin(state.time * 2.2 + storm.phase * 7) > 0.82) {
      ctx.strokeStyle = '#ffe97a';
      ctx.lineWidth = clamp(r * 0.045, 1.5, 5);
      ctx.beginPath();
      let x = c.x, y = c.y + r * 0.3;
      ctx.moveTo(x, y);
      for (let i = 0; i < 4; i++) {
        x += (i % 2 === 0 ? -1 : 1) * r * 0.14;
        y += r * 0.34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (c.dz < 470) {
      ctx.font = `800 ${clamp(r * 0.22, 10, 22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd9d2';
      ctx.strokeStyle = 'rgba(10,14,24,0.9)';
      ctx.lineWidth = 4;
      const label = `⚡ STORM ${Math.round(c.dz)}m`;
      ctx.strokeText(label, c.x, c.y - r * 0.78);
      ctx.fillText(label, c.x, c.y - r * 0.78);
    }
    ctx.restore();
  }

  drawParcel(state, parcel) {
    const { ctx } = this;
    const c = this.project(state, parcel.x, parcel.y, parcel.z);
    if (!c) return;
    const s = clamp(2.6 * c.scale, 3, 30);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(parcel.spin);
    ctx.fillStyle = '#c98d4e';
    ctx.fillRect(-s / 2, -s / 2, s, s * 0.78);
    ctx.strokeStyle = '#7a4d22';
    ctx.lineWidth = 2;
    ctx.strokeRect(-s / 2, -s / 2, s, s * 0.78);
    ctx.beginPath();
    ctx.moveTo(-s / 2, 0); ctx.lineTo(s / 2, 0);
    ctx.moveTo(0, -s / 2); ctx.lineTo(0, s * 0.28);
    ctx.stroke();
    ctx.restore();
    // Tiny parachute canopy above the parcel.
    ctx.fillStyle = 'rgba(255,120,90,0.9)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - s * 1.15, s * 0.95, s * 0.4, 0, Math.PI, 0);
    ctx.fill();
  }

  drawParticles(state) {
    const { ctx } = this;
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1) * 0.85;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPlaneShadow(state) {
    const { ctx } = this;
    const p = state.player;
    const ground = this.project(state, p.x, terrainHeightAt(p.x, p.z + 46), p.z + 46);
    if (!ground) return;
    const hgt = clamp(p.y / 220, 0, 1);
    ctx.fillStyle = `rgba(24,40,26,${0.34 - hgt * 0.18})`;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 92 - hgt * 34, 15 - hgt * 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Drop reticle: where a parcel released now would roughly land.
    if (state.mode === 'playing' && state.parcels > 0) {
      const lead = p.speed * Math.sqrt(Math.max(1, p.y) / 9.8) * 0.82;
      const ret = this.project(state, p.x, 0.8, p.z + lead);
      if (ret) {
        ctx.strokeStyle = 'rgba(255,233,168,0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.ellipse(ret.x, ret.y, clamp(11 * ret.scale, 8, 70), clamp(3.8 * ret.scale, 3, 24), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  drawPlane(state) {
    const { ctx, w, h } = this;
    const p = state.player;
    const cx = w / 2 + p.bank * 26;
    const cy = h * 0.665 - p.pitchVel * 2.4 + Math.sin(state.time * 2.1) * (state.reducedMotion ? 0 : 2.4);
    const s = clamp(Math.min(w, h) / 800, 0.66, 1.12);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.bank * 0.5);
    ctx.scale(s, s);
    if (state.hitFlash > 0) ctx.globalAlpha = 0.75 + Math.sin(state.time * 40) * 0.25;

    // Wingtip trails are particles; the wing itself is a tapered gold spar.
    const wing = (side) => {
      const grad = ctx.createLinearGradient(0, 0, side * 196, 0);
      grad.addColorStop(0, '#f4e3c2'); grad.addColorStop(0.75, '#e8b45a'); grad.addColorStop(1, '#c97e35');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 16, -14);
      ctx.lineTo(side * 198, 6);
      ctx.lineTo(side * 206, 30);
      ctx.lineTo(side * 20, 30);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,52,18,0.65)';
      ctx.lineWidth = 2; ctx.stroke();
      // Aileron hinge line and parcel rack marks.
      ctx.strokeStyle = 'rgba(90,52,18,0.4)';
      ctx.beginPath();
      ctx.moveTo(side * 120, 8); ctx.lineTo(side * 196, 22);
      ctx.stroke();
    };
    wing(-1); wing(1);

    // Twin engine nacelles with blurred prop discs.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#39445c';
      ctx.beginPath();
      ctx.ellipse(side * 86, 12, 17, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8b45a';
      ctx.fillRect(side * 86 - 17, 2, 34, 6);
      ctx.strokeStyle = 'rgba(240,240,230,0.4)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(side * 86, 10, 30, 34, 0, state.time * 9 % Math.PI, state.time * 9 % Math.PI + Math.PI * 1.25);
      ctx.stroke();
    }

    // Fuselage from the chase view: spine, canopy, gold cheatline.
    const body = ctx.createLinearGradient(-34, 0, 34, 0);
    body.addColorStop(0, '#b9c6d4'); body.addColorStop(0.5, '#f6efdd'); body.addColorStop(1, '#a9b8c8');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 8, 35, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(50,62,84,0.7)';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#24344e';
    ctx.beginPath();
    ctx.ellipse(0, -26, 19, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,220,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-6, -36, 7, 13, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b45a';
    ctx.fillRect(-35, 16, 70, 7);

    // Tail fin and stabilisers, closest to the camera.
    ctx.fillStyle = '#c94f42';
    ctx.beginPath();
    ctx.moveTo(-7, 34); ctx.lineTo(0, 74); ctx.lineTo(9, 36); ctx.lineTo(4, 22); ctx.lineTo(-4, 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4e3c2';
    ctx.beginPath();
    ctx.moveTo(-64, 52); ctx.lineTo(64, 52); ctx.lineTo(70, 64); ctx.lineTo(-70, 64);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,52,18,0.55)';
    ctx.stroke();
    ctx.fillStyle = '#24344e';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GILTGLIDE POST', 0, 61);

    // Navigation lights: red port, green starboard, white tail strobe.
    const blink = Math.sin(state.time * 4.6) > 0.2;
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath(); ctx.arc(-202, 24, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4eff8a';
    ctx.beginPath(); ctx.arc(202, 24, 5, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 72, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawFloaters(state) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.font = `800 ${f.size}px system-ui, sans-serif`;
      ctx.strokeStyle = 'rgba(10,18,30,0.9)';
      ctx.lineWidth = 5;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  panel(x, y, wdt, hgt, title) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(12,20,36,0.72)';
    ctx.strokeStyle = 'rgba(255,214,140,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, wdt, hgt, 12);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd98c';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
    ctx.strokeStyle = 'rgba(255,214,140,0.3)';
    ctx.beginPath(); ctx.moveTo(x + 14, y + 30); ctx.lineTo(x + wdt - 14, y + 30); ctx.stroke();
  }

  drawHud(state) {
    const { ctx, w, h } = this;
    const p = state.player;
    const buttons = [];

    // Count strip: the whole generated route, visible on the cover shot.
    ctx.fillStyle = 'rgba(10,17,30,0.78)';
    ctx.beginPath(); ctx.roundRect(w / 2 - 392, 10, 784, 34, 17); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,60,0.65)'; ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(COUNT_STRIP, w / 2, 33);

    // Title block, district and weather.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff6df';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(10,18,30,0.8)'; ctx.lineWidth = 5;
    ctx.strokeText('GILTGLIDE', 18, 40);
    ctx.fillText('GILTGLIDE', 18, 40);
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`${state.district.name.toUpperCase()} · ${state.district.weather.name}`, 19, 62);

    // Score (counted up, never snapped), hull and parcels.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff6df';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.strokeText(String(Math.round(state.shownScore)), w - 18, 42);
    ctx.fillText(String(Math.round(state.shownScore)), w - 18, 42);
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`POST POINTS · PARCELS ${state.parcels} · ${state.muted ? 'MUTED (M)' : 'SOUND (M)'}`, w - 18, 63);
    this.bar(w - 218, 72, 200, 12, state.hull / 100, state.hull > 35 ? '#5ee08a' : '#ff6a55', 'HULL');

    // Left systems panel: what the storm is doing to you.
    this.panel(16, 92, 238, 168, '⚡ STORM READOUT');
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#e8f2ff';
    const lines = state.readoutLines;
    lines.forEach((line, i) => ctx.fillText(line, 30, 148 + i * 23));

    // Right systems panel: the ledger of choices made so far.
    this.panel(w - 254, 92, 238, 168, '✉ POST LEDGER');
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#e8f2ff';
    state.log.slice(-4).forEach((line, i) =>
      ctx.fillText(line.length > 31 ? line.slice(0, 30) + '…' : line, w - 240, 148 + i * 23));
    ctx.fillStyle = '#ffd98c';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(
      `GILT ${state.giltHits} · SAFE ${state.safeHits} · MISS ${state.missed} · PADS ${state.padsHit}`,
      w - 240, 244);

    // Instruments: altitude, speed, heading — lit and labelled.
    this.instrument(16, h - 118, 'ALTITUDE', `${Math.round(p.y * 3.28)} ft`, p.y / 235);
    this.instrument(158, h - 118, 'AIRSPEED', `${Math.round(p.speed * 1.94)} kt`, p.speed / 92);
    this.compass(w / 2 - 150, h - 118, 300, state);
    this.bar(w / 2 - 150, h - 52, 300, 13, p.throttle, '#ffc93c', 'THROTTLE  Q/E');
    this.artificialHorizon(w - 118, h - 118, 44, state);

    // Hint callout: the exact next decision, in words.
    if (state.mode === 'playing' || state.mode === 'paused') {
      ctx.fillStyle = 'rgba(12,20,36,0.72)';
      ctx.strokeStyle = 'rgba(120,240,220,0.5)';
      ctx.beginPath(); ctx.roundRect(w / 2 - 365, h - 168, 730, 36, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c9fff6';
      ctx.font = '700 14.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.hint, w / 2, h - 145);
    }

    // Route progress with district ticks.
    const prog = clamp(p.z / state.route.runway.z, 0, 1);
    ctx.fillStyle = 'rgba(12,20,36,0.7)';
    ctx.beginPath(); ctx.roundRect(w / 2 - 330, 52, 660, 16, 8); ctx.fill();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.roundRect(w / 2 - 330, 52, 660 * prog, 16, 8); ctx.fill();
    ctx.fillStyle = '#fff6df';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(`ROUTE ${Math.round(prog * 100)}% · GATE ${Math.min(state.nextGateIdx + 1, 96)}/96 · RUNWAY ${Math.max(0, Math.round(state.route.runway.z - p.z))}m`, w / 2, 64);

    if (state.messageT > 0) {
      ctx.globalAlpha = clamp(state.messageT, 0, 1);
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(10,18,30,0.9)'; ctx.lineWidth = 7;
      ctx.strokeText(state.message, w / 2, h * 0.3);
      ctx.fillStyle = state.messageColor;
      ctx.fillText(state.message, w / 2, h * 0.3);
      ctx.globalAlpha = 1;
    }
    if (state.warning && state.mode === 'playing') {
      const on = state.reducedMotion || Math.sin(state.time * 7) > -0.2;
      if (on) {
        ctx.font = '900 26px system-ui, sans-serif';
        ctx.fillStyle = '#ff7a5e';
        ctx.strokeStyle = 'rgba(10,18,30,0.9)'; ctx.lineWidth = 6;
        ctx.strokeText(state.warning, w / 2, h * 0.38);
        ctx.fillText(state.warning, w / 2, h * 0.38);
      }
    }

    // Touch buttons (also clickable with the mouse).
    if (state.mode === 'playing') {
      buttons.push(this.button(w - 132, h - 238, 116, 52, 'drop', '▼ DROP'));
      buttons.push(this.button(w - 132, h - 302, 54, 52, 'thrDown', 'THR−'));
      buttons.push(this.button(w - 70, h - 302, 54, 52, 'thrUp', 'THR+'));
    }
    if (state.mode === 'title') this.drawTitle(state, buttons);
    if (state.mode === 'paused') this.overlay('PAUSED', 'P or tap to keep flying · R restarts the route');
    if (state.mode === 'ended') this.drawResults(state, buttons);
    return buttons;
  }

  bar(x, y, wdt, hgt, frac, color, label) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(12,20,36,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, wdt, hgt, hgt / 2); ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.01) {
      ctx.beginPath(); ctx.roundRect(x, y, wdt * clamp(frac, 0, 1), hgt, hgt / 2); ctx.fill();
    }
    ctx.fillStyle = '#fff6df';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + wdt / 2, y + hgt - 2.5);
  }

  instrument(x, y, label, value, frac) {
    const { ctx } = this;
    this.panel(x, y, 128, 92, label);
    ctx.fillStyle = '#8ff5e4';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(value, x + 14, y + 66);
    this.bar(x + 14, y + 74, 100, 9, frac, '#2fe0c8', '');
  }

  compass(x, y, wdt, state) {
    const { ctx } = this;
    this.panel(x, y, wdt, 56, 'HEADING');
    const heading = state.player.heading;
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 10, y + 32, wdt - 20, 20); ctx.clip();
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const deg = ((Math.round(heading / 15) * 15 + d) % 360 + 360) % 360;
      const px = x + wdt / 2 + (d - (heading % 15)) * 3.4;
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg);
      ctx.fillStyle = deg % 90 === 0 ? '#ffd98c' : '#bcd4ea';
      ctx.fillText(label, px, y + 48);
    }
    ctx.restore();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.moveTo(x + wdt / 2 - 7, y + 30); ctx.lineTo(x + wdt / 2 + 7, y + 30); ctx.lineTo(x + wdt / 2, y + 40);
    ctx.closePath(); ctx.fill();
  }

  artificialHorizon(cx, cy, r, state) {
    const { ctx } = this;
    const p = state.player;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy + r, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy + r);
    ctx.rotate(-p.bank * 0.6);
    const pitchPx = clamp(p.pitchVel * 1.6, -r * 0.6, r * 0.6);
    ctx.fillStyle = '#3d6ea5';
    ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
    ctx.strokeStyle = '#fff6df';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,214,140,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy + r, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffc93c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + r); ctx.lineTo(cx - 8, cy + r);
    ctx.moveTo(cx + 8, cy + r); ctx.lineTo(cx + 26, cy + r);
    ctx.stroke();
    ctx.fillStyle = '#ffd98c';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATTITUDE', cx, cy + r * 2 + 16);
  }

  button(x, y, wdt, hgt, id, label) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(16,28,50,0.82)';
    ctx.strokeStyle = 'rgba(255,201,60,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, wdt, hgt, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + wdt / 2, y + hgt / 2 + 6);
    return { id, x, y, w: wdt, h: hgt };
  }

  overlay(title, sub) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(8,14,26,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6df';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(title, w / 2, h * 0.44);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(sub, w / 2, h * 0.44 + 42);
  }

  drawTitle(state, buttons) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(8,14,26,0.34)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(10,18,30,0.9)'; ctx.lineWidth = 10;
    ctx.strokeText('GILTGLIDE', w / 2, h * 0.24);
    const grad = ctx.createLinearGradient(w / 2 - 260, 0, w / 2 + 260, 0);
    grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(0.5, '#ffc93c'); grad.addColorStop(1, '#ff9a3c');
    ctx.fillStyle = grad;
    ctx.fillText('GILTGLIDE', w / 2, h * 0.24);
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillStyle = '#fff6df';
    ctx.strokeStyle = 'rgba(10,18,30,0.85)'; ctx.lineWidth = 5;
    const dilemma = 'Every gate offers you a high SAFE ring — or a low GILT ring worth triple over the rooftops.';
    ctx.strokeText(dilemma, w / 2, h * 0.24 + 42);
    ctx.fillText(dilemma, w / 2, h * 0.24 + 42);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#c9fff6';
    const controls = 'A/D bank · W/S climb & dive · Q/E throttle · SPACE drop parcel · drag to steer on touch';
    ctx.strokeText(controls, w / 2, h * 0.24 + 74);
    ctx.fillText(controls, w / 2, h * 0.24 + 74);
    buttons.push(this.button(w / 2 - 150, h * 0.8, 300, 58, 'confirm', '▶  FLY THE ROUTE'));
  }

  drawResults(state, buttons) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(8,14,26,0.58)';
    ctx.fillRect(0, 0, w, h);
    const bw = 560, bh = 430, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
    this.panel(x, y, bw, bh, '✉ ROUTE LEDGER — FINAL');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6df';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(state.endTitle, w / 2, y + 92);
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(state.endSub, w / 2, y + 126);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#e8f2ff';
    const rows = [
      `Gilt rings threaded      ${state.giltHits} × 300`,
      `Safe rings threaded      ${state.safeHits} × 100`,
      `Gates missed             ${state.missed}`,
      `Parcels on pads          ${state.padsHit}`,
      `Storm grazes survived    ${state.grazes}`,
      `Hull remaining           ${Math.max(0, Math.round(state.hull))}%`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, w / 2, y + 172 + i * 32));
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillStyle = '#ffc93c';
    ctx.fillText(`${state.score} POST POINTS · GRADE ${state.grade}`, w / 2, y + 384);
    buttons.push(this.button(w / 2 - 150, y + bh + 18, 300, 54, 'restart', '↻  FLY IT AGAIN (R)'));
  }
}
