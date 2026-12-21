// input.js — keyboard and mouse flight controls. The mouse steers like a
// gentle stick when held (or always, in mouse-flight mode); keys cover
// throttle, gear, flaps, cameras, missions and every menu.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, seen: false };
  let mouseFlight = false;

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.seen = true;
  });
  canvas.addEventListener("pointerdown", () => { mouse.down = true; });
  window.addEventListener("pointerup", () => { mouse.down = false; });

  function axis(negative, positive) {
    let value = 0;
    if (keys.has(negative)) value -= 1;
    if (keys.has(positive)) value += 1;
    return value;
  }

  return {
    keys,
    mouse,
    get mouseFlight() { return mouseFlight; },
    toggleMouseFlight() { mouseFlight = !mouseFlight; return mouseFlight; },
    wasPressed(key) {
      if (pressed.has(key)) { pressed.delete(key); return true; }
      return false;
    },
    clearPressed() { pressed.clear(); },
    // One frame of flight controls, keyboard first, mouse blended in.
    flightControls() {
      let pitch = axis("arrowdown", "arrowup") + axis("s", "w") * 0; // W/S are throttle
      pitch = axis("arrowdown", "arrowup");
      let roll = axis("arrowleft", "arrowright") + axis("a", "d");
      const yaw = axis("q", "e");
      const throttle = axis("s", "w") + axis("shift", "control") * 0
        + (keys.has("shift") ? 1 : 0) - (keys.has("control") ? 1 : 0);
      if (mouse.seen && (mouseFlight || mouse.down)) {
        const dead = 0.06;
        if (Math.abs(mouse.x) > dead) roll += mouse.x * 1.15;
        if (Math.abs(mouse.y) > dead) pitch += -mouse.y * 0.95;
      }
      return {
        pitchInput: clampInput(pitch),
        rollInput: clampInput(roll),
        yawInput: clampInput(yaw),
        throttleInput: clampInput(throttle),
      };
    },
  };
}

function clampInput(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

export const CONTROL_HELP = [
  ["↑ / ↓", "Pitch nose up / down"],
  ["← → or A / D", "Bank left / right (bank turns you)"],
  ["Q / E", "Rudder"],
  ["W / S or Shift / Ctrl", "Throttle up / down"],
  ["Mouse hold + move", "Steer with the mouse (F toggles mouse-flight)"],
  ["G", "Landing gear"],
  ["V", "Flaps (0 → 1 → 2)"],
  ["B", "Wheel brakes (hold)"],
  ["C", "Camera: chase → cockpit → wing → tower"],
  ["Space", "Drop cargo (cargo missions)"],
  ["T", "Time of day: morning → noon → golden hour → dusk"],
  ["P or Esc", "Pause"],
  ["R", "Restart sortie"],
  ["M", "Mute sound"],
  ["H", "Help overlay"],
];
