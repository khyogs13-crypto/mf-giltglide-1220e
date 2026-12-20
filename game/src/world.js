// Seeded procedural route: 12 districts, 144 pads, 96 paired gates,
// 72 storm cells and 48 towers, laid out the same way for a given seed.
import { COUNTS, DISTRICT_NAMES, ROUTE, WEATHERS } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Rolling terrain height in metres; the corridor floor stays flyable,
// the shoulders rise into recognisable hills on both sides.
export function terrainHeightAt(x, z) {
  const shoulder = Math.max(0, Math.abs(x) - 130) * 0.55;
  const rolling = Math.sin(z * 0.004 + x * 0.01) * 5 + Math.sin(z * 0.011) * 3;
  return Math.max(0, shoulder + rolling + Math.max(0, Math.abs(x) - 260) * 0.8);
}

export function districtAtZ(z) {
  const i = Math.min(COUNTS.districts - 1,
    Math.max(0, Math.floor((z / ROUTE.length) * COUNTS.districts)));
  return { index: i, name: DISTRICT_NAMES[i], weather: WEATHERS[i % WEATHERS.length] };
}

export function buildRoute(seed = 1220) {
  const rnd = makeRng(seed);
  const gates = [];
  for (let i = 0; i < COUNTS.gates; i++) {
    const z = ROUTE.firstGateZ + i * ROUTE.gateSpacing;
    const sway = Math.sin(i * 0.55) * 46;
    const safeX = sway + (rnd() - 0.5) * 36;
    // The gilt ring hangs low and off-line: triple pay, real risk.
    const giltX = Math.max(-88, Math.min(88, safeX + (rnd() < 0.5 ? -1 : 1) * (34 + rnd() * 30)));
    gates.push({
      index: i, z, done: false, result: null,
      safe: { x: safeX, y: 118 + rnd() * 52, r: 21 },
      gilt: { x: giltX, y: 34 + rnd() * 26, r: 16 },
    });
  }
  const pads = [];
  for (let d = 0; d < COUNTS.districts; d++) {
    for (let p = 0; p < COUNTS.padsPerDistrict; p++) {
      pads.push({
        district: d,
        x: (rnd() - 0.5) * 190,
        z: 300 + ((d * COUNTS.padsPerDistrict + p) / COUNTS.pads) * (ROUTE.length - 700)
          + (rnd() - 0.5) * 60,
        hit: false,
      });
    }
  }
  const storms = [];
  for (let i = 0; i < COUNTS.stormCells; i++) {
    storms.push({
      x: (rnd() - 0.5) * 230,
      y: 42 + rnd() * 120,
      z: 650 + (i / COUNTS.stormCells) * (ROUTE.length - 900) + (rnd() - 0.5) * 90,
      r: 24 + rnd() * 20,
      drift: (rnd() - 0.5) * 2.4,
      phase: rnd() * Math.PI * 2,
      grazed: false,
    });
  }
  const towers = [];
  for (let i = 0; i < COUNTS.towers; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    towers.push({
      x: side * (62 + rnd() * 58),
      z: 520 + (i / COUNTS.towers) * (ROUTE.length - 800) + (rnd() - 0.5) * 70,
      h: 46 + rnd() * 58,
      hit: false,
    });
  }
  return {
    gates, pads, storms, towers,
    runway: { z: ROUTE.length + 260, length: 620, halfWidth: 17 },
  };
}
