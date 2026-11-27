// Alpine Dawn Rescue — the entry program. It copies game/ and screenshots/ from this
// repository into the output directory and writes /output/dossier.json with buildDossier
// from vendor/makefun-game.ts. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const gameSource = join(repoRoot, 'game');
const shotsSource = join(repoRoot, 'screenshots');
if (!existsSync(gameSource)) throw new Error(`game/ not found in ${repoRoot}`);
if (!existsSync(shotsSource)) throw new Error(`screenshots/ not found in ${repoRoot}`);

// Write into the output directory (fresh in the grader); copy over anything already there.
mkdirSync(outputDir, { recursive: true });

cpSync(gameSource, join(outputDir, 'game'), { recursive: true, force: true });
cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true, force: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
