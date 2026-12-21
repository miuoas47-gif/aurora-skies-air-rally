// render3d.js — a small software 3D renderer on a 2D canvas: painted sky
// with sun and aurora, a shaded island heightfield with turquoise shallows,
// the airfield strip with PAPI lights, glowing rally rings, harbour town,
// pine forests, turbines, lighthouse, boats, clouds and particles.
// Painter's algorithm throughout; every colour is fogged toward the horizon.

import {
  terrainHeight, biomeColour, mix3, clamp01, AIRFIELD, LIGHTHOUSE,
  RING_COURSE, daylightAt,
} from "./world.js";

export function makeCamera(x, y, z, heading, pitch, roll, width) {
  const sh = Math.sin(heading), ch = Math.cos(heading);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const sr = Math.sin(roll), cr = Math.cos(roll);
  const fwd = { x: sh * cp, y: sp, z: -ch * cp };
  const right0 = { x: ch, y: 0, z: sh };
  const up0 = { x: -sh * sp, y: cp, z: ch * sp };
  const right = {
    x: right0.x * cr - up0.x * sr,
    y: right0.y * cr - up0.y * sr,
    z: right0.z * cr - up0.z * sr,
  };
  const up = {
    x: up0.x * cr + right0.x * sr,
    y: up0.y * cr + right0.y * sr,
    z: up0.z * cr + right0.z * sr,
  };
  return { x, y, z, heading, pitch, roll, fwd, right, up, focal: width * 0.74 };
}

export function project(cam, width, height, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 2.5) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: width / 2 + (cx / depth) * cam.focal,
    y: height / 2 - (cy / depth) * cam.focal,
    depth,
    scale: cam.focal / depth,
  };
}

export function depthOf(cam, x, y, z) {
  return (x - cam.x) * cam.fwd.x + (y - cam.y) * cam.fwd.y + (z - cam.z) * cam.fwd.z;
}

function rgb(c, alpha) {
  return alpha === undefined
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}

export function drawSky(ctx, width, height, cam, dayT, time) {
  const day = daylightAt(dayT);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, rgb(day.skyTop));
  grad.addColorStop(0.55, rgb(mix3(day.skyTop, day.skyHorizon, 0.62)));
  grad.addColorStop(0.78, rgb(day.skyHorizon));
  grad.addColorStop(1, rgb(mix3(day.skyHorizon, [38, 96, 140], 0.55)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Sea haze below the horizon so the terrain mesh edge never shows.
  const horizonY = height / 2 + Math.tan(cam.pitch) * cam.focal;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-cam.roll);
  const seaGrad = ctx.createLinearGradient(0, horizonY - height / 2, 0, height);
  seaGrad.addColorStop(0, rgb(day.skyHorizon));
  seaGrad.addColorStop(0.18, rgb(day.fog));
  seaGrad.addColorStop(0.38, rgb(mix3(day.fog, [44, 118, 168], 0.55)));
  seaGrad.addColorStop(1, rgb(mix3([24, 84, 132], day.fog, day.warm * 0.4)));
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-width, horizonY - height / 2, width * 2, height * 1.6);
  ctx.restore();

  // Sun disc with a warm halo, placed by projecting the sun direction.
  const sunPoint = project(cam, width, height,
    cam.x + day.sunDir.x * 9000, cam.y + day.sunDir.y * 9000, cam.z + day.sunDir.z * 9000);
  if (sunPoint) {
    const halo = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 4, sunPoint.x, sunPoint.y, 340);
    halo.addColorStop(0, rgb(day.sunColour, 0.95));
    halo.addColorStop(0.12, rgb(day.sunColour, 0.55));
    halo.addColorStop(1, rgb(day.sunColour, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(sunPoint.x - 340, sunPoint.y - 340, 680, 680);
    ctx.fillStyle = rgb(mix3(day.sunColour, [255, 255, 255], 0.55));
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aurora ribbons and early stars when the light fades — the namesake.
  if (dayT > 0.86) {
    const strength = clamp01((dayT - 0.86) / 0.14);
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 137.5) % width);
      const sy = ((i * 89.3) % (height * 0.42));
      ctx.fillStyle = `rgba(255,255,255,${strength * (0.35 + (i % 5) * 0.13)})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let px = -40; px <= width + 40; px += 24) {
        const wave = Math.sin(px * 0.004 + time * 0.35 + band * 1.7) * 34
          + Math.sin(px * 0.011 - time * 0.22) * 14;
        const py = 96 + band * 46 + wave + Math.tan(cam.pitch) * 120;
        if (px === -40) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      const colours = ["rgba(84,255,176,", "rgba(96,200,255,", "rgba(178,120,255,"];
      ctx.strokeStyle = colours[band] + (0.30 * strength) + ")";
      ctx.lineWidth = 26 - band * 6;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
  return day;
}

export function drawTerrain(ctx, width, height, cam, day, time) {
  const altitude = Math.max(0, cam.y);
  const cell = Math.min(190, Math.max(38, 36 + altitude * 0.15));
  const n = 64;
  const originX = Math.round(cam.x / cell) * cell - (n / 2) * cell;
  const originZ = Math.round(cam.z / cell) * cell - (n / 2) * cell;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      heights[j * (n + 1) + i] = terrainHeight(originX + i * cell, originZ + j * cell);
    }
  }
  const sun = day.sunDir;
  const sunLen = Math.sqrt(sun.x * sun.x + sun.y * sun.y + sun.z * sun.z);
  const quads = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = originX + i * cell, z0 = originZ + j * cell;
      const h00 = heights[j * (n + 1) + i];
      const h10 = heights[j * (n + 1) + i + 1];
      const h01 = heights[(j + 1) * (n + 1) + i];
      const h11 = heights[(j + 1) * (n + 1) + i + 1];
      const cx = x0 + cell / 2, cz = z0 + cell / 2;
      const chAvg = (h00 + h10 + h01 + h11) / 4;
      const depth = depthOf(cam, cx, Math.max(chAvg, 0), cz);
      if (depth < -cell * 1.4) continue;
      quads.push({ i, j, x0, z0, h00, h10, h01, h11, cx, cz, chAvg, depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const p00 = project(cam, width, height, q.x0, Math.max(q.h00, 0), q.z0);
    const p10 = project(cam, width, height, q.x0 + cell, Math.max(q.h10, 0), q.z0);
    const p11 = project(cam, width, height, q.x0 + cell, Math.max(q.h11, 0), q.z0 + cell);
    const p01 = project(cam, width, height, q.x0, Math.max(q.h01, 0), q.z0 + cell);
    if (!p00 || !p10 || !p11 || !p01) continue;
    if (p00.x < -260 && p10.x < -260 && p11.x < -260 && p01.x < -260) continue;
    if (p00.x > width + 260 && p10.x > width + 260 && p11.x > width + 260 && p01.x > width + 260) continue;
    const dhdx = ((q.h10 + q.h11) - (q.h00 + q.h01)) / (2 * cell);
    const dhdz = ((q.h01 + q.h11) - (q.h00 + q.h10)) / (2 * cell);
    const slope = Math.min(1.4, Math.sqrt(dhdx * dhdx + dhdz * dhdz));
    let colour = biomeColour(q.cx, q.cz, q.chAvg, slope);
    // Sun shading from the quad normal.
    const nx = -dhdx, ny = 1, nz = -dhdz;
    const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const diffuse = Math.max(0, (nx * sun.x + ny * sun.y + nz * sun.z) / (nLen * sunLen));
    let shade = day.ambient + diffuse * (1.05 - day.ambient);
    if (q.chAvg < 1.2) {
      // Sun glitter path on the water.
      const glint = Math.sin(q.cx * 0.045 + time * 1.7) * Math.cos(q.cz * 0.05 - time * 1.3);
      if (glint > 0.86) shade += 0.35;
      shade = Math.max(shade, 0.62);
    }
    colour = [colour[0] * shade, colour[1] * shade, colour[2] * shade];
    const fogT = clamp01((q.depth - 1300) / 7600);
    colour = mix3(colour, day.fog, fogT * fogT * 0.80);
    ctx.fillStyle = rgb(colour);
    ctx.beginPath();
    ctx.moveTo(p00.x, p00.y);
    ctx.lineTo(p10.x, p10.y);
    ctx.lineTo(p11.x, p11.y);
    ctx.lineTo(p01.x, p01.y);
    ctx.closePath();
    ctx.fill();
    // Hairline stroke in the same colour hides seams between quads.
    ctx.strokeStyle = rgb(colour);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function groundQuad(ctx, width, height, cam, corners, fill) {
  const pts = corners.map(([x, y, z]) => project(cam, width, height, x, y, z));
  if (pts.some((p) => !p)) return false;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
  return true;
}

export function drawAirfield(ctx, width, height, cam, day, time, plane) {
  const cx = AIRFIELD.centreX, cz = AIRFIELD.centreZ;
  const hw = AIRFIELD.runwayWidth / 2, hl = AIRFIELD.runwayLength / 2;
  const y = AIRFIELD.elevation + 0.35;
  // Apron and taxiway.
  groundQuad(ctx, width, height, cam, [
    [cx + hw, y - 0.1, cz - 120], [cx + hw + 150, y - 0.1, cz - 120],
    [cx + hw + 150, y - 0.1, cz + 190], [cx + hw, y - 0.1, cz + 190],
  ], "#8d9299");
  // Asphalt strip with a lighter worn centre.
  groundQuad(ctx, width, height, cam, [
    [cx - hw, y, cz - hl], [cx + hw, y, cz - hl],
    [cx + hw, y, cz + hl], [cx - hw, y, cz + hl],
  ], "#3c4148");
  groundQuad(ctx, width, height, cam, [
    [cx - hw * 0.55, y + 0.05, cz - hl], [cx + hw * 0.55, y + 0.05, cz - hl],
    [cx + hw * 0.55, y + 0.05, cz + hl], [cx - hw * 0.55, y + 0.05, cz + hl],
  ], "#474d56");
  // Edge lines, centreline dashes, threshold piano keys, touchdown marks.
  for (const side of [-1, 1]) {
    groundQuad(ctx, width, height, cam, [
      [cx + side * (hw - 1.6), y + 0.1, cz - hl], [cx + side * hw, y + 0.1, cz - hl],
      [cx + side * hw, y + 0.1, cz + hl], [cx + side * (hw - 1.6), y + 0.1, cz + hl],
    ], "#e8eef2");
  }
  for (let z = cz - hl + 60; z < cz + hl - 40; z += 62) {
    groundQuad(ctx, width, height, cam, [
      [cx - 1.1, y + 0.12, z], [cx + 1.1, y + 0.12, z],
      [cx + 1.1, y + 0.12, z + 34], [cx - 1.1, y + 0.12, z + 34],
    ], "#f4f7f9");
  }
  for (const endSign of [-1, 1]) {
    const zEdge = cz + endSign * (hl - 26);
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      groundQuad(ctx, width, height, cam, [
        [cx + k * 6 - 1.8, y + 0.12, zEdge], [cx + k * 6 + 1.8, y + 0.12, zEdge],
        [cx + k * 6 + 1.8, y + 0.12, zEdge - endSign * 34], [cx + k * 6 - 1.8, y + 0.12, zEdge - endSign * 34],
      ], "#f4f7f9");
    }
  }
  // Runway numbers, painted flat and read on approach.
  for (const [label, zPos, flip] of [["36", cz + hl - 105, 1], ["18", cz - hl + 105, -1]]) {
    const p = project(cam, width, height, cx, y + 0.2, zPos);
    if (p && p.depth < 2600) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, 0.42 * flip);
      ctx.fillStyle = "rgba(244,247,249,0.92)";
      ctx.font = `800 ${Math.max(9, 30 * p.scale)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }
  // Edge lights and approach sequenced flashers (the rabbit) at dusk.
  const lampGlow = 0.35 + day.warm * 0.65;
  for (let z = cz - hl; z <= cz + hl; z += 82) {
    for (const side of [-1, 1]) {
      const p = project(cam, width, height, cx + side * (hw + 3), y + 1, z);
      if (!p || p.depth > 4200) continue;
      ctx.fillStyle = `rgba(255,214,120,${lampGlow})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, 1.5 * p.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 1; i <= 7; i++) {
    const p = project(cam, width, height, cx, y + 1, cz + hl + i * 58);
    if (!p || p.depth > 4200) continue;
    const flash = ((time * 2.2 - i * 0.32) % 1 + 1) % 1 < 0.18;
    ctx.fillStyle = flash ? "rgba(255,255,255,0.98)" : `rgba(255,190,90,${0.45 + day.warm * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.6, (flash ? 2.6 : 1.7) * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  // PAPI: four lamps beside the touchdown zone, white above glide, red below.
  const glide = plane ? (plane.y - AIRFIELD.elevation) / Math.max(60, (cz + hl) - plane.z + 300) : 0.055;
  for (let i = 0; i < 4; i++) {
    const p = project(cam, width, height, cx - hw - 14 - i * 7, y + 1.4, cz + hl - 300);
    if (!p || p.depth > 4200) continue;
    const white = glide > 0.028 + i * 0.016;
    ctx.fillStyle = white ? "#ffffff" : "#ff3b30";
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, 2.1 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  drawHangarAndTower(ctx, width, height, cam, day, time);
}

function boxFaces(ctx, width, height, cam, x, y, z, w, d, tall, colours) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const faces = [
    { pts: [[x0, y + tall, z0], [x1, y + tall, z0], [x1, y + tall, z1], [x0, y + tall, z1]], fill: colours.top },
    { pts: [[x0, y, z1], [x1, y, z1], [x1, y + tall, z1], [x0, y + tall, z1]], fill: colours.south },
    { pts: [[x1, y, z0], [x1, y, z1], [x1, y + tall, z1], [x1, y + tall, z0]], fill: colours.east },
    { pts: [[x0, y, z0], [x0, y, z1], [x0, y + tall, z1], [x0, y + tall, z0]], fill: colours.west },
    { pts: [[x0, y, z0], [x1, y, z0], [x1, y + tall, z0], [x0, y + tall, z0]], fill: colours.north },
  ];
  const drawn = faces
    .map((face) => ({
      ...face,
      depth: depthOf(cam, x, y + tall / 2, z),
      screen: face.pts.map(([px, py, pz]) => project(cam, width, height, px, py, pz)),
    }))
    .filter((face) => face.screen.every(Boolean));
  // Draw far faces first using each face centre depth.
  drawn.sort((a, b) => {
    const da = depthOf(cam, ...centreOf(a.pts));
    const db = depthOf(cam, ...centreOf(b.pts));
    return db - da;
  });
  for (const face of drawn) {
    ctx.fillStyle = face.fill;
    ctx.beginPath();
    ctx.moveTo(face.screen[0].x, face.screen[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(face.screen[i].x, face.screen[i].y);
    ctx.closePath();
    ctx.fill();
  }
  return drawn.length > 0;
}

function centreOf(pts) {
  return [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
    pts.reduce((s, p) => s + p[2], 0) / pts.length,
  ];
}

function drawHangarAndTower(ctx, width, height, cam, day, time) {
  const cx = AIRFIELD.centreX, cz = AIRFIELD.centreZ;
  const y = AIRFIELD.elevation;
  // Two hangars with teal roofs.
  boxFaces(ctx, width, height, cam, cx + 130, y, cz + 60, 86, 64, 26, {
    top: "#1f7a8c", south: "#dfe7ea", east: "#c3d0d6", west: "#eef3f5", north: "#b7c6cd",
  });
  boxFaces(ctx, width, height, cam, cx + 128, y, cz - 70, 70, 54, 22, {
    top: "#e4572e", south: "#e8e2d4", east: "#cfc6b2", west: "#f4efe2", north: "#bfb49c",
  });
  // Control tower with a lit glass cab and a blinking beacon.
  boxFaces(ctx, width, height, cam, cx + 96, y, cz + 168, 20, 20, 52, {
    top: "#5b6b76", south: "#eef3f5", east: "#c9d6dc", west: "#ffffff", north: "#b7c6cd",
  });
  boxFaces(ctx, width, height, cam, cx + 96, y + 52, cz + 168, 30, 30, 13, {
    top: "#24313c", south: day.warm > 0.3 ? "#ffd98a" : "#9fd4e8",
    east: day.warm > 0.3 ? "#f2c14e" : "#7fb8d4", west: "#bfe6f4", north: "#6fa8c4",
  });
  const beacon = project(cam, width, height, cx + 96, y + 70, cz + 168);
  if (beacon && beacon.depth < 5000) {
    const on = Math.sin(time * 3.4) > 0.25;
    ctx.fillStyle = on ? "rgba(80,255,170,0.95)" : "rgba(80,255,170,0.18)";
    ctx.beginPath();
    ctx.arc(beacon.x, beacon.y, Math.max(2, 2.2 * beacon.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  // Windsock swinging with the sea breeze.
  const sockBase = project(cam, width, height, cx - 70, y, cz + 300);
  const sockTop = project(cam, width, height, cx - 70, y + 13, cz + 300);
  if (sockBase && sockTop && sockBase.depth < 3000) {
    ctx.strokeStyle = "#e8eef2";
    ctx.lineWidth = Math.max(1, 0.5 * sockBase.scale);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockTop.x, sockTop.y);
    ctx.stroke();
    const sway = Math.sin(time * 2.1) * 0.22;
    const tip = project(cam, width, height,
      cx - 70 + Math.cos(sway) * 11, y + 12.2, cz + 300 + Math.sin(sway) * 11);
    if (tip) {
      ctx.strokeStyle = "#ff7b39";
      ctx.lineWidth = Math.max(2, 1.5 * sockBase.scale);
      ctx.beginPath();
      ctx.moveTo(sockTop.x, sockTop.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }
}

export function ringDirection(index) {
  const ring = RING_COURSE[index];
  const prev = RING_COURSE[Math.max(0, index - 1)];
  const next = RING_COURSE[Math.min(RING_COURSE.length - 1, index + 1)];
  let dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
  if (index === 0) { dx = ring.x - AIRFIELD.centreX; dy = 0; dz = ring.z - (AIRFIELD.centreZ + 430); }
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return { x: dx / len, y: dy / len, z: dz / len };
}

export function drawRings(ctx, width, height, cam, nextIndex, time, day) {
  const order = RING_COURSE.map((ring, index) => ({
    ring, index, depth: depthOf(cam, ring.x, ring.y, ring.z),
  })).sort((a, b) => b.depth - a.depth);
  for (const { ring, index, depth } of order) {
    if (depth < 6 || depth > 9000) continue;
    const dir = ringDirection(index);
    // Two axes spanning the ring plane.
    let ax = { x: -dir.z, y: 0, z: dir.x };
    const aLen = Math.sqrt(ax.x * ax.x + ax.z * ax.z) || 1;
    ax = { x: ax.x / aLen, y: 0, z: ax.z / aLen };
    const ay = {
      x: dir.y * ax.z - dir.z * ax.y,
      y: dir.z * ax.x - dir.x * ax.z,
      z: dir.x * ax.y - dir.y * ax.x,
    };
    const isNext = index === nextIndex;
    const done = index < nextIndex;
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    const radius = ring.radius * pulse;
    // Beacon column of light under the next gate.
    if (isNext) {
      const top = project(cam, width, height, ring.x, ring.y + 260, ring.z);
      const bottom = project(cam, width, height, ring.x, Math.max(0, ring.y - 260), ring.z);
      const centre = project(cam, width, height, ring.x, ring.y, ring.z);
      if (top && bottom && centre) {
        const wBeam = Math.max(3, radius * 0.32 * centre.scale);
        const beam = ctx.createLinearGradient(0, top.y, 0, bottom.y);
        beam.addColorStop(0, "rgba(255,209,102,0)");
        beam.addColorStop(0.5, "rgba(255,209,102,0.30)");
        beam.addColorStop(1, "rgba(255,209,102,0.02)");
        ctx.fillStyle = beam;
        ctx.fillRect(centre.x - wBeam, top.y, wBeam * 2, bottom.y - top.y);
      }
    }
    const points = [];
    let visible = true;
    for (let s = 0; s <= 40; s++) {
      const a = (s / 40) * Math.PI * 2;
      const px = ring.x + (ax.x * Math.cos(a) + ay.x * Math.sin(a)) * radius;
      const py = ring.y + (ax.y * Math.cos(a) + ay.y * Math.sin(a)) * radius;
      const pz = ring.z + (ax.z * Math.cos(a) + ay.z * Math.sin(a)) * radius;
      const p = project(cam, width, height, px, py, pz);
      if (!p) { visible = false; break; }
      points.push(p);
    }
    if (!visible) continue;
    const centre = project(cam, width, height, ring.x, ring.y, ring.z);
    const fogT = clamp01((depth - 1400) / 7000);
    const alpha = (done ? 0.34 : 0.96) * (1 - fogT * 0.75);
    const colour = done ? "92,230,160" : isNext ? "255,196,64" : "64,224,208";
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(${colour},${alpha * 0.30})`;
    ctx.lineWidth = Math.max(3, radius * 0.30 * (centre ? centre.scale : 0.1));
    tracePoints(ctx, points);
    ctx.strokeStyle = `rgba(${colour},${alpha})`;
    ctx.lineWidth = Math.max(2, radius * 0.13 * (centre ? centre.scale : 0.1));
    tracePoints(ctx, points);
    ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.85})`;
    ctx.lineWidth = Math.max(1, radius * 0.045 * (centre ? centre.scale : 0.1));
    tracePoints(ctx, points);
    // Chevrons on the next gate point the way through.
    if (isNext && centre && depth < 2600) {
      ctx.fillStyle = `rgba(255,220,130,${0.9 - fogT * 0.5})`;
      ctx.font = `800 ${Math.max(13, 17 * centre.scale)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(`${index + 1}`, centre.x, centre.y - radius * centre.scale - 12);
      ctx.font = `600 ${Math.max(10, 10.5 * centre.scale)}px system-ui, sans-serif`;
      ctx.fillStyle = "rgba(255,244,214,0.92)";
      ctx.fillText(ring.label.toUpperCase(), centre.x, centre.y + radius * centre.scale + 20);
    }
  }
}

function tracePoints(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.stroke();
}

export function drawProps(ctx, width, height, cam, day, time, world) {
  const items = [];
  for (const tree of world.trees) {
    const depth = depthOf(cam, tree.x, tree.y, tree.z);
    if (depth > 30 && depth < 4300) items.push({ kind: "tree", depth, tree });
  }
  for (const house of world.town) {
    const depth = depthOf(cam, house.x, house.y, house.z);
    if (depth > 20 && depth < 6500) items.push({ kind: "house", depth, house });
  }
  for (const turbine of world.turbines) {
    const depth = depthOf(cam, turbine.x, turbine.y, turbine.z);
    if (depth > 20 && depth < 8000) items.push({ kind: "turbine", depth, turbine });
  }
  for (const boat of world.boats) {
    const depth = depthOf(cam, boat.x, 0, boat.z);
    if (depth > 20 && depth < 8000) items.push({ kind: "boat", depth, boat });
  }
  const lhDepth = depthOf(cam, LIGHTHOUSE.x, 40, LIGHTHOUSE.z);
  if (lhDepth > 20 && lhDepth < 9000) items.push({ kind: "lighthouse", depth: lhDepth });
  items.sort((a, b) => b.depth - a.depth);
  let treesDrawn = 0;
  for (const item of items) {
    if (item.kind === "tree") {
      if (treesDrawn > 850) continue;
      treesDrawn++;
      drawTree(ctx, width, height, cam, item.tree, day);
    } else if (item.kind === "house") drawHouse(ctx, width, height, cam, item.house, day);
    else if (item.kind === "turbine") drawTurbine(ctx, width, height, cam, item.turbine, time, day);
    else if (item.kind === "boat") drawBoat(ctx, width, height, cam, item.boat, time);
    else if (item.kind === "lighthouse") drawLighthouse(ctx, width, height, cam, day, time);
  }
}

function drawTree(ctx, width, height, cam, tree, day) {
  const base = project(cam, width, height, tree.x, tree.y, tree.z);
  const top = project(cam, width, height, tree.x, tree.y + tree.size, tree.z);
  if (!base || !top) return;
  const w = Math.max(1.2, tree.size * 0.34 * base.scale);
  const shade = 0.55 + day.ambient * 0.5;
  const green = mix3([24, 82, 46], [58, 138, 72], tree.tone);
  ctx.fillStyle = rgb([green[0] * shade, green[1] * shade, green[2] * shade]);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(base.x - w, base.y);
  ctx.lineTo(base.x + w, base.y);
  ctx.closePath();
  ctx.fill();
  const midY = top.y + (base.y - top.y) * 0.45;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y + (base.y - top.y) * 0.3);
  ctx.lineTo(base.x - w * 0.72, midY + (base.y - top.y) * 0.2);
  ctx.lineTo(base.x + w * 0.72, midY + (base.y - top.y) * 0.2);
  ctx.closePath();
  ctx.fill();
}

const HOUSE_WALLS = ["#f6ead8", "#f2c9a4", "#d9e6ec", "#f4d7d7", "#e6efdc", "#f7e3b0"];
const HOUSE_ROOFS = ["#c8553d", "#8c4a32", "#38618c", "#5b7553", "#a85751"];

function drawHouse(ctx, width, height, cam, house, day) {
  const wall = HOUSE_WALLS[Math.floor(house.hue * HOUSE_WALLS.length) % HOUSE_WALLS.length];
  const roof = HOUSE_ROOFS[Math.floor(house.roof * HOUSE_ROOFS.length) % HOUSE_ROOFS.length];
  boxFaces(ctx, width, height, cam, house.x, house.y, house.z, house.w, house.d, house.tall, {
    top: roof, south: wall, east: shadeHex(wall, 0.82), west: shadeHex(wall, 1.04), north: shadeHex(wall, 0.7),
  });
  if (house.spire) {
    const base = project(cam, width, height, house.x, house.y + house.tall, house.z);
    const tip = project(cam, width, height, house.x, house.y + house.tall + 46, house.z);
    if (base && tip) {
      ctx.fillStyle = "#38618c";
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(base.x - 13 * base.scale, base.y);
      ctx.lineTo(base.x + 13 * base.scale, base.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Lit windows after golden hour.
  if (day.warm > 0.32) {
    const centre = project(cam, width, height, house.x, house.y + house.tall * 0.55, house.z + house.d / 2);
    if (centre && centre.depth < 3800) {
      ctx.fillStyle = `rgba(255,205,110,${0.55 + day.warm * 0.45})`;
      const cols = 3, rows = Math.max(1, Math.floor(house.tall / 16));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r * 7 + c * 3 + Math.floor(house.hue * 40)) % 3 === 0) continue;
          const wx = centre.x + (c - 1) * house.w * 0.26 * centre.scale;
          const wy = centre.y + (r - rows / 2) * 13 * centre.scale;
          const s = Math.max(1.3, 3.4 * centre.scale);
          ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.25);
        }
      }
    }
  }
}

function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * factor);
  const g = Math.min(255, ((n >> 8) & 255) * factor);
  const b = Math.min(255, (n & 255) * factor);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawTurbine(ctx, width, height, cam, turbine, time, day) {
  const base = project(cam, width, height, turbine.x, turbine.y, turbine.z);
  const hub = project(cam, width, height, turbine.x, turbine.y + 78, turbine.z);
  if (!base || !hub) return;
  ctx.strokeStyle = day.warm > 0.5 ? "#e8d9c8" : "#f2f6f8";
  ctx.lineWidth = Math.max(1.4, 2.6 * base.scale);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(hub.x, hub.y);
  ctx.stroke();
  const bladeLen = 34 * hub.scale;
  const spin = time * 1.9 + turbine.x * 0.01;
  ctx.lineWidth = Math.max(1.2, 2.0 * hub.scale);
  for (let b = 0; b < 3; b++) {
    const a = spin + (b * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(hub.x + Math.cos(a) * bladeLen, hub.y + Math.sin(a) * bladeLen);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, Math.max(1.6, 3 * hub.scale), 0, Math.PI * 2);
  ctx.fill();
}

function drawLighthouse(ctx, width, height, cam, day, time) {
  const groundY = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const bands = 5;
  const bandH = 13;
  for (let i = 0; i < bands; i++) {
    boxFaces(ctx, width, height, cam, LIGHTHOUSE.x, groundY + i * bandH, LIGHTHOUSE.z,
      17 - i * 1.1, 17 - i * 1.1, bandH, {
        top: "#8c4a32",
        south: i % 2 ? "#e4572e" : "#f7f3ea",
        east: i % 2 ? "#c2431f" : "#ddd5c4",
        west: i % 2 ? "#f0683c" : "#ffffff",
        north: i % 2 ? "#a83a1c" : "#cbc2ae",
      });
  }
  const lampY = groundY + bands * bandH + 6;
  const lamp = project(cam, width, height, LIGHTHOUSE.x, lampY, LIGHTHOUSE.z);
  if (!lamp) return;
  const glow = 0.35 + day.warm * 0.65;
  const halo = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 90 * lamp.scale + 26);
  halo.addColorStop(0, `rgba(255,232,160,${0.85 * glow})`);
  halo.addColorStop(1, "rgba(255,232,160,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(lamp.x - 120, lamp.y - 120, 240, 240);
  // Rotating beam sweeps the harbour at dusk.
  if (day.warm > 0.35) {
    const sweep = time * 0.55;
    const tip = project(cam, width, height,
      LIGHTHOUSE.x + Math.cos(sweep) * 900, lampY - 26, LIGHTHOUSE.z + Math.sin(sweep) * 900);
    if (tip) {
      ctx.fillStyle = `rgba(255,238,180,${0.13 * glow})`;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(tip.x, tip.y - 26 * tip.scale - 8);
      ctx.lineTo(tip.x, tip.y + 26 * tip.scale + 8);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawBoat(ctx, width, height, cam, boat, time) {
  const bob = Math.sin(time * 1.3 + boat.x * 0.01) * 0.5;
  const hull = project(cam, width, height, boat.x, 2 + bob, boat.z);
  const mastTop = project(cam, width, height, boat.x, 30 + bob, boat.z);
  if (!hull || !mastTop) return;
  const s = hull.scale;
  // Wake V trailing behind.
  const backX = boat.x - Math.sin(boat.heading) * 90;
  const backZ = boat.z + Math.cos(boat.heading) * 90;
  const wake = project(cam, width, height, backX, 0.6, backZ);
  if (wake) {
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = Math.max(1, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(hull.x, hull.y);
    ctx.lineTo(wake.x, wake.y);
    ctx.stroke();
  }
  ctx.fillStyle = boat.colour;
  ctx.beginPath();
  ctx.moveTo(hull.x - 17 * s, hull.y);
  ctx.lineTo(hull.x + 19 * s, hull.y);
  ctx.lineTo(hull.x + 12 * s, hull.y + 6 * s);
  ctx.lineTo(hull.x - 11 * s, hull.y + 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#5b4636";
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.beginPath();
  ctx.moveTo(hull.x, hull.y);
  ctx.lineTo(mastTop.x, mastTop.y);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,252,244,0.94)";
  ctx.beginPath();
  ctx.moveTo(mastTop.x, mastTop.y);
  ctx.lineTo(hull.x + 14 * s, hull.y - 2 * s);
  ctx.lineTo(hull.x + 1 * s, hull.y - 2 * s);
  ctx.closePath();
  ctx.fill();
}

export function drawClouds(ctx, width, height, cam, day, clouds, time) {
  const sorted = clouds
    .map((cloud) => ({ cloud, depth: depthOf(cam, cloud.x, cloud.y, cloud.z) }))
    .filter((entry) => entry.depth > 950 && entry.depth < 15000)
    .sort((a, b) => b.depth - a.depth);
  for (const { cloud, depth } of sorted) {
    const driftX = cloud.x + Math.sin(time * 0.01 + cloud.seed) * 60;
    const centre = project(cam, width, height, driftX, cloud.y, cloud.z);
    if (!centre) continue;
    const radius = Math.min(230, cloud.size * centre.scale);
    if (radius < 6 || centre.x < -radius * 2 || centre.x > width + radius * 2) continue;
    if (centre.y < -radius * 1.4 || centre.y > height + radius) continue;
    const fogT = clamp01((depth - 3500) / 10000);
    const lit = mix3([255, 255, 255], [255, 190, 150], day.warm * 0.75);
    const shade = mix3([196, 214, 230], [150, 130, 160], day.warm * 0.7);
    for (let p = 0; p < cloud.puffs; p++) {
      const t = cloud.puffs === 1 ? 0.5 : p / (cloud.puffs - 1);
      const px = centre.x + (t - 0.5) * radius * 1.7;
      const py = centre.y + Math.sin(cloud.seed + p * 2.3) * radius * 0.16;
      const pr = radius * (0.34 + 0.30 * Math.sin(Math.PI * t));
      ctx.fillStyle = rgb(mix3(shade, day.fog, fogT * 0.8), 0.50);
      ctx.beginPath();
      ctx.ellipse(px, py + pr * 0.22, pr, pr * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgb(mix3(lit, day.fog, fogT * 0.8), 0.80);
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawBirds(ctx, width, height, cam, time) {
  // A skein of gulls circles the harbour, wings beating.
  for (let i = 0; i < 9; i++) {
    const angle = time * 0.11 + i * 0.24;
    const bx = 900 + Math.cos(angle) * (320 + i * 26);
    const bz = 1750 + Math.sin(angle) * (320 + i * 26);
    const by = 190 + Math.sin(time * 0.7 + i) * 14 + i * 4;
    const p = project(cam, width, height, bx, by, bz);
    if (!p || p.depth > 3600) continue;
    const flap = Math.sin(time * 9 + i * 1.7) * 0.55;
    const w = Math.max(3, 7 * p.scale);
    ctx.strokeStyle = "rgba(38,54,72,0.85)";
    ctx.lineWidth = Math.max(1, 1.3 * p.scale);
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y + flap * w * 0.5);
    ctx.quadraticCurveTo(p.x - w * 0.4, p.y - w * 0.28, p.x, p.y);
    ctx.quadraticCurveTo(p.x + w * 0.4, p.y - w * 0.28, p.x + w, p.y + flap * w * 0.5);
    ctx.stroke();
  }
}

export function drawParticles(ctx, width, height, cam, particles) {
  for (const particle of particles) {
    const p = project(cam, width, height, particle.x, particle.y, particle.z);
    if (!p) continue;
    const alpha = clamp01(particle.life / particle.maxLife);
    ctx.fillStyle = particle.colour.replace("A", String(alpha.toFixed(3)));
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, Math.min(8, particle.size * p.scale)), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCargoCrate(ctx, width, height, cam, crate, time) {
  if (!crate) return;
  const p = project(cam, width, height, crate.x, crate.y, crate.z);
  if (!p) return;
  const s = p.scale;
  // Parachute canopy above the crate.
  ctx.fillStyle = "#ff7b39";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 16 * s, 15 * s, 7 * s, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = "rgba(60,50,40,0.8)";
  ctx.lineWidth = Math.max(1, 0.7 * s);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.x + side * 14 * s, p.y - 15 * s);
    ctx.lineTo(p.x + side * 4 * s, p.y - 3 * s);
    ctx.stroke();
  }
  boxFaces(ctx, width, height, cam, crate.x, crate.y - 5, crate.z, 7, 7, 6, {
    top: "#b07a45", south: "#96622f", east: "#7d5126", west: "#c28a52", north: "#6e471f",
  });
  // Target beacon ring on the ground below.
  if (crate.target) {
    const t = crate.target;
    ctx.strokeStyle = "rgba(255,196,64,0.9)";
    ctx.lineWidth = Math.max(2, 2.2 * s);
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const gp = project(cam, width, height,
        t.x + Math.cos(a) * 55, Math.max(terrainHeight(t.x, t.z), 0) + 2, t.z + Math.sin(a) * 55);
      if (!gp) continue;
      if (i === 0) ctx.moveTo(gp.x, gp.y); else ctx.lineTo(gp.x, gp.y);
    }
    ctx.stroke();
  }
}
