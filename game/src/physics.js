// physics.js — the SKY-7 flight model: throttle, lift, stall, coordinated
// turns, wind gusts, fuel burn, gear and flap drag, ground handling,
// ditching, crash damage and landing grades. Arcade-honest: speed is
// energy, pitch trades it for height, and the stall always warns first.

import { terrainHeight, AIRFIELD } from "./world.js";

export const AIRCRAFT = {
  name: "SKY-7 Aurora",
  stallSpeed: 24, // m/s, clean
  cruiseSpeed: 58,
  maxSpeed: 96,
  maxThrottle: 1,
  fuelCapacity: 100,
  fuelBurnPerSecond: 0.16,
};

export function createAircraftState() {
  return {
    x: AIRFIELD.centreX, y: AIRFIELD.elevation + 1.6, z: AIRFIELD.centreZ + 430,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, verticalSpeed: 0,
    throttle: 0, rpm: 0.12,
    gearDown: true, flaps: 0, brakes: false,
    fuel: AIRCRAFT.fuelCapacity, damage: 0,
    airborne: false, stalled: false, onRunway: true,
    gForce: 1, windX: 0, windZ: 0,
    touchdown: null,
  };
}

export function headingVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: Math.sin(heading) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(heading) * cp,
  };
}

export function stallSpeedNow(state) {
  const flapHelp = 1 - state.flaps * 0.09;
  const loadFactor = 1 / Math.max(0.45, Math.cos(state.roll));
  return AIRCRAFT.stallSpeed * flapHelp * Math.sqrt(loadFactor);
}

// controls: { pitchInput, rollInput, yawInput, throttleInput } in -1..1
export function stepFlight(state, controls, dt, timeSeconds) {
  const stall = stallSpeedNow(state);
  state.stalled = state.airborne && state.speed < stall;
  const authority = Math.min(1, state.speed / 34) * (state.stalled ? 0.45 : 1);

  // Attitude answers the stick; roll settles back toward level hands-off.
  state.pitch += controls.pitchInput * 0.85 * authority * dt;
  state.pitch -= state.pitch * 0.22 * dt;
  state.pitch = clamp(state.pitch, -0.72, 0.62);
  state.roll += controls.rollInput * 2.1 * authority * dt;
  if (Math.abs(controls.rollInput) < 0.05) state.roll -= state.roll * 1.5 * dt;
  state.roll = clamp(state.roll, -1.25, 1.25);

  // Banked lift turns the nose; rudder adds a little direct yaw.
  const turnRate = (9.81 * Math.tan(state.roll)) / Math.max(18, state.speed);
  if (state.airborne) state.heading += (turnRate + controls.yawInput * 0.22 * authority) * dt;
  else state.heading += controls.yawInput * 0.5 * Math.min(1, state.speed / 12) * dt;
  state.gForce = 1 / Math.max(0.45, Math.cos(state.roll));

  // Engine, drag and gravity along the flight path.
  state.throttle = clamp(state.throttle + controls.throttleInput * 0.55 * dt, 0, 1);
  if (state.fuel <= 0) state.throttle = 0;
  state.fuel = Math.max(0, state.fuel - state.throttle * AIRCRAFT.fuelBurnPerSecond * dt);
  state.rpm += ((0.12 + state.throttle * 0.88) - state.rpm) * Math.min(1, dt * 2.4);
  const thrust = state.throttle * 13.5;
  const drag = 0.0016 * state.speed * state.speed
    + (state.gearDown ? 0.55 : 0)
    + state.flaps * 0.5
    + Math.abs(state.roll) * 0.8;
  const gravityAlongPath = -9.81 * Math.sin(state.pitch) * (state.airborne ? 1 : 0);
  state.speed = clamp(state.speed + (thrust - drag + gravityAlongPath) * dt, 0, 130);

  // Wind: a steady sea breeze plus slow gusts the pilot can feel.
  state.windX = 3.2 + Math.sin(timeSeconds * 0.23) * 1.6;
  state.windZ = -1.4 + Math.cos(timeSeconds * 0.17) * 1.2;

  const forward = headingVector(state.heading, state.airborne ? state.pitch : 0);
  const sinkWhenStalled = state.stalled ? -(stall - state.speed) * 0.55 : 0;
  state.verticalSpeed = forward.y * state.speed + sinkWhenStalled;
  state.x += (forward.x * state.speed + state.windX * (state.airborne ? 1 : 0.15)) * dt;
  state.z += (forward.z * state.speed + state.windZ * (state.airborne ? 1 : 0.15)) * dt;
  state.y += state.verticalSpeed * dt;

  // Ground contact: runway, grass, water and rock each answer differently.
  const ground = terrainHeight(state.x, state.z);
  const floorY = Math.max(ground, 0) + 1.6;
  state.onRunway = isOnRunway(state.x, state.z);
  if (state.y <= floorY) {
    const wasAirborne = state.airborne;
    const impactSink = state.verticalSpeed;
    state.y = floorY;
    if (wasAirborne) {
      state.touchdown = gradeTouchdown(state, impactSink, ground);
      if (state.touchdown.damage > 0) state.damage = Math.min(100, state.damage + state.touchdown.damage);
    }
    state.airborne = false;
    state.verticalSpeed = 0;
    state.pitch *= 0.6;
    state.roll *= 0.7;
    const rollingDrag = state.brakes ? 7.5 : state.onRunway ? 0.55 : 2.6;
    state.speed = Math.max(0, state.speed - rollingDrag * dt);
    // Rotate: enough speed and a pull lifts the SKY-7 off again.
    if (state.speed > stall * 1.12 && controls.pitchInput > 0.25) {
      state.airborne = true;
      state.y += 0.4;
      state.touchdown = null;
    }
  } else if (state.y > floorY + 2.5) {
    state.airborne = true;
  }
  return state;
}

export function isOnRunway(x, z) {
  return Math.abs(x - AIRFIELD.centreX) < AIRFIELD.runwayWidth / 2
    && Math.abs(z - AIRFIELD.centreZ) < AIRFIELD.runwayLength / 2;
}

// A landing is graded on sink rate, centreline, speed and configuration.
export function gradeTouchdown(state, sinkRate, groundHeight) {
  const centreline = Math.abs(state.x - AIRFIELD.centreX);
  const onStrip = isOnRunway(state.x, state.z);
  let grade;
  let damage = 0;
  if (groundHeight < 0.5) {
    grade = state.speed < 34 && sinkRate > -4 ? "Ditched safely" : "Ditched hard";
    damage = state.speed < 34 ? 18 : 55;
  } else if (!onStrip) {
    grade = sinkRate > -3.5 && state.speed < 42 ? "Field landing" : "Rough arrival";
    damage = sinkRate > -3.5 ? 8 : 38;
  } else if (!state.gearDown) {
    grade = "Belly landing";
    damage = 30;
  } else if (sinkRate > -1.6 && centreline < 9 && state.speed < 44) {
    grade = "Butter-smooth";
  } else if (sinkRate > -3.2 && centreline < 18) {
    grade = "Firm and tidy";
    damage = 2;
  } else if (sinkRate > -5.5) {
    grade = "Heavy thump";
    damage = 14;
  } else {
    grade = "Crash landing";
    damage = 48;
  }
  const score = Math.max(0, Math.round(
    1000 + sinkRate * 130 - centreline * 9 - Math.max(0, state.speed - 40) * 14 - damage * 9,
  ));
  return { grade, damage, score, sinkRate, centreline, onStrip };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function knots(speedMs) {
  return speedMs * 1.94384;
}

export function feet(metres) {
  return metres * 3.28084;
}

export function headingDegrees(headingRad) {
  const deg = (headingRad * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
