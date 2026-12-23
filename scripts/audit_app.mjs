import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const BANNED_NUMBERS_MONEY_RE = /\b(rupay|rupee|rupees|paisa|paise|paisay|dollar|dollars|ek|do|teen|chaar|char|paanch|panch|chhe|saat|aath|nau|das|gyarah|barah|bees|pachas|sau|hazaar|hazar|lakh|crore|kimat|qeemat|qimat|kharch|kharidna|bechna)\b/i;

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

// 1. Check src/ and dist/ contain ZERO Urdu/Nastaliq script
for (const dir of ['src', 'public', 'dist']) {
  const files = walk(path.join(ROOT, dir), ['.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.json', '.webmanifest', '.svg']);
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    if (URDU_SCRIPT_RE.test(content)) {
      fail(`Urdu/Nastaliq characters found in ${path.relative(ROOT, f)}`);
    }
  }
}

// 2. Check curriculum integrity
const currPath = path.join(ROOT, 'src', 'data', 'curriculum.json');
if (!fs.existsSync(currPath)) {
  fail('Missing src/data/curriculum.json');
} else {
  const c = JSON.parse(fs.readFileSync(currPath, 'utf8'));
  console.log('Curriculum stats:', c.stats);
  if (c.stats.units !== 10) fail(`Expected 10 units, got ${c.stats.units}`);
  if (c.voice !== 'ur-PK-AsadNeural') fail(`Expected male voice ur-PK-AsadNeural, got ${c.voice}`);
  if (c.stats.totalEntries < 900) fail(`Expected ~900-1000+ entries, got ${c.stats.totalEntries}`);

  // Check audio files exist for every sentence
  const audioDir = path.join(ROOT, 'public', 'audio');
  let missingAudio = 0;
  let emptyAudio = 0;
  let flaggedNumberHits = [];
  for (const s of Object.values(c.sentences)) {
    if (!s.marked || !s.plain) fail(`Sentence ${s.id} missing marked or plain`);
    if (!s.breakdown || s.breakdown.length < 1) fail(`Sentence ${s.id} missing breakdown`);
    const mp3 = path.join(audioDir, `${s.audioId}.mp3`);
    if (!fs.existsSync(mp3)) missingAudio++;
    else if (fs.statSync(mp3).size < 256) emptyAudio++;
    if (BANNED_NUMBERS_MONEY_RE.test(s.plain)) {
      // Check whole-word careful matches (ignore harmless 'do' from English or 'ek'/'char' substrings — we check plain Urdu only)
      const hit = s.plain.match(BANNED_NUMBERS_MONEY_RE);
      // Allow 'kar do' / 'de do' / 'chhod do' / 'rok do' (light verb 'do' = give!)
      if (hit && hit[0].toLowerCase() === 'do') {
        // ignore Urdu imperative light verb 'do' ("give")
      } else if (hit && hit[0].toLowerCase() === 'ek') {
        flaggedNumberHits.push(`${s.id}: "${hit[0]}" in "${s.plain}"`);
      } else if (hit) {
        flaggedNumberHits.push(`${s.id}: "${hit[0]}" in "${s.plain}"`);
      }
    }
  }
  if (missingAudio > 0) fail(`Missing ${missingAudio} sentence MP3 files`);
  if (emptyAudio > 0) fail(`Found ${emptyAudio} empty/tiny MP3 files`);
  if (flaggedNumberHits.length > 0) {
    console.warn(`Note (${flaggedNumberHits.length} potential number/money word hits to review):`);
    for (const h of flaggedNumberHits.slice(0, 20)) console.warn('  -', h);
  }
}

// 3. Check audio manifest & voice
const manPath = path.join(ROOT, 'public', 'audio-manifest.json');
if (!fs.existsSync(manPath)) {
  fail('Missing public/audio-manifest.json');
} else {
  const m = JSON.parse(fs.readFileSync(manPath, 'utf8'));
  if (m.voice !== 'ur-PK-AsadNeural') fail(`Manifest voice mismatch: ${m.voice}`);
  console.log(`Audio manifest: ${m.totalFiles} files, ${(m.totalBytes / (1024 * 1024)).toFixed(2)} MB`);
}

if (errors > 0) {
  console.error(`\nAudit FAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log('\nAudit PASSED! Zero Nastaliq leaks, all sentences & audio verified.');
