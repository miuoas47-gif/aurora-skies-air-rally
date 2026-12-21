// main.js — Aurora Skies game loop: title attract flight, four missions,
// chase / cockpit / wing / tower cameras, particles, sound hooks, and
// deterministic screenshot scenes (?shot=cover|cockpit|rings|dusk) that
// pose the real game for its cover art.

import {
  scatterTrees, scatterTown, scatterClouds, TURBINES, BOATS, AIRFIELD,
  RING_COURSE, terrainHeight,
} from "./world.js";
import { createAircraftState, stepFlight, headingVector, clamp } from "./physics.js";
import {
  makeCamera, project, drawSky, drawTerrain, drawAirfield, drawRings,
  drawProps, drawClouds, drawBirds, drawParticles, drawCargoCrate,
} from "./render3d.js";
import { drawChaseAircraft, drawCockpit, drawWingView } from "./aircraft.js";
import {
  drawHud, drawTitleScreen, drawPauseScreen, drawResultsScreen,
} from "./hud.js";
import {
  MISSIONS, createMissionState, checkRingPass, awardRing, breakCombo,
  dropCargo, stepCargo, awardLanding, missionComplete, targetPoint,
} from "./missions.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";

const canvas = document.getElementById("sky-canvas");
const ctx = canvas.getContext("2d");
const toast = document.getElementById("toast");
const loadingCard = document.getElementById("loading-card");
const input = createInput(canvas);
const audio = createAudio();

const world = {
  trees: scatterTrees(1500),
  town: scatterTown(),
  clouds: scatterClouds(95),
  turbines: TURBINES,
  boats: BOATS.map((boat) => ({ ...boat })),
};

const DAY_STOPS = [
  { t: 0.16, label: "Morning" },
  { t: 0.46, label: "Midday" },
  { t: 0.74, label: "Golden hour" },
  { t: 0.97, label: "Dusk — aurora watch" },
];

const game = {
  mode: "title", // title | flying | paused | results
  selectedMission: 0,
  mission: createMissionState("rally"),
  state: createAircraftState(),
  cameraMode: "chase",
  dayIndex: 0,
  dayT: DAY_STOPS[0].t,
  time: 0,
  particles: [],
  helpOpen: false,
  crashed: false,
  bestScores: {},
  toastUntil: 0,
  stallHornAt: 0,
  shot: null,
};

function showToast(text, seconds) {
  toast.textContent = text;
  toast.classList.add("show");
  game.toastUntil = game.time + (seconds || 2.6);
}

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function startMission(missionId) {
  game.mission = createMissionState(missionId);
  game.state = createAircraftState();
  game.particles = [];
  game.crashed = false;
  game.helpOpen = false;
  game.mode = "flying";
  if (missionId === "landing") {
    // Spawn on final approach at golden hour, gear and flaps ready.
    const s = game.state;
    s.x = AIRFIELD.centreX + 55;
    s.y = AIRFIELD.elevation + 215;
    s.z = AIRFIELD.centreZ + 2350;
    s.heading = -0.035;
    s.pitch = -0.045;
    s.speed = 36;
    s.throttle = 0.34;
    s.gearDown = true;
    s.flaps = 2;
    s.airborne = true;
    game.dayIndex = 2;
    game.dayT = DAY_STOPS[2].t;
    showToast("Final approach, runway 36 — two whites, two reds on the PAPI");
  } else if (missionId === "rally") {
    showToast("Ring Rally — full throttle (W), rotate at 55 kt, chase the gold gates");
  } else if (missionId === "cargo") {
    showToast("Cargo Drops — take off, then Space drops a crate over each clinic");
  } else {
    showToast("Free Flight — W for throttle, ↑ to climb away");
  }
  audio.start();
  audio.radioBeep();
}

function finishSortie(crashed) {
  game.crashed = crashed;
  game.mode = "results";
  const total = game.mission.score;
  if (!crashed && total > (game.bestScores[game.mission.id] || 0)) {
    game.bestScores[game.mission.id] = total;
  }
  if (crashed) audio.crash();
  else audio.fanfare();
}

function spawnParticles(x, y, z, count, colour, spread, life, size) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.3 + Math.random() * 0.7) * spread;
    game.particles.push({
      x, y, z,
      vx: Math.cos(angle) * speed,
      vy: (Math.random() - 0.35) * spread * 0.8,
      vz: Math.sin(angle) * speed,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      colour,
      size: size * (0.7 + Math.random() * 0.8),
    });
  }
}

function stepParticles(dt) {
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.vy -= 2.2 * dt;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

function handleFlightKeys() {
  const s = game.state;
  if (input.wasPressed("g")) {
    s.gearDown = !s.gearDown;
    showToast(s.gearDown ? "Gear down — three greens" : "Gear up");
    audio.radioBeep();
  }
  if (input.wasPressed("v")) {
    s.flaps = (s.flaps + 1) % 3;
    showToast("Flaps " + s.flaps);
  }
  if (input.wasPressed("c")) {
    const modes = ["chase", "cockpit", "wing", "tower"];
    game.cameraMode = modes[(modes.indexOf(game.cameraMode) + 1) % modes.length];
    showToast("Camera: " + game.cameraMode);
  }
  if (input.wasPressed("t")) {
    game.dayIndex = (game.dayIndex + 1) % DAY_STOPS.length;
    game.dayT = DAY_STOPS[game.dayIndex].t;
    showToast(DAY_STOPS[game.dayIndex].label);
  }
  if (input.wasPressed("f")) {
    showToast(input.toggleMouseFlight() ? "Mouse-flight on — steer with the mouse" : "Mouse-flight off");
  }
  if (input.wasPressed("h")) game.helpOpen = !game.helpOpen;
  if (input.wasPressed("m")) showToast(audio.toggleMute() ? "Sound muted" : "Sound on");
  if (input.wasPressed(" ")) {
    const crate = dropCargo(game.mission, s);
    if (crate) {
      audio.cargoWhistle();
      showToast("Crate away — watch the wind drift");
    } else if (game.mission.id === "cargo") {
      showToast(game.mission.crate ? "A crate is already falling" : "No crates left aboard");
    }
  }
  s.brakes = input.keys.has("b");
  if (input.wasPressed("p") || input.wasPressed("escape")) game.mode = "paused";
  if (input.wasPressed("r")) startMission(game.mission.id);
}

function stepGame(dt) {
  const s = game.state;
  const mission = game.mission;
  const prev = { x: s.x, y: s.y, z: s.z };
  const wasAirborne = s.airborne;
  const controls = input.flightControls();
  stepFlight(s, controls, dt, game.time);
  mission.elapsed += dt;

  // Ring gates.
  const pass = checkRingPass(mission, prev, s);
  if (pass) {
    const ring = RING_COURSE[mission.ringIndex];
    awardRing(mission, pass.quality, game.time);
    spawnParticles(ring.x, ring.y, ring.z, 42, "rgba(255,209,102,A)", 26, 1.5, 0.55);
    spawnParticles(s.x, s.y, s.z, 18, "rgba(64,224,208,A)", 12, 1.1, 0.4);
    audio.ringChime(mission.combo);
    if (mission.ringIndex >= RING_COURSE.length) {
      showToast("Every gate flown — bring her home to Aurora Field");
      audio.radioBeep();
    }
  }

  // Cargo crate under canopy.
  const cargoResult = stepCargo(mission, dt, s.windX, s.windZ);
  if (cargoResult) {
    mission.popups.push({
      text: cargoResult.verdict.toUpperCase() + (cargoResult.points ? "  +" + cargoResult.points : ""),
      sub: "missed by " + Math.round(cargoResult.miss) + " m",
      born: game.time,
    });
    audio.cargoLanded(cargoResult.points > 0);
    if (mission.cargoIndex >= 4) showToast("All clinics supplied — land at Aurora Field");
  }

  // Touchdown moment: smoke, thump, grade, combo at risk.
  if (wasAirborne && !s.airborne && s.touchdown) {
    const td = s.touchdown;
    spawnParticles(s.x, s.y, s.z, 26, "rgba(240,244,246,A)", 9, 1.3, 0.8);
    audio.touchdownThump(td.damage > 12);
    if (mission.id === "landing" || td.onStrip) awardLanding(mission, td, game.time);
    if (td.damage > 16) breakCombo(mission, game.time, "HARD ARRIVAL — COMBO LOST");
    showToast(td.grade + (td.damage > 0 ? ` · hull −${td.damage}%` : " · not a scratch"));
    if (s.damage >= 85) {
      spawnParticles(s.x, s.y + 2, s.z, 60, "rgba(255,140,60,A)", 20, 2.0, 0.9);
      finishSortie(true);
      return;
    }
  }

  // Exhaust, contrails and sea spray sell the speed.
  if (s.throttle > 0.55 && Math.random() < 0.55) {
    const back = headingVector(s.heading, s.pitch);
    game.particles.push({
      x: s.x - back.x * 7, y: s.y - 0.6, z: s.z - back.z * 7,
      vx: -back.x * 6, vy: 0.6, vz: -back.z * 6,
      life: 0.85, maxLife: 0.85, colour: "rgba(235,242,246,A)", size: 0.42,
    });
  }
  if (s.airborne && s.y > 620 && s.speed > 68) {
    for (const side of [-1, 1]) {
      game.particles.push({
        x: s.x + Math.cos(s.heading) * side * 8, y: s.y, z: s.z + Math.sin(s.heading) * side * 8,
        vx: 0, vy: -0.4, vz: 0,
        life: 2.6, maxLife: 2.6, colour: "rgba(255,255,255,A)", size: 0.6,
      });
    }
  }
  const agl = s.y - Math.max(terrainHeight(s.x, s.z), 0);
  if (s.airborne && agl < 14 && terrainHeight(s.x, s.z) < 0.5 && s.speed > 30) {
    spawnParticles(s.x, 1.5, s.z, 3, "rgba(220,248,255,A)", 7, 0.8, 0.5);
  }

  // Stall horn, once a second while stalled.
  if (s.stalled && game.time - game.stallHornAt > 1.0) {
    game.stallHornAt = game.time;
    audio.stallHorn(true);
  }
  audio.updateEngine(s.rpm, s.speed, s.airborne);

  // Boats keep their lanes.
  for (const boat of world.boats) {
    boat.x += Math.sin(boat.heading) * boat.speed * dt;
    boat.z -= Math.cos(boat.heading) * boat.speed * dt;
    if (Math.abs(boat.x) > 7000 || Math.abs(boat.z) > 7000) boat.heading += Math.PI;
  }

  if (missionComplete(mission, s)) finishSortie(false);
}

function cameraFor(width) {
  const s = game.state;
  if (game.mode === "title") {
    // Attract flight: a slow scenic orbit of the main island.
    const angle = game.time * 0.045;
    const px = Math.cos(angle) * 2400;
    const pz = Math.sin(angle) * 2400;
    const py = 430 + Math.sin(game.time * 0.13) * 60;
    s.x = px; s.y = py; s.z = pz;
    s.heading = Math.atan2(-Math.sin(angle), -Math.cos(angle)) + Math.PI;
    s.heading = Math.atan2(Math.cos(angle + Math.PI / 2), -Math.sin(angle + Math.PI / 2));
    s.pitch = -0.05;
    s.roll = -0.30;
    s.speed = 58;
    s.throttle = 0.72;
    s.gearDown = false;
    s.airborne = true;
  }
  const fwd = headingVector(s.heading, s.pitch);
  if (game.cameraMode === "cockpit" && game.mode !== "title") {
    return makeCamera(s.x + fwd.x * 2.2, s.y + 1.7, s.z + fwd.z * 2.2,
      s.heading, s.pitch, s.roll, width);
  }
  if (game.cameraMode === "wing" && game.mode !== "title") {
    const right = { x: Math.cos(s.heading), z: Math.sin(s.heading) };
    return makeCamera(s.x + right.x * 3.4, s.y + 1.9, s.z + right.z * 3.4,
      s.heading + 0.16, s.pitch - 0.05, s.roll * 0.9, width);
  }
  if (game.cameraMode === "tower" && game.mode !== "title") {
    const tx = AIRFIELD.centreX + 96, ty = AIRFIELD.elevation + 62, tz = AIRFIELD.centreZ + 168;
    const dx = s.x - tx, dy = s.y - ty, dz = s.z - tz;
    const heading = Math.atan2(dx, -dz);
    const pitch = Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));
    return makeCamera(tx, ty, tz, heading, pitch, 0, width);
  }
  // Chase: behind and above, lagging the bank so the world rolls gently.
  const back = 40;
  const up = 13.5;
  return makeCamera(
    s.x - fwd.x * back,
    s.y - fwd.y * back + up,
    s.z - fwd.z * back,
    s.heading,
    s.pitch - 0.085,
    s.roll * 0.58,
    width,
  );
}

function render() {
  const width = canvas.width;
  const height = canvas.height;
  const cam = cameraFor(width);
  const day = drawSky(ctx, width, height, cam, game.dayT, game.time);
  drawTerrain(ctx, width, height, cam, day, game.time);
  drawAirfield(ctx, width, height, cam, day, game.time, game.state);
  drawProps(ctx, width, height, cam, day, game.time, world);
  if (game.mission.id === "rally" || game.mode === "title") {
    drawRings(ctx, width, height, cam,
      game.mode === "title" ? 2 : game.mission.ringIndex, game.time, day);
  }
  drawCargoCrate(ctx, width, height, cam, game.mission.crate, game.time);
  drawClouds(ctx, width, height, cam, day, world.clouds, game.time);
  drawBirds(ctx, width, height, cam, game.time);
  drawParticles(ctx, width, height, cam, game.particles);

  // The aeroplane herself, per camera.
  if (game.cameraMode === "cockpit" && game.mode !== "title") {
    drawCockpit(ctx, width, height, game.state, game.time, { stall: game.state.stalled });
  } else if (game.cameraMode === "wing" && game.mode !== "title") {
    drawWingView(ctx, width, height, game.state, game.time);
  } else if (game.cameraMode === "tower" && game.mode !== "title") {
    const p = project(cam, width, height, game.state.x, game.state.y, game.state.z);
    if (p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(clamp(p.scale * 0.55, 0.12, 1.4), clamp(p.scale * 0.55, 0.12, 1.4));
      ctx.translate(-width / 2, -height * 0.66);
      drawChaseAircraft(ctx, width, height, game.state, game.time);
      ctx.restore();
    }
  } else if (game.mode === "title") {
    drawChaseAircraft(ctx, width, height, game.state, game.time, 0.66, 0.86);
  } else {
    drawChaseAircraft(ctx, width, height, game.state, game.time);
  }

  if (game.mode === "title") {
    drawTitleScreen(ctx, width, height, {
      missions: MISSIONS,
      selected: game.selectedMission,
      bestScores: game.bestScores,
      time: game.time,
    });
    return;
  }
  const target = targetPoint(game.mission);
  const targetScreen = project(cam, width, height, target.x, target.y, target.z);
  drawHud(ctx, width, height, {
    state: game.state,
    mission: game.mission,
    cameraMode: game.cameraMode,
    time: game.time,
    target,
    targetScreen,
    helpOpen: game.helpOpen,
  });
  if (game.mode === "paused") drawPauseScreen(ctx, width, height);
  if (game.mode === "results") {
    drawResultsScreen(ctx, width, height, { mission: game.mission, crashed: game.crashed });
  }
}

function handleMenuKeys() {
  if (game.mode === "title") {
    if (input.wasPressed("arrowleft") || input.wasPressed("a")) {
      game.selectedMission = (game.selectedMission + MISSIONS.length - 1) % MISSIONS.length;
    }
    if (input.wasPressed("arrowright") || input.wasPressed("d")) {
      game.selectedMission = (game.selectedMission + 1) % MISSIONS.length;
    }
    for (let i = 0; i < MISSIONS.length; i++) {
      if (input.wasPressed(String(i + 1))) game.selectedMission = i;
    }
    if (input.wasPressed("enter") || input.wasPressed(" ")) {
      startMission(MISSIONS[game.selectedMission].id);
    }
    if (input.wasPressed("t")) {
      game.dayIndex = (game.dayIndex + 1) % DAY_STOPS.length;
      game.dayT = DAY_STOPS[game.dayIndex].t;
    }
  } else if (game.mode === "paused") {
    if (input.wasPressed("p") || input.wasPressed("escape") || input.wasPressed("enter")) {
      game.mode = "flying";
    }
    if (input.wasPressed("r")) startMission(game.mission.id);
    if (input.wasPressed("q")) game.mode = "title";
    if (input.wasPressed("h")) game.helpOpen = !game.helpOpen;
  } else if (game.mode === "results") {
    if (input.wasPressed("r")) startMission(game.mission.id);
    if (input.wasPressed("enter") || input.wasPressed("escape")) game.mode = "title";
  }
}

canvas.addEventListener("pointerdown", () => {
  audio.start();
  if (game.mode === "title") {
    const quarter = Math.min(3, Math.floor(input.mouse.x * 0.5 + 0.5 > 1 ? 3 : (input.mouse.x + 1) / 2 * 4));
    game.selectedMission = quarter;
    startMission(MISSIONS[game.selectedMission].id);
  }
});

// Deterministic screenshot scenes: pose the real game, freeze the clock,
// and let the renderer draw exactly what a player would see.
function setupShotScene(name) {
  game.shot = name;
  game.mode = "flying";
  game.mission = createMissionState("rally");
  const s = game.state;
  const deg = Math.PI / 180;
  if (name === "cover") {
    // Banking over the lagoon toward the Harbour Turn gate, town and the
    // main island peak ahead, turquoise shallows below.
    Object.assign(s, {
      x: 1505, y: 262, z: 2742, heading: -46 * deg, pitch: 0.03, roll: -0.36,
      speed: 63, throttle: 0.8, rpm: 0.86, gearDown: false, flaps: 0,
      fuel: 82, damage: 0, airborne: true, verticalSpeed: 2.6, gForce: 1.45,
      windX: 3.4, windZ: -1.2,
    });
    game.mission.ringIndex = 8;
    game.mission.ringsFlown = 8;
    game.mission.score = 13400;
    game.mission.combo = 5;
    game.mission.elapsed = 178;
    game.cameraMode = "chase";
    game.dayT = 0.24;
    game.time = 41.3;
  } else if (name === "cockpit") {
    Object.assign(s, {
      x: AIRFIELD.centreX + 12, y: AIRFIELD.elevation + 86, z: AIRFIELD.centreZ + 1010,
      heading: -1.2 * deg, pitch: -0.055, roll: 0.04,
      speed: 35, throttle: 0.34, rpm: 0.44, gearDown: true, flaps: 2,
      fuel: 64, damage: 0, airborne: true, verticalSpeed: -2.4, gForce: 1.0,
      windX: 4.1, windZ: -0.8,
    });
    game.mission = createMissionState("landing");
    game.mission.elapsed = 74;
    game.cameraMode = "cockpit";
    game.dayT = 0.70;
    game.time = 52.7;
  } else if (name === "rings") {
    Object.assign(s, {
      x: 1170, y: 308, z: -840, heading: 52 * deg, pitch: 0.05, roll: 0.40,
      speed: 66, throttle: 0.88, rpm: 0.92, gearDown: false, flaps: 0,
      fuel: 71, damage: 0, airborne: true, verticalSpeed: 4.4, gForce: 1.7,
      windX: 3.0, windZ: -1.6,
    });
    game.mission.ringIndex = 2;
    game.mission.ringsFlown = 2;
    game.mission.score = 7200;
    game.mission.combo = 4;
    game.mission.elapsed = 94;
    game.mission.popups.push({ text: "CLEAN GATE  +1800", sub: "combo ×4 · Channel Run next", born: 63.6 });
    game.cameraMode = "chase";
    game.dayT = 0.40;
    game.time = 64.0;
    // A frozen burst of gate confetti around the aeroplane.
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      game.particles.push({
        x: s.x + Math.cos(a) * (16 + (i % 5) * 5),
        y: s.y + Math.sin(a * 1.7) * 13,
        z: s.z + Math.sin(a) * (16 + (i % 4) * 5),
        vx: 0, vy: 0, vz: 0, life: 1.4, maxLife: 1.5,
        colour: i % 3 ? "rgba(255,209,102,A)" : "rgba(64,224,208,A)",
        size: 0.5,
      });
    }
  } else if (name === "dusk") {
    Object.assign(s, {
      x: -430, y: 182, z: 2660, heading: 40 * deg, pitch: -0.02, roll: -0.24,
      speed: 43, throttle: 0.52, rpm: 0.60, gearDown: true, flaps: 1,
      fuel: 38, damage: 4, airborne: true, verticalSpeed: -1.1, gForce: 1.15,
      windX: 3.8, windZ: -1.0,
    });
    game.mission.ringIndex = 9;
    game.mission.ringsFlown = 9;
    game.mission.score = 18900;
    game.mission.combo = 6;
    game.mission.elapsed = 264;
    game.cameraMode = "chase";
    game.dayT = 0.97;
    game.time = 88.4;
  } else if (name === "title") {
    game.mode = "title";
    game.dayT = 0.22;
    game.time = 24.0;
  }
}

const shotName = new URLSearchParams(window.location.search).get("shot");
if (shotName) setupShotScene(shotName);

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!game.shot) {
    game.time += dt;
    if (game.time > game.toastUntil) toast.classList.remove("show");
    handleMenuKeys();
    if (game.mode === "flying") {
      handleFlightKeys();
      if (game.mode === "flying" && !game.helpOpen) {
        stepGame(dt / 2);
        stepGame(dt / 2);
      }
      stepParticles(dt);
    }
  }
  render();
  input.clearPressed();
  requestAnimationFrame(frame);
}

loadingCard.classList.add("gone");
setTimeout(() => loadingCard.remove(), 700);
requestAnimationFrame(frame);
