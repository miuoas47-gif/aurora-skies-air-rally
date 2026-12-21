// aircraft.js — the SKY-7 herself, drawn as a detailed vector aeroplane:
// chase view with spinning prop blur, flexing wings, nav lights, gear and
// flaps that match the flight state; a lit cockpit with six working
// gauges and a moving yoke; and a wing view over the archipelago.

import { knots, feet, headingDegrees } from "./physics.js";

const LIVERY = {
  cream: "#f7f1e3",
  teal: "#12809a",
  tealDark: "#0b5a70",
  orange: "#ff7b39",
  ink: "#22303c",
  glass: "#a8dcf0",
};

// Chase view: the aeroplane sits low-centre, banking and pitching with the
// flight state while the world rolls around her.
export function drawChaseAircraft(ctx, width, height, state, time, scaleFactor, centreY) {
  const cx = width / 2;
  const cy = height * (centreY || 0.66) + Math.sin(time * 2.3) * 3 - state.pitch * 46;
  const s = (Math.min(width, height) / 640) * (scaleFactor || 1); // plane scale
  const bank = -state.roll * 0.82;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  ctx.scale(s, s);

  // Soft shadow blob is drawn in the world pass; here: exhaust shimmer.
  // Tailplane first (furthest from the chase camera is the nose, so the
  // tail, nearest us, is drawn last and largest).
  drawWing(ctx, state, time);
  drawFuselage(ctx, state, time);
  drawTail(ctx, state);
  ctx.restore();

  // Wingtip vortices when pulling hard.
  if (state.gForce > 1.45 && state.airborne) {
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      const tipX = cx + Math.cos(bank) * side * 252 * s;
      const tipY = cy + Math.sin(bank) * side * 252 * s;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(tipX - side * 30, tipY + 46, tipX - side * 8, tipY + 118);
      ctx.stroke();
    }
  }
}

function drawWing(ctx, state, time) {
  const flex = Math.sin(time * 7) * 1.6 + (state.gForce - 1) * 9;
  for (const side of [-1, 1]) {
    // Main wing panel, tapered, with teal tip and orange stripe.
    const grad = ctx.createLinearGradient(0, -14, 0, 22);
    grad.addColorStop(0, LIVERY.cream);
    grad.addColorStop(1, "#d9cfb8");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 26, -16);
    ctx.lineTo(side * 258, -34 - flex);
    ctx.quadraticCurveTo(side * 272, -32 - flex, side * 270, -18 - flex);
    ctx.lineTo(side * 262, 2 - flex * 0.7);
    ctx.lineTo(side * 30, 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(34,48,60,0.35)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Teal tip cap.
    ctx.fillStyle = LIVERY.teal;
    ctx.beginPath();
    ctx.moveTo(side * 222, -30 - flex * 0.9);
    ctx.lineTo(side * 258, -34 - flex);
    ctx.quadraticCurveTo(side * 272, -32 - flex, side * 270, -18 - flex);
    ctx.lineTo(side * 264, -2 - flex * 0.7);
    ctx.lineTo(side * 226, -4 - flex * 0.8);
    ctx.closePath();
    ctx.fill();
    // Orange cheatline along the wing.
    ctx.fillStyle = LIVERY.orange;
    ctx.beginPath();
    ctx.moveTo(side * 34, 12);
    ctx.lineTo(side * 258, -8 - flex * 0.75);
    ctx.lineTo(side * 260, -1 - flex * 0.72);
    ctx.lineTo(side * 36, 20);
    ctx.closePath();
    ctx.fill();
    // Aileron hinge line and flap, deflected with the flap setting.
    ctx.strokeStyle = "rgba(34,48,60,0.45)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 60, 16);
    ctx.lineTo(side * 250, -6 - flex * 0.75);
    ctx.stroke();
    if (state.flaps > 0) {
      ctx.fillStyle = "#cfc3a8";
      ctx.beginPath();
      ctx.moveTo(side * 44, 24);
      ctx.lineTo(side * 150, 10);
      ctx.lineTo(side * 150, 10 + state.flaps * 11);
      ctx.lineTo(side * 44, 24 + state.flaps * 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Navigation light: red port, green starboard, strobing white tip.
    const strobe = (time * 1.4 + (side > 0 ? 0.5 : 0)) % 1 < 0.07;
    ctx.fillStyle = side < 0 ? "#ff3b30" : "#2ee66b";
    ctx.beginPath();
    ctx.arc(side * 266, -16 - flex, 5, 0, Math.PI * 2);
    ctx.fill();
    if (strobe) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(side * 266, -16 - flex, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Landing gear legs and wheel spats when the gear is down.
    if (state.gearDown) {
      ctx.strokeStyle = "#3c4a56";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(side * 74, 18);
      ctx.lineTo(side * 88, 62);
      ctx.stroke();
      ctx.fillStyle = LIVERY.tealDark;
      ctx.beginPath();
      ctx.ellipse(side * 90, 68, 17, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c242c";
      ctx.beginPath();
      ctx.ellipse(side * 90, 74, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#aeb9c2";
      ctx.beginPath();
      ctx.arc(side * 90, 74, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFuselage(ctx, state, time) {
  // Propeller blur disc at the nose (top of the drawing, farthest away).
  const propY = -128;
  const blur = ctx.createRadialGradient(0, propY, 6, 0, propY, 86);
  blur.addColorStop(0, "rgba(40,50,60,0.10)");
  blur.addColorStop(0.82, "rgba(40,50,60,0.20)");
  blur.addColorStop(0.96, "rgba(40,50,60,0.34)");
  blur.addColorStop(1, "rgba(40,50,60,0)");
  ctx.fillStyle = blur;
  ctx.beginPath();
  ctx.ellipse(0, propY, 88, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Two blade ghosts sweeping the disc.
  const bladeAngle = time * (6 + state.rpm * 46);
  ctx.strokeStyle = "rgba(28,36,44,0.5)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (let b = 0; b < 2; b++) {
    const a = bladeAngle + b * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -78, propY + Math.sin(a) * -26);
    ctx.lineTo(Math.cos(a) * 78, propY + Math.sin(a) * 26);
    ctx.stroke();
  }

  // Fuselage: a tapered teardrop from spinner to tail cone.
  const body = ctx.createLinearGradient(-44, 0, 44, 0);
  body.addColorStop(0, "#d8cdb4");
  body.addColorStop(0.32, LIVERY.cream);
  body.addColorStop(0.62, "#fffaf0");
  body.addColorStop(1, "#cbbfa2");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.quadraticCurveTo(30, -126, 38, -88);
  ctx.quadraticCurveTo(46, -40, 40, 6);
  ctx.quadraticCurveTo(34, 62, 17, 118);
  ctx.quadraticCurveTo(8, 142, 0, 146);
  ctx.quadraticCurveTo(-8, 142, -17, 118);
  ctx.quadraticCurveTo(-34, 62, -40, 6);
  ctx.quadraticCurveTo(-46, -40, -38, -88);
  ctx.quadraticCurveTo(-30, -126, 0, -138);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(34,48,60,0.4)";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Engine cowling in teal with cooling slots and exhaust stubs.
  ctx.fillStyle = LIVERY.teal;
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.quadraticCurveTo(30, -126, 37, -92);
  ctx.quadraticCurveTo(20, -80, 0, -80);
  ctx.quadraticCurveTo(-20, -80, -37, -92);
  ctx.quadraticCurveTo(-30, -126, 0, -138);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = LIVERY.orange;
  ctx.beginPath();
  ctx.ellipse(0, -132, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(11,60,76,0.7)";
  ctx.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(side * (24 + i * 4), -104 + i * 7);
      ctx.lineTo(side * (32 + i * 3), -100 + i * 7);
      ctx.stroke();
    }
  }

  // Bubble canopy with sky reflection and the pilot's helmet inside.
  const glass = ctx.createLinearGradient(-24, -78, 24, -8);
  glass.addColorStop(0, "#d8f4ff");
  glass.addColorStop(0.45, LIVERY.glass);
  glass.addColorStop(1, "#5d9db8");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.quadraticCurveTo(27, -74, 28, -38);
  ctx.quadraticCurveTo(27, -6, 12, 8);
  ctx.quadraticCurveTo(0, 14, -12, 8);
  ctx.quadraticCurveTo(-27, -6, -28, -38);
  ctx.quadraticCurveTo(-27, -74, 0, -82);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = LIVERY.tealDark;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Pilot helmet and shoulders.
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.arc(0, -30, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4f7f9";
  ctx.beginPath();
  ctx.arc(0, -33, 11, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#31556e";
  ctx.beginPath();
  ctx.ellipse(0, -12, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Canopy glint.
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-16, -66);
  ctx.quadraticCurveTo(-20, -40, -14, -18);
  ctx.stroke();

  // Cheatlines sweeping to the tail, and the registration.
  for (const side of [-1, 1]) {
    ctx.fillStyle = LIVERY.teal;
    ctx.beginPath();
    ctx.moveTo(side * 36, -6);
    ctx.quadraticCurveTo(side * 30, 60, side * 13, 122);
    ctx.lineTo(side * 7, 122);
    ctx.quadraticCurveTo(side * 22, 58, side * 27, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = LIVERY.orange;
    ctx.beginPath();
    ctx.moveTo(side * 39, 6);
    ctx.quadraticCurveTo(side * 33, 64, side * 16, 124);
    ctx.lineTo(side * 12, 124);
    ctx.quadraticCurveTo(side * 27, 62, side * 31, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = LIVERY.ink;
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SKY-7", 0, 92);
}

function drawTail(ctx, state) {
  // Horizontal stabiliser with elevator, nearest the camera.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, 118, 0, 152);
    grad.addColorStop(0, LIVERY.cream);
    grad.addColorStop(1, "#d3c6a9");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 8, 124);
    ctx.lineTo(side * 108, 112);
    ctx.quadraticCurveTo(side * 118, 112, side * 116, 124);
    ctx.lineTo(side * 104, 140);
    ctx.lineTo(side * 10, 146);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(34,48,60,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = LIVERY.teal;
    ctx.beginPath();
    ctx.moveTo(side * 84, 116);
    ctx.lineTo(side * 108, 112);
    ctx.quadraticCurveTo(side * 118, 112, side * 116, 124);
    ctx.lineTo(side * 106, 138);
    ctx.lineTo(side * 86, 136);
    ctx.closePath();
    ctx.fill();
  }
  // Fin and rudder rising toward the viewer, orange flash, white beacon.
  const fin = ctx.createLinearGradient(-8, 60, 8, 150);
  fin.addColorStop(0, LIVERY.teal);
  fin.addColorStop(1, LIVERY.tealDark);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(13, 84, 12, 124);
  ctx.lineTo(9, 150);
  ctx.lineTo(-9, 150);
  ctx.lineTo(-12, 124);
  ctx.quadraticCurveTo(-13, 84, 0, 58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = LIVERY.orange;
  ctx.beginPath();
  ctx.moveTo(0, 72);
  ctx.quadraticCurveTo(9, 92, 8, 118);
  ctx.lineTo(-8, 118);
  ctx.quadraticCurveTo(-9, 92, 0, 72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("A", 0, 104);
  // Rudder deflection hint from the yaw input.
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(0, 152, 4.5, 0, Math.PI * 2);
  ctx.fill();
  void state;
}

// Wing view: looking out over the starboard wing at the islands below.
export function drawWingView(ctx, width, height, state, time) {
  const s = Math.min(width, height) / 640;
  ctx.save();
  ctx.translate(width * 0.06, height * 0.98);
  ctx.rotate(-state.roll * 0.35 + 0.06);
  ctx.scale(s, s);
  const grad = ctx.createLinearGradient(0, -60, 0, 40);
  grad.addColorStop(0, LIVERY.cream);
  grad.addColorStop(1, "#cdbfa1");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-40, 60);
  ctx.lineTo(560, -150);
  ctx.quadraticCurveTo(600, -158, 598, -128);
  ctx.lineTo(560, -84);
  ctx.lineTo(60, 90);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(34,48,60,0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = LIVERY.teal;
  ctx.beginPath();
  ctx.moveTo(470, -132);
  ctx.lineTo(560, -150);
  ctx.quadraticCurveTo(600, -158, 598, -128);
  ctx.lineTo(560, -84);
  ctx.lineTo(478, -70);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = LIVERY.orange;
  ctx.beginPath();
  ctx.moveTo(30, 52);
  ctx.lineTo(540, -102);
  ctx.lineTo(544, -88);
  ctx.lineTo(44, 74);
  ctx.closePath();
  ctx.fill();
  // Rivet rows and the fuel cap.
  ctx.fillStyle = "rgba(34,48,60,0.35)";
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.arc(70 + i * 30, 30 - i * 7.4, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(34,48,60,0.5)";
  ctx.beginPath();
  ctx.arc(300, -38, 13, 0, Math.PI * 2);
  ctx.stroke();
  const strobe = (time * 1.4) % 1 < 0.07;
  ctx.fillStyle = strobe ? "#ffffff" : "#2ee66b";
  ctx.beginPath();
  ctx.arc(592, -118, strobe ? 10 : 6, 0, Math.PI * 2);
  ctx.fill();
  if (state.gearDown) {
    ctx.strokeStyle = "#3c4a56";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(210, 6);
    ctx.lineTo(238, 66);
    ctx.stroke();
    ctx.fillStyle = "#1c242c";
    ctx.beginPath();
    ctx.ellipse(242, 76, 22, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Cockpit: glareshield, six lit gauges, annunciators and the yoke.
export function drawCockpit(ctx, width, height, state, time, warnings) {
  const panelTop = height * 0.70;
  // Windscreen pillars and roof.
  ctx.fillStyle = "#1d2a34";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width * 0.16, 0);
  ctx.lineTo(width * 0.10, panelTop);
  ctx.lineTo(0, panelTop);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width * 0.84, 0);
  ctx.lineTo(width * 0.90, panelTop);
  ctx.lineTo(width, panelTop);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, width, height * 0.045);
  // Centre pillar is slim so the runway stays in view.
  ctx.fillRect(width / 2 - 3, 0, 6, panelTop - height * 0.30);
  // Sun visors, translucent amber.
  ctx.fillStyle = "rgba(255,176,66,0.20)";
  ctx.fillRect(width * 0.17, height * 0.05, width * 0.27, height * 0.075);
  ctx.fillRect(width * 0.56, height * 0.05, width * 0.27, height * 0.075);

  // Panel body with a leather glareshield lip.
  const panelGrad = ctx.createLinearGradient(0, panelTop, 0, height);
  panelGrad.addColorStop(0, "#2c3e4c");
  panelGrad.addColorStop(0.14, "#22313e");
  panelGrad.addColorStop(1, "#141f28");
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, panelTop + 26);
  ctx.quadraticCurveTo(width / 2, panelTop - 30, width, panelTop + 26);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#0d161e";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#3a2e26";
  ctx.beginPath();
  ctx.moveTo(0, panelTop + 26);
  ctx.quadraticCurveTo(width / 2, panelTop - 30, width, panelTop + 26);
  ctx.lineTo(width, panelTop + 40);
  ctx.quadraticCurveTo(width / 2, panelTop - 14, 0, panelTop + 40);
  ctx.closePath();
  ctx.fill();

  const gaugeY = panelTop + height * 0.115;
  const r = Math.min(width, height) * 0.062;
  const xs = [0.185, 0.300, 0.415, 0.530, 0.635, 0.735].map((f) => width * f);
  drawAirspeedGauge(ctx, xs[0], gaugeY, r, knots(state.speed));
  drawAttitudeGauge(ctx, xs[1], gaugeY, r, state);
  drawAltimeterGauge(ctx, xs[2], gaugeY, r, feet(state.y));
  drawCompassGauge(ctx, xs[3], gaugeY, r, headingDegrees(state.heading));
  drawRpmGauge(ctx, xs[4], gaugeY, r, state.rpm);
  drawFuelGauge(ctx, xs[5], gaugeY, r, state.fuel);

  // Annunciator strip: gear, flaps, stall, fuel, damage.
  const lamps = [
    ["GEAR", state.gearDown ? "#2ee66b" : "#42525e"],
    ["FLAP " + state.flaps, state.flaps > 0 ? "#ffd166" : "#42525e"],
    ["STALL", warnings.stall ? (Math.sin(time * 9) > 0 ? "#ff3b30" : "#7a1710") : "#42525e"],
    ["FUEL", state.fuel < 18 ? "#ff9f1c" : "#42525e"],
    ["DMG", state.damage > 35 ? "#ff3b30" : "#42525e"],
  ];
  const lampW = width * 0.082;
  lamps.forEach(([label, colour], i) => {
    const x = width * 0.285 + i * (lampW + 8);
    const y = panelTop + height * 0.028;
    ctx.fillStyle = "#101a22";
    roundRect(ctx, x, y, lampW, 26, 6);
    ctx.fill();
    ctx.fillStyle = colour;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + lampW / 2, y + 18);
  });

  // Yoke, turning with roll and pushing with pitch.
  const yokeX = width * 0.335;
  const yokeY = height * 0.935 - state.pitch * 26;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(-state.roll * 0.75);
  ctx.strokeStyle = "#101a22";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-86, -8);
  ctx.quadraticCurveTo(-40, 22, 0, 16);
  ctx.quadraticCurveTo(40, 22, 86, -8);
  ctx.stroke();
  ctx.fillStyle = "#22313e";
  roundRect(ctx, -34, -2, 68, 34, 9);
  ctx.fill();
  ctx.fillStyle = LIVERY.orange;
  ctx.font = "900 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("A", 0, 22);
  ctx.restore();

  // Throttle quadrant on the right.
  const quadX = width * 0.845;
  const quadY = height * 0.885;
  ctx.fillStyle = "#101a22";
  roundRect(ctx, quadX - 26, quadY - 58, 52, 116, 10);
  ctx.fill();
  ctx.strokeStyle = "#42525e";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(quadX, quadY + 44);
  ctx.lineTo(quadX, quadY - 44);
  ctx.stroke();
  const leverY = quadY + 44 - state.throttle * 88;
  ctx.fillStyle = LIVERY.orange;
  ctx.beginPath();
  ctx.arc(quadX, leverY, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dff3ff";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("THR", quadX, quadY + 76);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gaugeFace(ctx, x, y, r, label) {
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r);
  grad.addColorStop(0, "#2e4252");
  grad.addColorStop(1, "#0e1821");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8fa6b5";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,209,102,0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, r - 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#b9d2e0";
  ctx.font = `700 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + r * 0.58);
}

function gaugeNeedle(ctx, x, y, r, angle, colour) {
  ctx.strokeStyle = colour || "#ffd166";
  ctx.lineWidth = Math.max(2.4, r * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.18, y - Math.sin(angle) * r * 0.18);
  ctx.lineTo(x + Math.cos(angle) * r * 0.78, y + Math.sin(angle) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = "#e8eef2";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function drawAirspeedGauge(ctx, x, y, r, speedKt) {
  gaugeFace(ctx, x, y, r, "KNOTS");
  for (let kt = 0; kt <= 180; kt += 20) {
    const a = Math.PI * 0.75 + (kt / 180) * Math.PI * 1.5;
    ctx.fillStyle = kt < 48 ? "#ff6b5e" : kt < 70 ? "#ffd166" : "#dff3ff";
    ctx.font = `700 ${Math.max(8, r * 0.22)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(kt), x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68 + 3);
  }
  const a = Math.PI * 0.75 + Math.min(1, speedKt / 180) * Math.PI * 1.5;
  gaugeNeedle(ctx, x, y, r, a);
}

function drawAttitudeGauge(ctx, x, y, r, state) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-state.roll);
  const pitchPx = state.pitch * r * 1.15;
  ctx.fillStyle = "#4aa3d8";
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = "#8a6a44";
  ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-r * 1.4, pitchPx - 1.4, r * 2.8, 2.8);
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 1.6;
  for (const step of [-2, -1, 1, 2]) {
    const ly = pitchPx - step * r * 0.24;
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, ly);
    ctx.lineTo(r * 0.32, ly);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "#8fa6b5";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed miniature aeroplane.
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.16, y);
  ctx.lineTo(x - r * 0.16, y + r * 0.14);
  ctx.moveTo(x + r * 0.55, y);
  ctx.lineTo(x + r * 0.16, y);
  ctx.lineTo(x + r * 0.16, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b9d2e0";
  ctx.font = `700 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("HORIZON", x, y + r * 0.82);
}

function drawAltimeterGauge(ctx, x, y, r, altFt) {
  gaugeFace(ctx, x, y, r, "FEET");
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    ctx.fillStyle = "#dff3ff";
    ctx.font = `800 ${Math.max(9, r * 0.26)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(k), x + Math.cos(a) * r * 0.70, y + Math.sin(a) * r * 0.70 + 4);
  }
  const hundreds = -Math.PI / 2 + ((altFt % 1000) / 1000) * Math.PI * 2;
  gaugeNeedle(ctx, x, y, r, hundreds);
  const thousands = -Math.PI / 2 + ((altFt % 10000) / 10000) * Math.PI * 2;
  ctx.strokeStyle = "#7fd4f2";
  ctx.lineWidth = Math.max(3, r * 0.1);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(thousands) * r * 0.5, y + Math.sin(thousands) * r * 0.5);
  ctx.stroke();
}

function drawCompassGauge(ctx, x, y, r, headingDeg) {
  gaugeFace(ctx, x, y, r, "HEADING");
  const points = [["N", 0], ["E", 90], ["S", 180], ["W", 270]];
  for (const [label, deg] of points) {
    const a = -Math.PI / 2 + ((deg - headingDeg) * Math.PI) / 180;
    ctx.fillStyle = label === "N" ? "#ff6b5e" : "#dff3ff";
    ctx.font = `900 ${Math.max(10, r * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(label, x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66 + 4);
  }
  for (let deg = 0; deg < 360; deg += 30) {
    const a = -Math.PI / 2 + ((deg - headingDeg) * Math.PI) / 180;
    ctx.strokeStyle = "#b9d2e0";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84);
    ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.94);
  ctx.lineTo(x - 6, y - r * 0.74);
  ctx.lineTo(x + 6, y - r * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.max(10, r * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(headingDeg)).padStart(3, "0") + "°", x, y + r * 0.30);
}

function drawRpmGauge(ctx, x, y, r, rpm) {
  gaugeFace(ctx, x, y, r, "RPM ×100");
  for (let v = 0; v <= 28; v += 7) {
    const a = Math.PI * 0.75 + (v / 28) * Math.PI * 1.5;
    ctx.fillStyle = v >= 21 ? "#ff6b5e" : "#dff3ff";
    ctx.font = `700 ${Math.max(8, r * 0.22)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(String(v), x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68 + 3);
  }
  const a = Math.PI * 0.75 + Math.min(1, rpm) * Math.PI * 1.5;
  gaugeNeedle(ctx, x, y, r, a, "#7fd4f2");
}

function drawFuelGauge(ctx, x, y, r, fuel) {
  gaugeFace(ctx, x, y, r, "FUEL");
  const frac = Math.max(0, Math.min(1, fuel / 100));
  ctx.strokeStyle = frac < 0.18 ? "#ff3b30" : "#2ee66b";
  ctx.lineWidth = Math.max(4, r * 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${Math.max(11, r * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(Math.round(fuel) + "%", x, y + r * 0.14);
  ctx.fillStyle = "#ff6b5e";
  ctx.font = `800 ${Math.max(8, r * 0.2)}px system-ui, sans-serif`;
  ctx.fillText("E", x - r * 0.55, y + r * 0.42);
  ctx.fillStyle = "#dff3ff";
  ctx.fillText("F", x + r * 0.55, y + r * 0.42);
}
