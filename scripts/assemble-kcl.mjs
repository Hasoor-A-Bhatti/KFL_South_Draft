// Assembles the self-contained KCL draft dashboard:
//   kcl/engine.html + kcl/players.json + kcl/assets/*  →  source/KCL_Draft_2026-27.html
//
// The output is a single offline HTML file (logo, crests and player photos embedded as data URIs),
// exactly like the original football dashboard, so "Save updated dashboard" copies keep working.
// Edit kcl/players.json, replace a photo in kcl/assets/photos/<player id>.webp or a captain
// portrait in kcl/assets/captains/<team id>.webp, then run:
//   npm run assemble
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KCL = resolve(ROOT, 'kcl');
export const KCL_OUTPUT = resolve(ROOT, 'source/KCL_Draft_2026-27.html');

const fail = (msg) => { console.error('\n✖ ASSEMBLE FAILED: ' + msg + '\n'); process.exit(1); };
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const dataUri = (file) => {
  const type = MIME[extname(file).toLowerCase()];
  if (!type) fail('Unsupported image type: ' + file);
  return 'data:' + type + ';base64,' + readFileSync(file).toString('base64');
};
// JSON that is safe inside an inline <script>.
const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function assembleKcl({ quiet = false } = {}) {
  const engine = readFileSync(resolve(KCL, 'engine.html'), 'utf8');
  const data = JSON.parse(readFileSync(resolve(KCL, 'players.json'), 'utf8'));

  // ---- validate the roster ----
  if (!Array.isArray(data.teams) || data.teams.length < 2) fail('players.json needs a "teams" array');
  data.teams.forEach((t, i) => { if (t.id !== 't' + (i + 1)) fail('Team ' + (i + 1) + ' must have id "t' + (i + 1) + '"'); });
  const teamIds = new Set(data.teams.map((t) => t.id));
  const ids = new Set();
  for (const p of data.players) {
    if (!p.id || ids.has(p.id)) fail('Missing or duplicate player id: ' + JSON.stringify(p.id));
    ids.add(p.id);
    if (!p.name) fail('Player ' + p.id + ' has no name');
    if (p.prevTeamId && !teamIds.has(p.prevTeamId)) fail(p.name + ': unknown prevTeamId ' + p.prevTeamId);
    if (p.retainedBy && !teamIds.has(p.retainedBy)) fail(p.name + ': unknown retainedBy ' + p.retainedBy);
  }

  // ---- images ----
  const crestDir = resolve(KCL, 'assets/crests');
  const logo = resolve(crestDir, 'logo.webp');
  if (!existsSync(logo)) fail('Missing kcl/assets/crests/logo.webp');
  const crests = {};
  for (const t of data.teams) {
    const f = resolve(crestDir, t.id + '.webp');
    if (!existsSync(f)) fail('Missing crest ' + f);
    crests[t.id] = dataUri(f);
  }
  const photos = {};
  const photoDir = resolve(KCL, 'assets/photos');
  for (const f of readdirSync(photoDir).sort()) {
    const id = basename(f, extname(f));
    if (!MIME[extname(f).toLowerCase()]) continue;
    if (!ids.has(id)) fail('Photo ' + f + ' does not match any player id');
    photos[id] = dataUri(resolve(photoDir, f));
  }

  const captains = {};
  const capDir = resolve(KCL, 'assets/captains');
  if (existsSync(capDir)) for (const t of data.teams) {
    const f = resolve(capDir, t.id + '.webp');
    if (existsSync(f)) captains[t.id] = dataUri(f);
  }

  // ---- inject ----
  const swaps = [
    ["/*@@LOGO@@*/''", js(dataUri(logo))],
    ['/*@@DATA@@*/{teams:[],players:[]}', js(data)],
    ['/*@@CRESTS@@*/{}', js(crests)],
    ['/*@@PHOTOS@@*/{}', js(photos)],
    ['/*@@CAPTAINS@@*/{}', js(captains)],
  ];
  let html = engine;
  for (const [marker, value] of swaps) {
    if (html.split(marker).length !== 2) fail('Engine template must contain exactly one ' + marker);
    html = html.replace(marker, () => value);
  }
  writeFileSync(KCL_OUTPUT, html);
  if (!quiet) {
    const retained = data.players.filter((p) => p.retainedBy).length;
    console.log('✔ Assembled source/KCL_Draft_2026-27.html (' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MB)');
    console.log('  ' + data.players.length + ' players (' + (data.players.length - retained) + ' in the draft, ' + retained + ' retained) · ' + Object.keys(photos).length + ' photos · ' + Object.keys(captains).length + ' captains · ' + data.teams.length + ' teams');
  }
  return KCL_OUTPUT;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) assembleKcl();
