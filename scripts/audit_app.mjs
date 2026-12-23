import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

let errors = 0;
function fail(msg) {
  console.error('FAIL:', msg);
  errors++;
}

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((e) => ent.name.endsWith(e))) out.push(p);
  }
  return out;
}

// 1. Zero Nastaliq / Urdu script in src, public, dist
for (const dir of ['src', 'public', 'dist']) {
  const files = walk(path.join(ROOT, dir), ['.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.json', '.webmanifest', '.svg']);
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    if (URDU_SCRIPT_RE.test(content)) {
      fail(`Urdu script found in ${path.relative(ROOT, f)}`);
    }
  }
}

// 2. Zero em-dashes or en-dashes in UI components
for (const f of walk(path.join(ROOT, 'src'), ['.ts', '.tsx'])) {
  const content = fs.readFileSync(f, 'utf8');
  if (/[—–]/.test(content)) {
    fail(`Em/en dash found in ${path.relative(ROOT, f)}`);
  }
}

// 3. Only real human MP3s (h_*.mp3) in public/audio (zero TTS s_*.mp3 or w_*.mp3)
const audioDir = path.join(ROOT, 'public', 'audio');
if (!fs.existsSync(audioDir)) {
  fail('Missing public/audio directory');
} else {
  const mp3s = fs.readdirSync(audioDir).filter((n) => n.endsWith('.mp3'));
  const ttsLeftovers = mp3s.filter((n) => !n.startsWith('h_'));
  if (ttsLeftovers.length > 0) fail(`Found ${ttsLeftovers.length} non-human TTS MP3 files: ${ttsLeftovers.slice(0, 5).join(', ')}`);
  console.log(`Human MP3 files in public/audio: ${mp3s.length}`);
}

// 4. Curriculum & manifest validation
const currPath = path.join(ROOT, 'src', 'data', 'curriculum.json');
if (!fs.existsSync(currPath)) {
  fail('Missing src/data/curriculum.json');
} else {
  const c = JSON.parse(fs.readFileSync(currPath, 'utf8'));
  console.log('Curriculum stats:', c.stats);
  if (c.stats.units !== 10) fail(`Expected 10 units, got ${c.stats.units}`);
  if (c.voice !== 'human-recordings') fail(`Expected human-recordings, got ${c.voice}`);
  if (c.stats.totalEntries < 900) fail(`Expected ~900+ entries, got ${c.stats.totalEntries}`);
}

const manPath = path.join(ROOT, 'public', 'audio-manifest.json');
if (!fs.existsSync(manPath)) {
  fail('Missing public/audio-manifest.json');
} else {
  const m = JSON.parse(fs.readFileSync(manPath, 'utf8'));
  if (m.sourceType !== 'human-recordings') fail(`Manifest sourceType mismatch: ${m.sourceType}`);
  console.log(`Audio manifest: ${m.totalFiles} human clips, ${(m.totalBytes / (1024 * 1024)).toFixed(2)} MB`);
}

if (errors > 0) {
  console.error(`\nAudit FAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nAudit PASSED.');
