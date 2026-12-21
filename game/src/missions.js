// missions.js — four ways to fly the archipelago: the twelve-gate Ring
// Rally against the clock, Cargo Drops to island clinics, the Golden-Hour
// Landing graded on touchdown, and Free Flight. Score, combo multiplier,
// objective tracking and results all live here.

import { RING_COURSE, CARGO_TARGETS, AIRFIELD, terrainHeight } from "./world.js";
import { ringDirection } from "./render3d.js";

export const MISSIONS = [
  {
    id: "rally",
    title: "Ring Rally",
    blurb: "Thread all 12 golden gates around the archipelago. Clean centres build your combo; the clock is always running.",
    goal: "Fly through every ring, then land back at Aurora Field.",
  },
  {
    id: "cargo",
    title: "Cargo Drops",
    blurb: "Parachute medicine crates to four island clinics. Lead the target, mind the wind, and drop with Space.",
    goal: "Deliver 4 crates inside the golden circles.",
  },
  {
    id: "landing",
    title: "Golden-Hour Landing",
    blurb: "You are on final approach at sunset with a crosswind. Gear, flaps, PAPI lights — grease it onto runway 36.",
    goal: "Touch down gently on the centreline in the touchdown zone.",
  },
  {
    id: "free",
    title: "Free Flight",
    blurb: "No clock, no gates. Explore volcano, harbour and lighthouse; land anywhere the little SKY-7 fits.",
    goal: "Fly for the joy of it. Press R to restart, T for dusk.",
  },
];

export function createMissionState(missionId) {
  return {
    id: missionId,
    score: 0,
    combo: 1,
    bestCombo: 1,
    elapsed: 0,
    ringIndex: missionId === "rally" ? 0 : -1,
    ringsFlown: 0,
    cargoIndex: 0,
    cargoDelivered: 0,
    crate: null,
    finished: false,
    message: "",
    messageUntil: 0,
    popups: [],
    landingGrade: null,
  };
}

export function objectiveText(mission, state) {
  if (mission.finished) return "Sortie complete — press R to fly again";
  if (mission.id === "rally") {
    if (mission.ringIndex < RING_COURSE.length) {
      const ring = RING_COURSE[mission.ringIndex];
      return `Ring ${mission.ringIndex + 1}/${RING_COURSE.length} · ${ring.label}`;
    }
    return "All rings flown — land at Aurora Field";
  }
  if (mission.id === "cargo") {
    if (mission.cargoIndex < CARGO_TARGETS.length) {
      return `Deliver to ${CARGO_TARGETS[mission.cargoIndex].name} (${mission.cargoDelivered}/${CARGO_TARGETS.length})`;
    }
    return "All clinics supplied — land at Aurora Field";
  }
  if (mission.id === "landing") {
    return state.airborne ? "Final approach · runway 36 · PAPI lights" : "Roll out and stop on the strip";
  }
  return "Free flight over the Aurora archipelago";
}

export function targetPoint(mission) {
  if (mission.id === "rally" && mission.ringIndex < RING_COURSE.length) {
    const ring = RING_COURSE[mission.ringIndex];
    return { x: ring.x, y: ring.y, z: ring.z };
  }
  if (mission.id === "cargo" && mission.cargoIndex < CARGO_TARGETS.length) {
    const target = CARGO_TARGETS[mission.cargoIndex];
    return { x: target.x, y: terrainHeight(target.x, target.z) + 30, z: target.z };
  }
  return { x: AIRFIELD.centreX, y: AIRFIELD.elevation + 60, z: AIRFIELD.centreZ };
}

export function distanceToTarget(mission, state) {
  const target = targetPoint(mission);
  const dx = target.x - state.x;
  const dy = target.y - state.y;
  const dz = target.z - state.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// Ring pass test: the aeroplane crossed the ring plane inside its radius.
// Returns null, or { quality } where 1 is dead centre.
export function checkRingPass(mission, prev, state) {
  if (mission.id !== "rally" || mission.ringIndex >= RING_COURSE.length) return null;
  const ring = RING_COURSE[mission.ringIndex];
  const dir = ringDirection(mission.ringIndex);
  const sidePrev = (prev.x - ring.x) * dir.x + (prev.y - ring.y) * dir.y + (prev.z - ring.z) * dir.z;
  const sideNow = (state.x - ring.x) * dir.x + (state.y - ring.y) * dir.y + (state.z - ring.z) * dir.z;
  if (sidePrev === 0 || Math.sign(sidePrev) === Math.sign(sideNow)) return null;
  const t = sidePrev / (sidePrev - sideNow);
  const crossX = prev.x + (state.x - prev.x) * t;
  const crossY = prev.y + (state.y - prev.y) * t;
  const crossZ = prev.z + (state.z - prev.z) * t;
  const offset = Math.sqrt(
    (crossX - ring.x) ** 2 + (crossY - ring.y) ** 2 + (crossZ - ring.z) ** 2,
  );
  if (offset > ring.radius) return null;
  return { quality: 1 - offset / ring.radius, offset };
}

export function awardRing(mission, quality, time) {
  const centreBonus = Math.round(quality * 600);
  const points = (400 + centreBonus) * mission.combo;
  mission.score += points;
  mission.ringsFlown++;
  mission.ringIndex++;
  const label = quality > 0.82 ? "DEAD CENTRE" : quality > 0.55 ? "CLEAN GATE" : "THREADED IT";
  mission.popups.push({
    text: `${label}  +${points}`,
    sub: mission.combo > 1 ? `combo ×${mission.combo}` : "",
    born: time,
  });
  mission.combo = Math.min(8, mission.combo + 1);
  mission.bestCombo = Math.max(mission.bestCombo, mission.combo);
  return points;
}

export function breakCombo(mission, time, reason) {
  if (mission.combo > 1) {
    mission.popups.push({ text: reason || "COMBO LOST", sub: "", born: time });
  }
  mission.combo = 1;
}

export function dropCargo(mission, state) {
  if (mission.id !== "cargo" || mission.crate || mission.cargoIndex >= CARGO_TARGETS.length) {
    return null;
  }
  const target = CARGO_TARGETS[mission.cargoIndex];
  mission.crate = {
    x: state.x, y: state.y - 3, z: state.z,
    vx: Math.sin(state.heading) * state.speed * 0.82,
    vy: state.verticalSpeed,
    vz: -Math.cos(state.heading) * state.speed * 0.82,
    target,
    landed: false,
  };
  return mission.crate;
}

// Steps the falling crate; returns a result object on touchdown.
export function stepCargo(mission, dt, windX, windZ) {
  const crate = mission.crate;
  if (!crate || crate.landed) return null;
  crate.vy = Math.max(crate.vy - 9.81 * dt, -7.5); // parachute terminal sink
  crate.vx += (windX - crate.vx) * dt * 0.55;
  crate.vz += (windZ - crate.vz) * dt * 0.55;
  crate.x += crate.vx * dt;
  crate.y += crate.vy * dt;
  crate.z += crate.vz * dt;
  const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
  if (crate.y <= ground + 3) {
    crate.y = ground + 3;
    crate.landed = true;
    const dx = crate.x - crate.target.x;
    const dz = crate.z - crate.target.z;
    const miss = Math.sqrt(dx * dx + dz * dz);
    const inSea = terrainHeight(crate.x, crate.z) < 0.5;
    let points = 0;
    let verdict;
    if (inSea) verdict = "Splashed into the sea";
    else if (miss < 26) { verdict = "Bullseye delivery"; points = 1500; }
    else if (miss < 55) { verdict = "Inside the circle"; points = 1000; }
    else if (miss < 130) { verdict = "Close — a short walk"; points = 450; }
    else verdict = "Missed the clinic";
    points = Math.round(points * mission.combo);
    mission.score += points;
    if (points > 0) {
      mission.cargoDelivered++;
      mission.combo = Math.min(8, mission.combo + 1);
    } else {
      mission.combo = 1;
    }
    mission.cargoIndex++;
    const result = { verdict, points, miss, inSea };
    mission.crate = null;
    return result;
  }
  return null;
}

export function awardLanding(mission, touchdown, time) {
  mission.landingGrade = touchdown;
  mission.score += touchdown.score * mission.combo;
  mission.popups.push({
    text: `${touchdown.grade.toUpperCase()}  +${touchdown.score * mission.combo}`,
    sub: `sink ${Math.abs(touchdown.sinkRate).toFixed(1)} m/s · centreline ${touchdown.centreline.toFixed(0)} m`,
    born: time,
  });
}

export function missionComplete(mission, state) {
  if (mission.finished) return false;
  if (mission.id === "rally") {
    return mission.ringIndex >= RING_COURSE.length && !state.airborne && state.speed < 4;
  }
  if (mission.id === "cargo") {
    return mission.cargoIndex >= CARGO_TARGETS.length && !state.airborne && state.speed < 4;
  }
  if (mission.id === "landing") {
    return mission.landingGrade !== null && !state.airborne && state.speed < 4;
  }
  return false;
}

export function timeBonus(mission) {
  if (mission.id === "rally") return Math.max(0, Math.round(6000 - mission.elapsed * 14));
  if (mission.id === "cargo") return Math.max(0, Math.round(4000 - mission.elapsed * 8));
  return 0;
}

export function starRating(mission) {
  const total = mission.score + timeBonus(mission);
  if (mission.id === "rally") return total > 26000 ? 3 : total > 17000 ? 2 : total > 8000 ? 1 : 0;
  if (mission.id === "cargo") return total > 9000 ? 3 : total > 5500 ? 2 : total > 2500 ? 1 : 0;
  if (mission.id === "landing") return total > 1100 ? 3 : total > 750 ? 2 : total > 400 ? 1 : 0;
  return 0;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
