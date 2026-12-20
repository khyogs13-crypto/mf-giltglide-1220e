// GILTGLIDE — every gate offers a high SAFE ring or a low GILT ring worth
// triple over the rooftops. Take the safe post, or dive for gold and thread
// the storm. Fixed-timestep flight, counted procedural route, no network.
import { COUNTS, ROUTE, SCORE } from './config.js';
import { buildRoute, districtAtZ, terrainHeightAt } from './world.js';
import { FlightInput } from './input.js';
import { FlightRenderer } from './render.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = new FlightRenderer(canvas);
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let state;
let input;

function freshState(seed) {
  const route = buildRoute(seed);
  return {
    mode: 'title',
    time: 0,
    seed,
    route,
    player: {
      x: 0, y: 104, z: 0, speed: 46, throttle: 0.55,
      bank: 0, pitchVel: 0, heading: 8,
    },
    score: 0, shownScore: 0,
    hull: 100, parcels: 14,
    giltHits: 0, safeHits: 0, missed: 0, padsHit: 0, grazes: 0,
    nextGateIdx: 0,
    district: districtAtZ(0),
    log: ['Route filed: 96 gates, 144 pads', 'First gate ahead — choose high or low'],
    hint: 'Thread the teal SAFE ring, or dive for the gold GILT ring worth ×3',
    readoutLines: [],
    message: '', messageColor: '#ffe9a8', messageT: 0,
    warning: '',
    trauma: 0, flash: 0, hitFlash: 0,
    particles: [], floaters: [], parcelsFlying: [],
    reducedMotion,
    muted: false,
    endTitle: '', endSub: '', grade: '',
    stormCooldown: 0,
    announcedDistrict: 0,
  };
}

function say(text, color = '#ffe9a8') {
  state.message = text;
  state.messageColor = color;
  state.messageT = 1.6;
  statusEl.textContent = text;
}

function logLine(text) {
  state.log.push(text);
  if (state.log.length > 8) state.log.shift();
}

function floater(text, color, size = 30) {
  state.floaters.push({
    text, color, size,
    x: renderer.w / 2 + (Math.random() - 0.5) * 120,
    y: renderer.h * 0.52,
    life: 1.25, maxLife: 1.25,
  });
}

function burst(x, y, color, n, speed = 160) {
  if (state.reducedMotion) n = Math.min(n, 6);
  for (let i = 0; i < n && state.particles.length < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.55 + Math.random() * 0.6, maxLife: 1.1,
      size: 2 + Math.random() * 3.4, color,
    });
  }
}

function addScore(points, label, color) {
  state.score += points;
  floater(`${label} +${points}`, color, points >= 300 ? 38 : 29);
}

function startRoute() {
  audio.ensureStarted();
  const seed = state.seed;
  const keepMuted = state.muted;
  state = freshState(seed);
  state.muted = keepMuted;
  state.mode = 'playing';
  say('ROUTE OPEN — CHOOSE YOUR RING', '#8ff5e4');
}

function endRoute(title, sub) {
  state.mode = 'ended';
  state.endTitle = title;
  state.endSub = sub;
  const s = state.score;
  state.grade = s >= 15000 ? 'S' : s >= 11000 ? 'A' : s >= 7500 ? 'B' : s >= 4200 ? 'C' : 'D';
  audio.setEngine(0, 0);
  if (title.includes('LANDED')) audio.fanfare();
  statusEl.textContent = `${title}. Score ${state.score}, grade ${state.grade}.`;
}

function dropParcel() {
  if (state.mode !== 'playing') return;
  if (state.parcels <= 0) {
    say('PARCEL RACK EMPTY', '#ff9a7a');
    audio.alarm();
    return;
  }
  state.parcels--;
  const p = state.player;
  state.parcelsFlying.push({
    x: p.x, y: p.y - 3, z: p.z + 8,
    vx: p.bank * 14, vy: -2, vz: p.speed * 0.92, spin: 0,
  });
  audio.drop();
  logLine(`Parcel away over ${state.district.name}`);
}

function handleAction(action) {
  audio.ensureStarted();
  if (action === 'confirm') {
    if (state.mode === 'title') startRoute();
    else if (state.mode === 'paused') state.mode = 'playing';
  } else if (action === 'drop') {
    if (state.mode === 'title') startRoute();
    else dropParcel();
  } else if (action === 'pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
  } else if (action === 'restart') {
    startRoute();
  } else if (action === 'mute') {
    state.muted = audio.toggleMute();
  } else if (action === 'thrUp') {
    state.player.throttle = Math.min(1, state.player.throttle + 0.14);
  } else if (action === 'thrDown') {
    state.player.throttle = Math.max(0, state.player.throttle - 0.14);
  }
}

input = new FlightInput(canvas, handleAction);

function nearestStorm() {
  const p = state.player;
  let best = null;
  for (const storm of state.route.storms) {
    const dz = storm.z - p.z;
    if (dz < 0 || dz > 900) continue;
    const dist = Math.hypot(storm.x - p.x, storm.y - p.y, dz);
    if (!best || dist < best.dist) best = { storm, dz, dist };
  }
  return best;
}

function updateReadoutAndHint() {
  const p = state.player;
  const near = nearestStorm();
  const gate = state.route.gates[state.nextGateIdx];
  const wind = state.district.weather.wind;
  const lines = [];
  if (near) {
    const side = near.storm.x > p.x + 6 ? 'STARBOARD' : near.storm.x < p.x - 6 ? 'PORT' : 'DEAD AHEAD';
    lines.push(`Nearest cell  ${Math.round(near.dist)}m ${side}`);
    lines.push(`Cell altitude ${Math.round(near.storm.y * 3.28)} ft · r ${Math.round(near.storm.r)}m`);
  } else {
    lines.push('Nearest cell  clear ahead');
    lines.push('Cell altitude —');
  }
  lines.push(`Wind          ${wind === 0 ? 'calm' : `${wind > 0 ? '→' : '←'} ${Math.abs(wind)} m/s`}`);
  lines.push(`Weather bite  ×${state.district.weather.bite.toFixed(2)} hull`);
  if (gate) {
    lines.push(`Next gate     ${Math.max(0, Math.round(gate.z - p.z))}m · #${gate.index + 1}/96`);
  } else {
    lines.push(`Runway        ${Math.max(0, Math.round(state.route.runway.z - p.z))}m`);
  }
  state.readoutLines = lines;

  if (state.mode !== 'playing') return;
  if (gate) {
    const dz = Math.round(gate.z - p.z);
    state.hint = dz > 260
      ? `Gate #${gate.index + 1} in ${dz}m — line up high for SAFE +100, or sink low for GILT ×3`
      : `Gate #${gate.index + 1} in ${dz}m — commit: teal is safe, gold pays triple`;
  } else {
    state.hint = 'All gates flown — flare over LASTLIGHT STRIP: under 105 kt, gentle sink, centred';
  }
}

function checkGate(gate) {
  const p = state.player;
  const dSafe = Math.hypot(p.x - gate.safe.x, p.y - gate.safe.y);
  const dGilt = Math.hypot(p.x - gate.gilt.x, p.y - gate.gilt.y);
  gate.done = true;
  if (dGilt <= gate.gilt.r) {
    gate.result = 'gilt';
    state.giltHits++;
    addScore(SCORE.giltRing, 'GILT RING ×3', '#ffd94d');
    say('GILT! TRIPLE POST', '#ffd94d');
    logLine(`Gate #${gate.index + 1}: GILT ×3 banked`);
    burst(renderer.w / 2, renderer.h * 0.55, '#ffc93c', 42, 230);
    state.flash = 0.7;
    audio.ring(true);
  } else if (dSafe <= gate.safe.r) {
    gate.result = 'safe';
    state.safeHits++;
    addScore(SCORE.safeRing, 'SAFE RING', '#8ff5e4');
    logLine(`Gate #${gate.index + 1}: safe ring +100`);
    burst(renderer.w / 2, renderer.h * 0.55, '#2fe0c8', 26, 180);
    audio.ring(false);
  } else {
    gate.result = 'missed';
    state.missed++;
    floater('GATE MISSED', '#ff9a7a', 26);
    logLine(`Gate #${gate.index + 1}: missed both rings`);
    audio.alarm();
  }
  state.nextGateIdx++;
}

function updateParcels(dt) {
  const stillFlying = [];
  for (const parcel of state.parcelsFlying) {
    parcel.vy -= 26 * dt;              // parachute-softened fall
    parcel.vz *= (1 - 0.55 * dt);
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    parcel.spin += dt * 1.6;
    const ground = terrainHeightAt(parcel.x, parcel.z);
    if (parcel.y > ground + 1) {
      stillFlying.push(parcel);
      continue;
    }
    let bestPad = null, bestDist = Infinity;
    for (const pad of state.route.pads) {
      if (pad.hit) continue;
      const d = Math.hypot(pad.x - parcel.x, pad.z - parcel.z);
      if (d < bestDist) { bestDist = d; bestPad = pad; }
    }
    if (bestPad && bestDist <= 24) {
      bestPad.hit = true;
      state.padsHit++;
      addScore(SCORE.padDrop, 'PAD DELIVERY', '#ffb37e');
      say('PARCEL ON THE PAD', '#ffb37e');
      logLine(`Pad delivery in ${state.district.name} +${SCORE.padDrop}`);
      audio.thud(true);
    } else {
      floater('PARCEL IN A FIELD', '#d8cfc0', 24);
      logLine('Parcel landed off-pad');
      audio.thud(false);
    }
  }
  state.parcelsFlying = stillFlying;
}

function damage(amount, why) {
  state.hull -= amount;
  state.trauma = Math.min(1, state.trauma + 0.55);
  state.hitFlash = 0.35;
  logLine(why);
  if (state.hull <= 0) {
    state.hull = 0;
    burst(renderer.w / 2, renderer.h * 0.66, '#ff8a5e', 70, 300);
    endRoute('DOWN IN THE FIELDS', 'The gilt was tempting. The storm collected.');
  }
}

function stepFlight(dt) {
  const p = state.player;
  const { roll, pitch } = input.axes();
  p.throttle = Math.max(0, Math.min(1, p.throttle + input.throttleDelta() * dt * 0.55));

  // Bank rolls into lateral travel; pitch trades altitude against speed.
  const targetBank = roll * 0.85;
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 5.2);
  const wind = state.district.weather.wind;
  p.x += (p.bank * p.speed * 0.62 + wind) * dt;
  p.x = Math.max(-ROUTE.corridorHalfWidth - 30, Math.min(ROUTE.corridorHalfWidth + 30, p.x));
  p.heading = 8 + p.bank * 34;

  const climbAuthority = Math.max(0.25, Math.min(1.15, p.speed / 52));
  p.pitchVel += (pitch * 17 * climbAuthority - p.pitchVel) * Math.min(1, dt * 3.4);
  p.y += p.pitchVel * dt;
  p.y = Math.min(ROUTE.ceiling, p.y);

  // Energy: throttle adds speed, climbing spends it, diving buys it back.
  const targetSpeed = 26 + p.throttle * 58 - p.pitchVel * 0.85;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  p.speed = Math.max(17, Math.min(96, p.speed));
  p.z += p.speed * dt;

  // Stall: too slow and nose-high, the wing lets go.
  state.warning = '';
  if (p.speed < 30 && pitch > 0.2) {
    p.y -= 13 * dt;
    state.warning = '⚠ STALL — NOSE DOWN, GAIN SPEED';
    if (Math.random() < dt * 2) audio.alarm();
  }
  const groundHere = terrainHeightAt(p.x, p.z);
  if (p.y - groundHere < 26 && state.mode === 'playing') {
    state.warning = state.warning || '⚠ TERRAIN — PULL UP';
  }

  state.district = districtAtZ(p.z);
  if (state.district.index !== state.announcedDistrict) {
    state.announcedDistrict = state.district.index;
    say(`${state.district.name.toUpperCase()} · ${state.district.weather.name}`, '#c9fff6');
    logLine(`Entered ${state.district.name}`);
  }

  // Gates resolve as the aircraft crosses their plane.
  const gate = state.route.gates[state.nextGateIdx];
  if (gate && p.z >= gate.z) checkGate(gate);

  // Storm cells drift, graze for bonus, bite when flown through.
  state.stormCooldown = Math.max(0, state.stormCooldown - dt);
  for (const storm of state.route.storms) {
    storm.x += Math.sin(state.time * 0.4 + storm.phase) * storm.drift * dt;
    const dz = storm.z - p.z;
    if (Math.abs(dz) > 60) continue;
    const d = Math.hypot(storm.x - p.x, storm.y - p.y, dz);
    if (d < storm.r * 0.82 && state.stormCooldown <= 0) {
      state.stormCooldown = 1.1;
      audio.thunder();
      damage(9 * state.district.weather.bite, 'Storm cell chewed the hull');
      say('STORM CELL — HULL BITTEN', '#ff9a7a');
    } else if (!storm.grazed && d < storm.r * 1.35 && Math.abs(dz) < 8) {
      storm.grazed = true;
      state.grazes++;
      addScore(SCORE.nearStormBonus, 'STORM GRAZE', '#ffd9d2');
      logLine('Grazed a storm cell +40');
    }
  }

  // Beacon towers are solid.
  for (const tower of state.route.towers) {
    if (tower.hit || Math.abs(tower.z - p.z) > 7) continue;
    if (Math.abs(tower.x - p.x) < 7 && p.y < tower.h) {
      tower.hit = true;
      damage(14, 'Clipped a beacon tower');
      say('TOWER CLIP!', '#ff9a7a');
      p.x += p.x < tower.x ? -16 : 16;
    }
  }

  updateParcels(dt);

  // Landing: centred, slow and gentle over the strip, or a hard arrival.
  const rw = state.route.runway;
  if (p.z >= rw.z && p.z <= rw.z + rw.length && p.y <= 9) {
    const centred = Math.abs(p.x) <= rw.halfWidth;
    const gentle = p.pitchVel > -9 && p.speed < 58;
    if (centred && gentle) {
      const bonus = SCORE.landingBase + Math.round(state.hull) * 4
        + (p.speed < 42 ? 250 : 0);
      state.score += bonus;
      endRoute('LANDED AT LASTLIGHT', `Touchdown bonus +${bonus}. The post is home.`);
    } else if (centred) {
      state.score += 200;
      endRoute('HARD ARRIVAL', 'Down in one piece, mostly. +200 for the effort.');
    } else {
      endRoute('OFF THE STRIP', 'The fields of Lastlight accept your landing.');
    }
    return;
  }
  if (p.z > rw.z + rw.length + 240) {
    endRoute('FLEW PAST LASTLIGHT', 'No strip left. The route ends in the haze.');
    return;
  }

  // Ground contact outside the strip.
  if (p.y <= groundHere + 3.5) {
    if (p.z >= rw.z - 40 && Math.abs(p.x) <= rw.halfWidth + 8 && p.speed < 62) {
      p.y = 9; // settle onto the approach, landing check takes it from here
    } else {
      burst(renderer.w / 2, renderer.h * 0.72, '#c9a15c', 56, 260);
      endRoute('DOWN IN THE FIELDS', 'Too low over the patchwork. The gilt can wait.');
    }
  }
}

function stepAmbient(dt) {
  // Title screen: the route is already alive behind the name.
  const p = state.player;
  p.z += 30 * dt;
  if (p.z > 2600) p.z = 0;
  p.x = Math.sin(state.time * 0.32) * 26;
  p.y = 104 + Math.sin(state.time * 0.5) * 12;
  p.bank = Math.sin(state.time * 0.32 + 0.6) * 0.32;
  p.pitchVel = Math.cos(state.time * 0.5) * 5;
  p.heading = 8 + p.bank * 30;
  state.district = districtAtZ(p.z);
  const gate = state.route.gates.find((g) => g.z > p.z + 140);
  state.nextGateIdx = gate ? gate.index : 0;
}

function step(dt) {
  state.time += dt;
  state.messageT = Math.max(0, state.messageT - dt);
  state.trauma = Math.max(0, state.trauma - dt * 1.7);
  state.flash = Math.max(0, state.flash - dt * 2.4);
  state.hitFlash = Math.max(0, state.hitFlash - dt);
  // Score counts up toward its true value over a few hundred milliseconds.
  const diff = state.score - state.shownScore;
  state.shownScore += diff * Math.min(1, dt * 7);
  if (Math.abs(diff) < 0.6) state.shownScore = state.score;

  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 130 * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) {
    f.life -= dt;
    f.y -= 44 * dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.mode === 'playing') {
    stepFlight(dt);
    // Wingtip trails sell the speed.
    if (!state.reducedMotion && state.particles.length < 380) {
      for (const side of [-1, 1]) {
        state.particles.push({
          x: renderer.w / 2 + side * 196 + state.player.bank * 26,
          y: renderer.h * 0.665 + 22,
          vx: -side * 14, vy: 46 + state.player.speed * 0.7,
          life: 0.5, maxLife: 0.5, size: 2.6,
          color: side < 0 ? 'rgba(255,120,100,0.8)' : 'rgba(120,255,170,0.8)',
        });
      }
    }
    audio.setEngine(state.player.throttle, state.player.speed);
  } else if (state.mode === 'title') {
    stepAmbient(dt);
  }
  updateReadoutAndHint();
}

// Screenshot poses: real states of the same simulation, posed mid-route.
function poseForShot(name, seed) {
  state = freshState(seed);
  state.mode = 'playing';
  const p = state.player;
  if (name === 'cover' || name === 'gilt') {
    // Mid-dive toward a gilt ring, storm cell off the wing, ledger alive.
    const gate = state.route.gates[17];
    state.nextGateIdx = 17;
    for (let i = 0; i < 17; i++) {
      state.route.gates[i].done = true;
      state.route.gates[i].result = i % 3 === 0 ? 'safe' : 'gilt';
    }
    state.giltHits = 11; state.safeHits = 6; state.missed = 0; state.padsHit = 4;
    state.score = 11 * 300 + 6 * 100 + 4 * 180 + 120;
    state.shownScore = state.score;
    state.parcels = 10;
    state.hull = 86;
    p.z = gate.z - 215;
    p.x = gate.gilt.x - 14;
    p.y = gate.gilt.y + 30;
    p.speed = 63; p.throttle = 0.72; p.bank = 0.34; p.pitchVel = -7;
    const storm = state.route.storms.find((s) => s.z > p.z + 120) || state.route.storms[12];
    storm.x = p.x + 72; storm.y = p.y + 26; storm.z = p.z + 330;
    state.district = districtAtZ(p.z);
    state.announcedDistrict = state.district.index;
    state.log = [
      'Gate #17: GILT ×3 banked',
      'Pad delivery banked +180',
      'Grazed a storm cell +40',
      'Gate #18 ahead — gilt low',
    ];
    state.parcelsFlying.push({ x: p.x + 6, y: p.y - 26, z: p.z + 90, vx: 0, vy: -8, vz: 40, spin: 0.6 });
    say('GILT RING AHEAD — ×3', '#ffd94d');
  } else if (name === 'storm') {
    const gate = state.route.gates[41];
    state.nextGateIdx = 41;
    for (let i = 0; i < 41; i++) state.route.gates[i].done = true;
    state.giltHits = 24; state.safeHits = 13; state.missed = 4; state.padsHit = 7; state.grazes = 5;
    state.score = 24 * 300 + 13 * 100 + 7 * 180 + 5 * 40;
    state.shownScore = state.score;
    state.parcels = 7; state.hull = 63;
    p.z = gate.z - 300;
    p.x = gate.safe.x + 10;
    p.y = gate.safe.y - 8;
    p.speed = 57; p.throttle = 0.8; p.bank = -0.42; p.pitchVel = 4;
    let placed = 0;
    for (const storm of state.route.storms) {
      if (storm.z > p.z && placed < 3) {
        storm.x = p.x + [-64, 58, 6][placed];
        storm.y = p.y + [18, 34, 58][placed];
        storm.z = p.z + [300, 430, 610][placed];
        placed++;
      }
    }
    state.district = districtAtZ(p.z);
    state.announcedDistrict = state.district.index;
    state.log = [
      'Storm cell chewed the hull',
      'Gate #41: safe ring +100',
      'Wind shoving the route sideways',
      'Gate #42: gilt in the murk',
    ];
    say('STORM SHOULDER — HOLD THE LINE', '#ff9a7a');
  } else if (name === 'land') {
    state.nextGateIdx = COUNTS.gates;
    for (const gate of state.route.gates) gate.done = true;
    state.giltHits = 58; state.safeHits = 29; state.missed = 9; state.padsHit = 11; state.grazes = 8;
    state.score = 58 * 300 + 29 * 100 + 11 * 180 + 8 * 40;
    state.shownScore = state.score;
    state.parcels = 3; state.hull = 74;
    p.z = state.route.runway.z - 430;
    p.x = 4; p.y = 42; p.speed = 44; p.throttle = 0.34; p.bank = 0.08; p.pitchVel = -4;
    state.district = districtAtZ(p.z);
    state.announcedDistrict = state.district.index;
    state.log = [
      'Gate #96: GILT ×3 banked',
      'All gates flown — strip ahead',
      'Throttle back, flare gentle',
      'Lastlight tower in sight',
    ];
    say('LASTLIGHT STRIP AHEAD', '#8ff5e4');
  } else if (name === 'title') {
    state.mode = 'title';
  }
  updateReadoutAndHint();
}

const seed = Number(params.get('seed') || 1220);
state = freshState(seed);
if (params.has('shot')) poseForShot(params.get('shot'), seed);
updateReadoutAndHint();

// Fixed timestep: accumulate real time, consume it in 1/60 slices.
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - last) / 1000;
  last = now;
  if (elapsed > 0.25) elapsed = 0.25;
  if (state.mode !== 'paused') {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
    }
  }
  input.buttons = renderer.draw(state);
}
requestAnimationFrame(frame);

// Test hook: lets a headless play-test read the simulation honestly.
window.__giltglide = {
  get state() { return state; },
  start: startRoute,
  drop: dropParcel,
  counts: COUNTS,
};
