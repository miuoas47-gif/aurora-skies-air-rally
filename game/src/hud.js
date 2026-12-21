// hud.js — the glass cockpit overlay: speed and altitude tapes, heading
// ribbon, pitch ladder, flight-path marker, target guidance arrow,
// mission panel, score and combo, archipelago minimap, warnings, score
// popups, and the title / pause / help / results screens.

import { knots, feet, headingDegrees } from "./physics.js";
import { ISLANDS, AIRFIELD, RING_COURSE, terrainHeight } from "./world.js";
import { objectiveText, distanceToTarget, formatClock, starRating, timeBonus } from "./missions.js";
import { roundRect } from "./aircraft.js";
import { CONTROL_HELP } from "./input.js";

const INK = "rgba(8,24,38,0.62)";
const PAPER = "#eaf6ff";
const GOLD = "#ffd166";
const TEAL = "#40e0d0";

function panel(ctx, x, y, w, h, radius) {
  ctx.fillStyle = INK;
  roundRect(ctx, x, y, w, h, radius || 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,220,255,0.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawHud(ctx, width, height, view) {
  const { state, mission, cameraMode, time } = view;
  if (cameraMode !== "cockpit") {
    drawSpeedTape(ctx, width, height, state);
    drawAltitudeTape(ctx, width, height, state);
  }
  drawHeadingRibbon(ctx, width, state);
  drawPitchLadder(ctx, width, height, state, cameraMode);
  drawTargetArrow(ctx, width, height, view);
  drawMissionPanel(ctx, width, mission, state);
  drawScorePanel(ctx, width, mission);
  drawMinimap(ctx, width, height, view);
  if (cameraMode !== "cockpit") drawStatusChips(ctx, width, height, state, time);
  drawWarnings(ctx, width, height, view);
  drawPopups(ctx, width, height, mission, time);
  if (view.helpOpen) drawHelpOverlay(ctx, width, height);
}

function drawSpeedTape(ctx, width, height, state) {
  const x = 26, y = height * 0.30, w = 94, h = height * 0.40;
  const speedKt = knots(state.speed);
  panel(ctx, x, y, w, h);
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.clip();
  ctx.textAlign = "right";
  for (let kt = Math.floor((speedKt - 55) / 10) * 10; kt <= speedKt + 55; kt += 10) {
    if (kt < 0) continue;
    const ty = y + h / 2 - (kt - speedKt) * 2.6;
    ctx.strokeStyle = kt < 48 ? "#ff6b5e" : kt < 68 ? GOLD : "rgba(220,240,255,0.8)";
    ctx.lineWidth = kt % 20 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w - (kt % 20 === 0 ? 26 : 15), ty);
    ctx.lineTo(x + w - 6, ty);
    ctx.stroke();
    if (kt % 20 === 0) {
      ctx.fillStyle = PAPER;
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.fillText(String(kt), x + w - 32, ty + 5);
    }
  }
  // Stall band.
  const stallY = y + h / 2 - (48 - speedKt) * 2.6;
  ctx.fillStyle = "rgba(255,59,48,0.30)";
  ctx.fillRect(x + w - 12, stallY, 6, y + h - stallY);
  ctx.restore();
  // Current value box.
  ctx.fillStyle = "#0a1c2c";
  roundRect(ctx, x - 4, y + h / 2 - 21, w + 14, 42, 9);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 27px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(speedKt)), x + w / 2 + 3, y + h / 2 + 10);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.fillText("KNOTS", x + w / 2, y - 9);
  // Throttle bar under the tape.
  const barY = y + h + 14;
  panel(ctx, x, barY, w, 34, 9);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x + 9, barY + 17, w - 18, 9, 4);
  ctx.fill();
  ctx.fillStyle = state.fuel > 0 ? "#ff7b39" : "#ff3b30";
  roundRect(ctx, x + 9, barY + 17, (w - 18) * state.throttle, 9, 4);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.font = "800 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("THROTTLE", x + 8, barY + 13);
  ctx.textAlign = "right";
  ctx.fillText(Math.round(state.throttle * 100) + "%", x + w - 9, barY + 13);
}

function drawAltitudeTape(ctx, width, height, state) {
  const w = 96, x = width - w - 26, y = height * 0.30, h = height * 0.40;
  const altFt = feet(state.y);
  const groundFt = feet(Math.max(terrainHeight(state.x, state.z), 0));
  panel(ctx, x, y, w, h);
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.clip();
  ctx.textAlign = "left";
  for (let ft = Math.floor((altFt - 620) / 100) * 100; ft <= altFt + 620; ft += 100) {
    if (ft < 0) continue;
    const ty = y + h / 2 - (ft - altFt) * 0.24;
    ctx.strokeStyle = "rgba(220,240,255,0.8)";
    ctx.lineWidth = ft % 500 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 6, ty);
    ctx.lineTo(x + (ft % 500 === 0 ? 30 : 19), ty);
    ctx.stroke();
    if (ft % 500 === 0) {
      ctx.fillStyle = PAPER;
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.fillText(String(ft), x + 36, ty + 5);
    }
  }
  // Ground band creeping up the tape.
  const groundY = y + h / 2 - (groundFt - altFt) * 0.24;
  if (groundY < y + h) {
    ctx.fillStyle = "rgba(146,104,58,0.55)";
    ctx.fillRect(x, Math.max(y, groundY), w, y + h - Math.max(y, groundY));
  }
  ctx.restore();
  ctx.fillStyle = "#0a1c2c";
  roundRect(ctx, x - 10, y + h / 2 - 21, w + 14, 42, 9);
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(altFt)), x + w / 2 - 3, y + h / 2 + 9);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.fillText("ALTITUDE FT", x + w / 2, y - 9);
  // Vertical speed readout under the tape.
  const vsFpm = Math.round(state.verticalSpeed * 196.85);
  panel(ctx, x, y + h + 14, w, 34, 9);
  ctx.fillStyle = PAPER;
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("VERT SPEED", x + 9, y + h + 28);
  ctx.fillStyle = vsFpm >= 0 ? "#2ee66b" : "#ffb35e";
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText((vsFpm >= 0 ? "▲" : "▼") + Math.abs(vsFpm), x + w - 8, y + h + 44);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.fillText("ft/min", x + w - 8, y + h + 28);
}

function drawHeadingRibbon(ctx, width, state) {
  const w = Math.min(452, width * 0.40);
  const x = width / 2 - w / 2, y = 18, h = 46;
  const heading = headingDegrees(state.heading);
  panel(ctx, x, y, w, h);
  ctx.save();
  roundRect(ctx, x, y, w, h, 12);
  ctx.clip();
  ctx.textAlign = "center";
  for (let deg = Math.floor((heading - 70) / 10) * 10; deg <= heading + 70; deg += 10) {
    const shown = ((deg % 360) + 360) % 360;
    const tx = width / 2 + (deg - heading) * 3.4;
    const cardinal = { 0: "N", 90: "E", 180: "S", 270: "W" }[shown];
    ctx.strokeStyle = "rgba(220,240,255,0.85)";
    ctx.lineWidth = cardinal ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 6);
    ctx.lineTo(tx, y + h - (cardinal ? 18 : 12));
    ctx.stroke();
    ctx.fillStyle = cardinal === "N" ? "#ff6b5e" : PAPER;
    ctx.font = cardinal ? "900 19px system-ui, sans-serif" : "700 13px system-ui, sans-serif";
    ctx.fillText(cardinal || String(shown / 10).padStart(2, "0"), tx, y + 21);
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(width / 2, y + h + 2);
  ctx.lineTo(width / 2 - 8, y + h + 14);
  ctx.lineTo(width / 2 + 8, y + h + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0a1c2c";
  roundRect(ctx, width / 2 - 42, y + h + 16, 84, 30, 8);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(heading)).padStart(3, "0") + "°", width / 2, y + h + 38);
}

function drawPitchLadder(ctx, width, height, state, cameraMode) {
  const cx = width / 2;
  const cy = height * (cameraMode === "cockpit" ? 0.40 : 0.44);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  const pitchPx = state.pitch * 300;
  ctx.strokeStyle = "rgba(180,255,190,0.85)";
  ctx.lineWidth = 2;
  for (const step of [-20, -10, 10, 20]) {
    const ly = pitchPx - (step * Math.PI / 180) * 300;
    if (Math.abs(ly) > height * 0.24) continue;
    const half = step > 0 ? 62 : 46;
    ctx.beginPath();
    ctx.moveTo(-half, ly);
    ctx.lineTo(-half * 0.45, ly);
    ctx.lineTo(-half * 0.45, ly + (step > 0 ? 7 : -7));
    ctx.moveTo(half, ly);
    ctx.lineTo(half * 0.45, ly);
    ctx.lineTo(half * 0.45, ly + (step > 0 ? 7 : -7));
    ctx.stroke();
    ctx.fillStyle = "rgba(180,255,190,0.9)";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(Math.abs(step)), -half - 8, ly + 4);
    ctx.textAlign = "left";
    ctx.fillText(String(Math.abs(step)), half + 8, ly + 4);
  }
  // Horizon line segments.
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-150, pitchPx);
  ctx.lineTo(-52, pitchPx);
  ctx.moveTo(52, pitchPx);
  ctx.lineTo(150, pitchPx);
  ctx.stroke();
  ctx.restore();
  // Flight-path marker: where the aeroplane is actually going.
  const fpmY = cy - Math.atan2(state.verticalSpeed, Math.max(12, state.speed)) * 300 + state.pitch * 0;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, fpmY, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 26, fpmY);
  ctx.lineTo(cx - 11, fpmY);
  ctx.moveTo(cx + 11, fpmY);
  ctx.lineTo(cx + 26, fpmY);
  ctx.moveTo(cx, fpmY - 11);
  ctx.lineTo(cx, fpmY - 20);
  ctx.stroke();
  // Bank pointer arc.
  ctx.strokeStyle = "rgba(220,240,255,0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
  ctx.stroke();
  for (const bankDeg of [-60, -45, -30, -15, 0, 15, 30, 45, 60]) {
    const a = -Math.PI / 2 + (bankDeg * Math.PI) / 180;
    const inner = bankDeg % 30 === 0 ? 106 : 112;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118);
    ctx.stroke();
  }
  const bankA = -Math.PI / 2 - state.roll;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(bankA) * 104, cy + Math.sin(bankA) * 104);
  ctx.lineTo(cx + Math.cos(bankA - 0.07) * 92, cy + Math.sin(bankA - 0.07) * 92);
  ctx.lineTo(cx + Math.cos(bankA + 0.07) * 92, cy + Math.sin(bankA + 0.07) * 92);
  ctx.closePath();
  ctx.fill();
}

function drawTargetArrow(ctx, width, height, view) {
  const { state, mission, targetScreen } = view;
  if (mission.id === "free") return;
  const dist = distanceToTarget(mission, state);
  const cx = width / 2, cy = height * 0.44;
  let angle;
  let onScreen = false;
  if (targetScreen) {
    angle = Math.atan2(targetScreen.y - cy, targetScreen.x - cx);
    onScreen = targetScreen.x > 70 && targetScreen.x < width - 70
      && targetScreen.y > 90 && targetScreen.y < height - 90;
  } else {
    const target = view.target;
    const bearing = Math.atan2(target.x - state.x, -(target.z - state.z));
    let rel = bearing - state.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    angle = rel - Math.PI / 2;
  }
  if (onScreen) {
    // Diamond bracket around the objective.
    const { x, y } = targetScreen;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.6;
    const r = 26;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#0a1c2c";
    roundRect(ctx, x - 44, y + r + 8, 88, 26, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(formatDistance(dist), x, y + r + 26);
  } else {
    const ax = cx + Math.cos(angle) * Math.min(width, height) * 0.30;
    const ay = cy + Math.sin(angle) * Math.min(width, height) * 0.30;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(15, 12);
    ctx.lineTo(0, 4);
    ctx.lineTo(-15, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#0a1c2c";
    roundRect(ctx, ax - 44, ay + 20, 88, 26, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(formatDistance(dist), ax, ay + 38);
  }
}

export function formatDistance(metres) {
  if (metres >= 1000) return (metres / 1000).toFixed(2) + " km";
  return Math.round(metres) + " m";
}

function drawMissionPanel(ctx, width, mission, state) {
  const w = 356, x = 26, y = 18;
  panel(ctx, x, y, w, 86);
  ctx.fillStyle = GOLD;
  ctx.font = "900 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(missionTitle(mission.id).toUpperCase(), x + 16, y + 24);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 17.5px system-ui, sans-serif";
  ctx.fillText(objectiveText(mission, state), x + 16, y + 50);
  // Progress pips for rings or cargo.
  const total = mission.id === "rally" ? RING_COURSE.length : mission.id === "cargo" ? 4 : 0;
  if (total > 0) {
    const done = mission.id === "rally" ? mission.ringsFlown : mission.cargoDelivered;
    for (let i = 0; i < total; i++) {
      ctx.fillStyle = i < done ? "#2ee66b" : i === done ? GOLD : "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.arc(x + 22 + i * 24, y + 70, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#9fd4e8";
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.fillText(state.airborne ? "Airborne — the archipelago is yours" : "W throttle · ↑ rotate at 55 kt", x + 16, y + 72);
  }
  void width;
}

function missionTitle(id) {
  return { rally: "Ring Rally", cargo: "Cargo Drops", landing: "Golden-Hour Landing", free: "Free Flight" }[id];
}

function drawScorePanel(ctx, width, mission) {
  const w = 250, x = width - w - 26, y = 18;
  panel(ctx, x, y, w, 86);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "900 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SCORE", x + 16, y + 24);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px system-ui, sans-serif";
  ctx.fillText(mission.score.toLocaleString("en-US"), x + 16, y + 58);
  ctx.textAlign = "right";
  ctx.fillStyle = GOLD;
  ctx.font = "900 20px system-ui, sans-serif";
  ctx.fillText("×" + mission.combo, x + w - 16, y + 32);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.fillText("COMBO", x + w - 16, y + 48);
  ctx.fillStyle = PAPER;
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.fillText("⏱ " + formatClock(mission.elapsed), x + w - 16, y + 74);
}

function drawMinimap(ctx, width, height, view) {
  const { state, mission } = view;
  const cockpit = view.cameraMode === "cockpit";
  const size = cockpit ? 148 : 182;
  const x = width - size - 26;
  const y = cockpit ? height * 0.70 - size - 42 : height - size - 26;
  panel(ctx, x - 8, y - 30, size + 16, size + 40, 14);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "900 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("AURORA ARCHIPELAGO", x, y - 10);
  ctx.save();
  roundRect(ctx, x, y, size, size, 10);
  ctx.clip();
  const seaGrad = ctx.createLinearGradient(x, y, x, y + size);
  seaGrad.addColorStop(0, "#1d6f9e");
  seaGrad.addColorStop(1, "#144e74");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(x, y, size, size);
  const scale = size / 11500;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 + wz * scale];
  // Islands as layered blobs.
  for (const island of ISLANDS) {
    const [ix, iy] = toMap(island.x, island.z);
    const r = island.radius * scale;
    ctx.fillStyle = "#e8d9a8";
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4d9a58";
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7a8a5c";
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.40, 0, Math.PI * 2);
    ctx.fill();
    if (island.peak > 330) {
      ctx.fillStyle = "#eef4f8";
      ctx.beginPath();
      ctx.arc(ix, iy, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ring course thread.
  if (mission.id === "rally") {
    ctx.strokeStyle = "rgba(255,209,102,0.65)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    RING_COURSE.forEach((ring, i) => {
      const [rx, ry] = toMap(ring.x, ring.z);
      if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    RING_COURSE.forEach((ring, i) => {
      const [rx, ry] = toMap(ring.x, ring.z);
      ctx.fillStyle = i < mission.ringIndex ? "#2ee66b" : i === mission.ringIndex ? GOLD : TEAL;
      ctx.beginPath();
      ctx.arc(rx, ry, i === mission.ringIndex ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Airfield strip.
  const [fx, fy] = toMap(AIRFIELD.centreX, AIRFIELD.centreZ);
  ctx.fillStyle = "#f4f7f9";
  ctx.fillRect(fx - 2, fy - 10, 4, 20);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Aurora Field", fx + 6, fy + 3);
  // The aeroplane, rotated to heading, with a heading wedge.
  const [px, py] = toMap(state.x, state.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.heading);
  ctx.fillStyle = "rgba(255,209,102,0.30)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-13, -30);
  ctx.lineTo(13, -30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#0a1c2c";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(8, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = "rgba(160,220,255,0.35)";
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, size, size, 10);
  ctx.stroke();
  // North marker.
  ctx.fillStyle = "#ff6b5e";
  ctx.font = "900 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", x + size - 14, y + 18);
}

function drawStatusChips(ctx, width, height, state, time) {
  const chips = [
    ["GEAR", state.gearDown ? "DOWN" : "UP", state.gearDown ? "#2ee66b" : "#9fd4e8"],
    ["FLAPS", String(state.flaps), state.flaps > 0 ? GOLD : "#9fd4e8"],
    ["FUEL", Math.round(state.fuel) + "%", state.fuel < 18 ? "#ff6b5e" : "#2ee66b"],
    ["HULL", Math.max(0, 100 - Math.round(state.damage)) + "%", state.damage > 35 ? "#ff6b5e" : "#2ee66b"],
    ["WIND", Math.round(Math.hypot(state.windX, state.windZ) * 1.94) + " kt", "#9fd4e8"],
    ["G", state.gForce.toFixed(1), state.gForce > 2.2 ? "#ff6b5e" : "#9fd4e8"],
  ];
  const chipW = 104;
  const totalW = chips.length * chipW + (chips.length - 1) * 8;
  let x = width / 2 - totalW / 2;
  const y = height - 58;
  for (const [label, value, colour] of chips) {
    panel(ctx, x, y, chipW, 40, 10);
    ctx.fillStyle = "#9fd4e8";
    ctx.font = "800 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 11, y + 16);
    ctx.fillStyle = colour;
    ctx.font = "900 17px system-ui, sans-serif";
    ctx.fillText(value, x + 11, y + 34);
    x += chipW + 8;
  }
  void time;
}

function drawWarnings(ctx, width, height, view) {
  const { state, time } = view;
  const warnings = [];
  if (state.stalled) warnings.push(["STALL — NOSE DOWN, ADD POWER", "#ff3b30"]);
  const agl = state.y - Math.max(terrainHeight(state.x, state.z), 0);
  if (state.airborne && agl < 55 && state.verticalSpeed < -6) {
    warnings.push(["TERRAIN — PULL UP", "#ff9f1c"]);
  }
  if (state.fuel <= 0) warnings.push(["ENGINE STARVED — GLIDE TO A FIELD", "#ff3b30"]);
  else if (state.fuel < 15) warnings.push(["LOW FUEL", "#ff9f1c"]);
  if (!state.gearDown && state.airborne && agl < 120 && state.verticalSpeed < -2) {
    warnings.push(["GEAR UP", GOLD]);
  }
  warnings.slice(0, 2).forEach(([text, colour], i) => {
    const blink = Math.sin(time * 8) > -0.35;
    const w = 430;
    const x = width / 2 - w / 2;
    const y = height * 0.205 + i * 46;
    ctx.fillStyle = blink ? "rgba(60,10,8,0.78)" : "rgba(60,10,8,0.45)";
    roundRect(ctx, x, y, w, 38, 10);
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.font = "900 18px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⚠ " + text, width / 2, y + 25);
  });
}

function drawPopups(ctx, width, height, mission, time) {
  mission.popups = mission.popups.filter((popup) => time - popup.born < 2.6);
  mission.popups.slice(-2).forEach((popup, i) => {
    const age = time - popup.born;
    const alpha = age < 0.18 ? age / 0.18 : age > 2.0 ? 1 - (age - 2.0) / 0.6 : 1;
    const rise = age * 26;
    const y = height * 0.335 - rise - i * 0;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.textAlign = "center";
    ctx.font = "900 40px system-ui, sans-serif";
    ctx.strokeStyle = "rgba(8,24,38,0.85)";
    ctx.lineWidth = 7;
    ctx.strokeText(popup.text, width / 2, y);
    ctx.fillStyle = GOLD;
    ctx.fillText(popup.text, width / 2, y);
    if (popup.sub) {
      ctx.font = "800 18px system-ui, sans-serif";
      ctx.strokeStyle = "rgba(8,24,38,0.85)";
      ctx.lineWidth = 5;
      ctx.strokeText(popup.sub, width / 2, y + 28);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(popup.sub, width / 2, y + 28);
    }
    ctx.restore();
  });
}

export function drawTitleScreen(ctx, width, height, view) {
  const { missions, selected, bestScores, time } = view;
  // Soft darkening at the edges so the menu reads over the live scene.
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(6,20,36,0.30)");
  shade.addColorStop(0.5, "rgba(6,20,36,0.05)");
  shade.addColorStop(1, "rgba(6,20,36,0.42)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = "center";
  ctx.font = "900 76px system-ui, sans-serif";
  ctx.strokeStyle = "rgba(8,32,52,0.55)";
  ctx.lineWidth = 10;
  ctx.strokeText("AURORA SKIES", width / 2, height * 0.155);
  const titleGrad = ctx.createLinearGradient(0, height * 0.07, 0, height * 0.17);
  titleGrad.addColorStop(0, "#ffffff");
  titleGrad.addColorStop(1, "#bfe6f7");
  ctx.fillStyle = titleGrad;
  ctx.fillText("AURORA SKIES", width / 2, height * 0.155);
  ctx.fillStyle = GOLD;
  ctx.font = "800 21px system-ui, sans-serif";
  ctx.fillText("A R C H I P E L A G O   A I R   R A L L Y", width / 2, height * 0.155 + 38);
  ctx.fillStyle = "rgba(234,246,255,0.92)";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("One little aeroplane, nine painted islands, and every landing graded.", width / 2, height * 0.155 + 66);

  const cardW = Math.min(300, width * 0.225);
  const cardH = 218;
  const gap = 18;
  const totalW = missions.length * cardW + (missions.length - 1) * gap;
  let x = width / 2 - totalW / 2;
  const y = height * 0.40;
  missions.forEach((mission, i) => {
    const isSelected = i === selected;
    const lift = isSelected ? Math.sin(time * 3) * 3 - 6 : 0;
    ctx.fillStyle = isSelected ? "rgba(10,38,58,0.88)" : "rgba(8,24,38,0.68)";
    roundRect(ctx, x, y + lift, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = isSelected ? GOLD : "rgba(160,220,255,0.4)";
    ctx.lineWidth = isSelected ? 3.2 : 1.6;
    ctx.stroke();
    ctx.fillStyle = isSelected ? GOLD : "#9fd4e8";
    ctx.font = "900 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("MISSION " + (i + 1), x + 18, y + lift + 30);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 25px system-ui, sans-serif";
    wrapText(ctx, mission.title, x + 18, y + lift + 62, cardW - 36, 28, 2);
    ctx.fillStyle = "rgba(220,240,255,0.92)";
    ctx.font = "500 14px system-ui, sans-serif";
    wrapText(ctx, mission.blurb, x + 18, y + lift + 116, cardW - 36, 19, 4);
    const best = bestScores[mission.id];
    ctx.fillStyle = best ? GOLD : "rgba(159,212,232,0.75)";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(best ? "BEST  " + best.toLocaleString("en-US") : "NOT FLOWN YET", x + 18, y + lift + cardH - 16);
    x += cardW + gap;
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 19px system-ui, sans-serif";
  const pulse = 0.72 + Math.sin(time * 4) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillText("← → choose mission · ENTER to fly", width / 2, y + cardH + 52);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(234,246,255,0.88)";
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillText("W/S throttle · ↑↓ pitch · ←→ bank · G gear · V flaps · C camera · H help · mouse hold steers", width / 2, y + cardH + 82);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawPauseScreen(ctx, width, height) {
  ctx.fillStyle = "rgba(6,18,30,0.55)";
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 240, height / 2 - 150, 480, 300, 18);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 42px system-ui, sans-serif";
  ctx.fillText("PAUSED", width / 2, height / 2 - 84);
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillStyle = PAPER;
  const lines = [
    "P / Esc — resume flying",
    "R — restart this sortie",
    "C — change camera",
    "T — change time of day",
    "H — controls help",
    "Q on this screen — back to the title",
  ];
  lines.forEach((line, i) => ctx.fillText(line, width / 2, height / 2 - 34 + i * 32));
}

export function drawHelpOverlay(ctx, width, height) {
  const w = 560, h = 120 + CONTROL_HELP.length * 30;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.fillStyle = "rgba(6,18,30,0.45)";
  ctx.fillRect(0, 0, width, height);
  panel(ctx, x, y, w, h, 18);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.fillText("FLYING THE SKY-7", width / 2, y + 48);
  ctx.fillStyle = "#9fd4e8";
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillText("Bank to turn, pitch trades speed for height, and the stall always warns first.", width / 2, y + 74);
  CONTROL_HELP.forEach(([key, action], i) => {
    const rowY = y + 112 + i * 30;
    ctx.textAlign = "right";
    ctx.fillStyle = GOLD;
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.fillText(key, x + 218, rowY);
    ctx.textAlign = "left";
    ctx.fillStyle = PAPER;
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.fillText(action, x + 238, rowY);
  });
}

export function drawResultsScreen(ctx, width, height, view) {
  const { mission, crashed } = view;
  ctx.fillStyle = "rgba(6,18,30,0.52)";
  ctx.fillRect(0, 0, width, height);
  const w = 620, h = 430;
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = crashed ? "#ff6b5e" : GOLD;
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.fillText(crashed ? "SORTIE ENDED EARLY" : "SORTIE COMPLETE", width / 2, y + 44);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText(crashed ? "The SKY-7 needs repairs" : missionTitle(mission.id), width / 2, y + 92);
  // Stars.
  const stars = crashed ? 0 : starRating(mission);
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, width / 2 + (i - 1) * 74, y + 142, 27, i < stars ? GOLD : "rgba(255,255,255,0.22)");
  }
  const bonus = crashed ? 0 : timeBonus(mission);
  const rows = [
    ["Flight score", mission.score.toLocaleString("en-US")],
    ["Time bonus", bonus.toLocaleString("en-US")],
    ["Best combo", "×" + mission.bestCombo],
    ["Sortie time", formatClock(mission.elapsed)],
  ];
  if (mission.id === "rally") rows.push(["Rings flown", mission.ringsFlown + " / " + RING_COURSE.length]);
  if (mission.id === "cargo") rows.push(["Crates delivered", mission.cargoDelivered + " / 4"]);
  if (mission.landingGrade) rows.push(["Touchdown", mission.landingGrade.grade]);
  rows.forEach(([label, value], i) => {
    const rowY = y + 196 + i * 34;
    ctx.textAlign = "left";
    ctx.fillStyle = "#9fd4e8";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText(label, x + 70, rowY);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 19px system-ui, sans-serif";
    ctx.fillText(value, x + w - 70, rowY);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.fillText("TOTAL  " + (mission.score + bonus).toLocaleString("en-US"), width / 2, y + h - 58);
  ctx.fillStyle = PAPER;
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillText("R fly again · ENTER title screen", width / 2, y + h - 26);
}

function drawStar(ctx, cx, cy, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
