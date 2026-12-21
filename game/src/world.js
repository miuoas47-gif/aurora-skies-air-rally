// world.js — the Aurora archipelago: island heightfield, airfield, ring
// course, harbour town, turbines, lighthouse, boats, trees and clouds.
// Everything is analytic and seeded, so the world is identical every run
// and the terrain the physics samples is the terrain the renderer draws.

export const SEA_LEVEL = 0;

// Islands as soft gaussian cones; `peak` is metres above the sea.
export const ISLANDS = [
  { name: "Aurora Main", x: 0, z: 0, radius: 2650, peak: 395, seed: 11 },
  { name: "Volcano Isle", x: 3550, z: -2550, radius: 2150, peak: 520, seed: 23 },
  { name: "Pine Isle", x: -3350, z: -1950, radius: 1850, peak: 315, seed: 37 },
  { name: "Coral Isle", x: 3950, z: 1850, radius: 1500, peak: 225, seed: 41 },
  { name: "Mist Isle", x: -3750, z: 2350, radius: 1750, peak: 275, seed: 53 },
  { name: "North Crown", x: 350, z: -4450, radius: 2050, peak: 360, seed: 67 },
  { name: "Gull Rock", x: -1650, z: -3450, radius: 720, peak: 120, seed: 71 },
  { name: "Turtle Cay", x: 2050, z: 3350, radius: 860, peak: 95, seed: 83 },
  { name: "Ember Cay", x: -2350, z: 3950, radius: 640, peak: 80, seed: 97 },
];

// Aurora Field: a coastal strip on the south shore of the main island.
// The runway runs north (toward -z); threshold 36 is at the south end.
export const AIRFIELD = {
  name: "Aurora Field",
  centreX: -260,
  centreZ: 1420,
  elevation: 16,
  runwayLength: 980,
  runwayWidth: 46,
  headingDeg: 0,
};

export function runwayEnds() {
  const half = AIRFIELD.runwayLength / 2;
  return {
    south: { x: AIRFIELD.centreX, z: AIRFIELD.centreZ + half },
    north: { x: AIRFIELD.centreX, z: AIRFIELD.centreZ - half },
  };
}

// Deterministic value noise from layered sines — no tables, no randomness.
export function fbm(x, z, seed) {
  const a = Math.sin(x * 0.0016 + seed * 1.7) * Math.cos(z * 0.0014 - seed);
  const b = Math.sin((x + z) * 0.0042 + seed * 3.1) * 0.55;
  const c = Math.sin(x * 0.011 - z * 0.009 + seed * 5.3) * 0.28;
  const d = Math.cos(z * 0.023 + x * 0.017 - seed * 2.2) * 0.14;
  return (a + b + c + d) / 1.97; // roughly -1..1
}

export function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  const t = dist / island.radius;
  if (t > 1.65) return -60;
  const cone = Math.exp(-t * t * 2.35);
  const ridged = 1 - Math.abs(fbm(x, z, island.seed));
  const detail = fbm(x * 1.9, z * 1.9, island.seed + 4) * 26;
  let h = island.peak * Math.pow(cone, 1.25) * (0.72 + 0.5 * ridged) + detail * cone;
  // Volcano Isle keeps a crater bowl at its summit.
  if (island.name === "Volcano Isle") {
    const crater = Math.exp(-Math.pow(dist / 330, 2));
    h -= crater * 150;
  }
  return h - 34 * Math.max(0, t - 0.92); // shelves fall away into the sea
}

export function terrainHeight(x, z) {
  let h = -46; // open-ocean floor
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih > h) h = ih;
  }
  // Flatten the airfield plateau and its approach aprons.
  const fx = Math.abs(x - AIRFIELD.centreX);
  const fz = Math.abs(z - AIRFIELD.centreZ);
  const plateau = smoothBox(fx, fz, 340, 760, 420);
  if (plateau > 0) h = h * (1 - plateau) + AIRFIELD.elevation * plateau;
  // Flatten the harbour town terrace east of the field.
  const tx = Math.abs(x - 720);
  const tz = Math.abs(z - 1280);
  const terrace = smoothBox(tx, tz, 430, 380, 300);
  if (terrace > 0) h = h * (1 - terrace) + 22 * terrace;
  // Carve the final-approach corridor south of runway 36 so the strip
  // stays in sight all the way down the glidepath, over the bay.
  const corridorX = Math.abs(x - AIRFIELD.centreX);
  if (z > AIRFIELD.centreZ && z < AIRFIELD.centreZ + 3000 && corridorX < 620) {
    const across = clamp01(1 - Math.max(0, corridorX - 240) / 380);
    const along = clamp01(1 - Math.max(0, z - (AIRFIELD.centreZ + 2300)) / 700);
    const blend = across * along;
    const ceiling = AIRFIELD.elevation + Math.max(0, z - (AIRFIELD.centreZ + 490)) * 0.028;
    if (h > ceiling) h = h * (1 - blend) + ceiling * blend;
  }
  return h;
}

function smoothBox(dx, dz, halfX, halfZ, feather) {
  const px = clamp01(1 - Math.max(0, dx - halfX) / feather);
  const pz = clamp01(1 - Math.max(0, dz - halfZ) / feather);
  const m = Math.min(px, pz);
  return m * m * (3 - 2 * m);
}

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Surface colour for a terrain quad, before sun shading and fog.
// Returns [r, g, b] in 0..255.
export function biomeColour(x, z, h, slope) {
  const grain = fbm(x * 3.1, z * 3.1, 7) * 0.5 + 0.5;
  if (h < 1.2) {
    // Shallows glow turquoise, deep water turns ink blue.
    const depth = clamp01(-h / 42);
    return mix3([64, 196, 196], [16, 74, 128], depth);
  }
  if (h < 5) return mix3([238, 220, 168], [222, 198, 138], grain); // sand
  if (h > 300 && slope < 1.05) return mix3([240, 246, 252], [208, 222, 236], grain); // snow
  if (slope > 1.02) return mix3([146, 130, 112], [104, 94, 84], grain); // cliff rock
  if (h > 215) return mix3([116, 142, 92], [92, 120, 82], grain); // high moor
  const forest = fbm(x * 0.8, z * 0.8, 19) > -0.02;
  if (forest) return mix3([36, 104, 60], [60, 140, 76], grain); // pine forest
  const field = Math.sin(x * 0.004) * Math.cos(z * 0.0035) > 0.35;
  if (field && h < 90) return mix3([176, 194, 96], [206, 212, 116], grain); // meadow fields
  return mix3([84, 162, 82], [120, 190, 98], grain); // grass
}

export function mix3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// The twelve-gate rally course, weaving coast, volcano, harbour and home.
export const RING_COURSE = [
  { x: -260, y: 150, z: 420, radius: 30, label: "Field Gate" },
  { x: 620, y: 210, z: -260, radius: 30, label: "Pine Climb" },
  { x: 1650, y: 300, z: -1150, radius: 32, label: "Channel Run" },
  { x: 2750, y: 430, z: -2050, radius: 34, label: "Volcano Shoulder" },
  { x: 3550, y: 520, z: -2550, radius: 36, label: "Crater Crown" },
  { x: 4300, y: 330, z: -900, radius: 32, label: "East Descent" },
  { x: 3950, y: 200, z: 850, radius: 30, label: "Coral Approach" },
  { x: 2700, y: 170, z: 2100, radius: 30, label: "Lagoon Skim" },
  { x: 1300, y: 190, z: 2450, radius: 30, label: "Harbour Turn" },
  { x: 180, y: 160, z: 2280, radius: 28, label: "Finals Gate" },
  { x: -900, y: 230, z: 1500, radius: 30, label: "Lighthouse Loop" },
  { x: -260, y: 120, z: 2050, radius: 28, label: "Home Gate" },
];

export const CARGO_TARGETS = [
  { name: "Pine Isle clinic", x: -3350, z: -1500 },
  { name: "Coral Isle school", x: 3950, z: 1400 },
  { name: "Mist Isle ferry dock", x: -3300, z: 2650 },
  { name: "North Crown weather hut", x: 350, z: -4050 },
];

// Seeded scatter: same trees, houses and clouds on every load.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function scatterTrees(count) {
  const rand = seededRandom(20261221);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard < count * 30) {
    guard++;
    const island = ISLANDS[Math.floor(rand() * ISLANDS.length)];
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * island.radius * 0.92;
    const x = island.x + Math.cos(angle) * dist;
    const z = island.z + Math.sin(angle) * dist;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 235) continue;
    if (fbm(x * 0.8, z * 0.8, 19) < 0.02) continue; // keep to the forests
    trees.push({ x, z, y: h, size: 14 + rand() * 15, tone: rand() });
  }
  return trees;
}

export function scatterTown() {
  const rand = seededRandom(424242);
  const houses = [];
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 11; col++) {
      if (rand() < 0.18) continue;
      const x = 430 + col * 62 + (rand() - 0.5) * 22;
      const z = 1010 + row * 78 + (rand() - 0.5) * 26;
      const h = terrainHeight(x, z);
      if (h < 4) continue;
      houses.push({
        x, z, y: h,
        w: 22 + rand() * 20, d: 20 + rand() * 18,
        tall: 14 + rand() * 42,
        hue: rand(),
        roof: rand(),
      });
    }
  }
  // The harbour church spire and the striped lighthouse are landmarks.
  houses.push({ x: 760, z: 1240, y: terrainHeight(760, 1240), w: 30, d: 44, tall: 86, hue: 0.92, roof: 0.1, spire: true });
  return houses;
}

export const LIGHTHOUSE = { x: -1480, z: 1080 };
export const TURBINES = [
  { x: -820, z: -420 }, { x: -560, z: -700 }, { x: -300, z: -980 },
  { x: 240, z: -1180 }, { x: 560, z: -900 }, { x: 820, z: -560 },
].map((t) => ({ ...t, y: terrainHeight(t.x, t.z) }));

export function scatterClouds(count) {
  const rand = seededRandom(777001);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (rand() - 0.5) * 16000,
      y: 880 + rand() * 560,
      z: (rand() - 0.5) * 16000,
      size: 170 + rand() * 300,
      puffs: 4 + Math.floor(rand() * 4),
      seed: rand() * 100,
    });
  }
  return clouds;
}

export const BOATS = [
  { x: 1500, z: 1650, heading: 0.7, speed: 7, colour: "#e4572e" },
  { x: -1950, z: 1750, heading: 2.4, speed: 5, colour: "#f2c14e" },
  { x: 2400, z: -300, heading: -1.2, speed: 8, colour: "#2a9d8f" },
  { x: -900, z: -2600, heading: 1.9, speed: 6, colour: "#e9e4d8" },
  { x: 900, z: 3200, heading: -2.8, speed: 5, colour: "#4361ee" },
];

// Sun position and palette for a time of day (0 = dawn, 0.5 = noon, 1 = dusk).
// Keyframed warmth and elevation so golden hour and aurora dusk both read.
const DAY_KEYS = [
  { t: 0.00, warm: 0.82, elevation: 0.14 },
  { t: 0.18, warm: 0.22, elevation: 0.52 },
  { t: 0.46, warm: 0.00, elevation: 0.96 },
  { t: 0.70, warm: 0.42, elevation: 0.46 },
  { t: 0.86, warm: 0.86, elevation: 0.16 },
  { t: 1.00, warm: 1.00, elevation: 0.045 },
];

export function daylightAt(t) {
  let lo = DAY_KEYS[0];
  let hi = DAY_KEYS[DAY_KEYS.length - 1];
  for (let i = 0; i < DAY_KEYS.length - 1; i++) {
    if (t >= DAY_KEYS[i].t && t <= DAY_KEYS[i + 1].t) {
      lo = DAY_KEYS[i];
      hi = DAY_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, hi.t - lo.t);
  const mix = clamp01((t - lo.t) / span);
  const warm = lo.warm + (hi.warm - lo.warm) * mix;
  const elevation = lo.elevation + (hi.elevation - lo.elevation) * mix;
  const sunAngle = Math.PI * (0.06 + 0.88 * t); // east to west
  return {
    sunDir: {
      x: Math.cos(sunAngle),
      y: Math.max(0.06, elevation),
      z: -0.38,
    },
    skyTop: mix3([62, 140, 218], [36, 44, 104], warm),
    skyHorizon: mix3([198, 234, 250], [250, 132, 74], warm),
    fog: mix3([164, 210, 236], [232, 150, 106], warm),
    sunColour: mix3([255, 250, 230], [255, 138, 60], warm),
    ambient: 0.34 + 0.58 * elevation,
    warm,
    elevation,
  };
}
