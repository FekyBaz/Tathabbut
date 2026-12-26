#!/usr/bin/env node
// Runs the rule engine over ordinary Arabic sentences that are nobody's test fixture, and fails
// when a sentence that used to pass starts being hidden.
//
// The corpus is pinned by SHA-256 in tools/external-corpus.manifest.json, together with its
// licence, so a run compares against something reproducible instead of a number someone
// remembers. A dump that no longer matches its recorded hash is not a rule failure: the script
// says so and exits 2, and the baseline is re-recorded deliberately with --write-baseline.
//
// Usage:
//   node --experimental-strip-types tools/external-corpus-canary.mjs <repo> [--corpus-dir DIR]
//   node --experimental-strip-types tools/external-corpus-canary.mjs <repo> --write-baseline
//
// Exit codes: 0 no new hides, 1 a sentence newly hidden (with the sentence and the rule that did
// it), 2 the corpus moved or could not be read.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const repo = args.find((a) => !a.startsWith('--')) || path.join(here, '..');
const writeBaseline = args.includes('--write-baseline');
const corpusDirArg = args.indexOf('--corpus-dir');
const corpusDir = corpusDirArg >= 0 ? args[corpusDirArg + 1] : path.join(os.tmpdir(), 'tathabbut-canary');

const manifestPath = path.join(here, 'external-corpus.manifest.json');
const baselinePath = path.join(here, 'external-corpus.baseline.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const srcDir = path.join(repo, 'extension', 'src');
if (!fs.existsSync(path.join(srcDir, 'policy.ts'))) {
  console.error('no extension/src/policy.ts under ' + repo);
  process.exit(2);
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

async function sentencesFor(source) {
  fs.mkdirSync(corpusDir, { recursive: true });
  const cached = path.join(corpusDir, path.basename(new URL(source.url).pathname));
  if (!fs.existsSync(cached)) {
    console.log(`downloading ${source.url}`);
    const res = await fetch(source.url);
    if (!res.ok) fail(`could not download ${source.url}: ${res.status}`);
    fs.writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
  }
  const raw = fs.readFileSync(cached);
  const sha = crypto.createHash('sha256').update(raw).digest('hex');
  if (source.sha256 && source.sha256 !== sha) {
    if (writeBaseline) {
      // Re-recording is the only path that may accept a moved corpus, and it
      // takes the hash and the baseline together, in one commit.
      console.log(`${source.lang}: corpus moved ${source.sha256} -> ${sha} (re-recording)`);
      source.sha256 = sha;
    } else {
      fail(
        `the ${source.lang} corpus has changed since the baseline was recorded.\n` +
          `  recorded sha256: ${source.sha256}\n  downloaded:      ${sha}\n` +
          `Tatoeba regenerates its dumps, so this is expected over time and is not a rule failure.\n` +
          `What a reviewer does with this: decide whether the drift is upstream noise or a real change\n` +
          `in what the extension would hide, then re-record deliberately - delete ${cached}, re-run with\n` +
          `--write-baseline, and commit the new manifest hash and baseline together with the reason, so\n` +
          `the diff says what the corpus change did instead of burying it in someone else's change.`
      );
    }
  }
  const text = execFileSync('bunzip2', ['-c', cached], { maxBuffer: 1 << 30 }).toString('utf8');
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t')[2])
    .filter(Boolean);
}

// The engine is TypeScript. Copy the rule sources to a temp folder the way
// android/tools/gen-rules.mjs does, add the .ts extension to relative imports, and import it.
async function loadEngine() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tathabbut-canary-'));
  for (const entry of fs.readdirSync(srcDir)) {
    if (entry.endsWith('.test.ts')) continue;
    const from = path.join(srcDir, entry);
    if (!fs.statSync(from).isFile()) continue;
    let body = fs.readFileSync(from, 'utf8').replace(/from "\.\/([a-z0-9-]+)"/g, 'from "./$1.ts"');
    fs.writeFileSync(path.join(work, entry), body);
  }
  const policy = await import(pathToFileURL(path.join(work, 'policy.ts')).href);
  return { classifyLocally: policy.classifyLocally, decidePolicy: policy.decidePolicy, DEFAULT_SETTINGS: policy.DEFAULT_SETTINGS };
}

const engine = await loadEngine();
const closed = [];
const counts = {};

for (const source of manifest.sources) {
  const sentences = await sentencesFor(source);
  counts[source.lang] = { sentences: sentences.length, hidden: 0 };
  for (const text of sentences) {
    const decision = engine.decidePolicy(engine.classifyLocally(text), engine.DEFAULT_SETTINGS);
    if (decision.action === 'HIDE') {
      counts[source.lang].hidden += 1;
      closed.push({ lang: source.lang, text, ruleIds: decision.ruleIds });
    }
  }
}

const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : null;
const key = (row) => `${row.lang}\u0000${row.text}`;
const now = new Set(closed.map(key));
const before = new Set((baseline?.closed ?? []).map(key));

if (writeBaseline) {
  for (const source of manifest.sources) source.sentences = counts[source.lang]?.sentences ?? 0;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(
    baselinePath,
    JSON.stringify(
      {
        note: 'Recorded by tools/external-corpus-canary.mjs. Re-record only together with the manifest hash, in one commit.',
        recorded_at: new Date().toISOString().slice(0, 10),
        counts,
        closed,
      },
      null,
      2
    ) + '\n'
  );
  console.log(`baseline written: ${closed.length} hidden of ${Object.values(counts).reduce((n, c) => n + c.sentences, 0)} sentences`);
  process.exit(0);
}

for (const [lang, c] of Object.entries(counts)) {
  console.log(`${lang}: ${c.hidden} hidden of ${c.sentences} sentences`);
}

if (!baseline) {
  console.log('no baseline recorded yet; run with --write-baseline and commit the result');
  process.exit(0);
}

const newlyClosed = closed.filter((row) => !before.has(key(row)));
const newlyOpen = (baseline.closed ?? []).filter((row) => !now.has(key(row)));

if (newlyOpen.length) {
  console.log(`\n${newlyOpen.length} sentence(s) that used to be hidden now pass (a fix, or lost recall):`);
  for (const row of newlyOpen) console.log(`  + ${row.lang} ${JSON.stringify(row.text)}`);
}

if (newlyClosed.length) {
  console.error(`\n${newlyClosed.length} sentence(s) that used to pass are now hidden:`);
  for (const row of newlyClosed) {
    console.error(`  - ${row.lang} ${JSON.stringify(row.text)}`);
    console.error(`      rule: ${row.ruleIds.join(', ') || '(none reported)'}`);
  }
  console.error(
    '\nEach line is a false positive until proven otherwise: ordinary text, no addressee, no target.\n' +
      'If a line is a real defect, log it. If the hide is intended, add the sentence to the baseline\n' +
      'with --write-baseline and say why in the commit message.'
  );
  process.exit(1);
}

console.log('\nno new hides');
