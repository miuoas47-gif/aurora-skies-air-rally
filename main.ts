// Aurora Skies hand-in program (Node 22, standard library only).
//
// The game is the static site in game/ beside this file: open
// game/index.html in a desktop browser and it plays offline, keyboard
// and mouse, with no network request. This program copies game/ and
// screenshots/ into the output directory (/output in the grader,
// MAKEFUN_OUTPUT_DIR anywhere else) and writes dossier.json there with
// the vendored make.fun library, so the judge reads the same summary
// the gate rebuilds. Running it twice writes the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: dossier text, screenshot count and size, and the
// game tree's entry count, byte total and path length.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function treeBytes(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? treeBytes(path) : statSync(path).size;
  }
  return total;
}

// Preflight: fail loudly here, where the maker can read it, rather than
// handing the gate an entry it must refuse — index.html present and
// within its cap, 3-4 screenshots each within theirs, game tree small.
function preflight(): string[] {
  const problems: string[] = [];
  const indexPath = join(here, "game", "index.html");
  if (!existsSync(indexPath)) problems.push("game/index.html is missing");
  else if (statSync(indexPath).size > 1024 * 1024) problems.push("game/index.html is over 1 MiB");
  const shotsDir = join(here, "screenshots");
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith("."))
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images, want 3 or 4`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes, over 256 KiB`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
  }
  const gameBytes = existsSync(join(here, "game")) ? treeBytes(join(here, "game")) : 0;
  if (gameBytes > 50331648) problems.push(`game/ is ${gameBytes} bytes, over 48 MiB`);
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts: ${problem}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  const shots = readdirSync(join(out, "screenshots")).filter((name) => !name.startsWith("."));
  console.log(
    `Aurora Skies handed in: game ${treeBytes(join(out, "game"))} bytes, ` +
      `${shots.length} screenshots, dossier ${dossier.length} bytes -> ${out}`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
