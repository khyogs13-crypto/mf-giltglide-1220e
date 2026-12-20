// GILTGLIDE route constants. Every count in the title and the on-screen
// count strip is generated from these numbers, so the claims stay real.
export const COUNTS = {
  districts: 12,          // named districts along the route
  padsPerDistrict: 12,    // delivery pads in each district
  gates: 96,              // paired safe/gilt gates
  stormCells: 72,         // drifting storm cells
  towers: 48,             // beacon towers to thread between
  weathers: 6,            // weather moods that rotate by district
};
COUNTS.pads = COUNTS.districts * COUNTS.padsPerDistrict; // 144
COUNTS.rings = COUNTS.gates * 2;                         // 192

export const ROUTE = {
  length: 11800,        // metres from first gate to the runway threshold
  gateSpacing: 118,     // metres between paired gates
  firstGateZ: 420,
  corridorHalfWidth: 105,
  ceiling: 235,
  viewDistance: 980,
};

export const DISTRICT_NAMES = [
  'Amber Flats', 'Kitewater', 'Low Lantern', 'Saltmarsh Row',
  'Copperfield', 'Gullcry', 'Emberwick', 'Pale Orchard',
  'Tidemill', 'Violet Reach', 'Hollow Bell', 'Lastlight',
];

// Six weather moods: wind push, storm bite and sky tint rotate per district.
export const WEATHERS = [
  { name: 'GOLDEN CALM', wind: 0, bite: 0.6, sky: ['#2b4a7a', '#e8906a', '#ffd9a0'] },
  { name: 'CROSSWIND', wind: 7, bite: 0.8, sky: ['#274b73', '#d98a63', '#f7cf9b'] },
  { name: 'SALT HAZE', wind: -4, bite: 0.7, sky: ['#3a5a7d', '#c9a184', '#f2ddba'] },
  { name: 'EMBER DRIFT', wind: 3, bite: 0.9, sky: ['#46356b', '#e07a52', '#ffc98f'] },
  { name: 'STORM SHOULDER', wind: -9, bite: 1.35, sky: ['#23354f', '#8a6a72', '#d9b48f'] },
  { name: 'LASTLIGHT', wind: 2, bite: 1.0, sky: ['#1d2c52', '#c65f63', '#ffb37e'] },
];

export const SCORE = {
  safeRing: 100,
  giltRing: 300,
  padDrop: 180,
  nearStormBonus: 40,
  landingBase: 600,
};

export const COUNT_STRIP =
  `${COUNTS.pads} PADS · ${COUNTS.gates} GATES · ${COUNTS.rings} RINGS · ` +
  `${COUNTS.stormCells} STORM CELLS · ${COUNTS.towers} TOWERS · ` +
  `${COUNTS.districts} DISTRICTS · ${COUNTS.weathers} WEATHERS`;
