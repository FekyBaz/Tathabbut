#!/usr/bin/env node
// Regenerates app/src/main/java/com/tathabbut/android/core/RulesData.java from the extension's
// TypeScript rule tables, and writes tools/corpus-expected.psv (the real engine's decisions for
// every text in the extension's eval/ folder) for the differential test.
//
// Usage:
//   node --experimental-strip-types tools/gen-rules.mjs /path/to/Tathabbut
//
// The script copies extension/src into a temp folder and adds the exports it needs there, so the
// extension repo itself is never modified.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repo = process.argv[2];
if (!repo) {
  console.error('usage: node --experimental-strip-types tools/gen-rules.mjs /path/to/Tathabbut');
  process.exit(2);
}
const srcDir = path.join(repo, 'extension', 'src');
const evalDir = path.join(repo, 'eval');
if (!fs.existsSync(path.join(srcDir, 'policy.ts'))) {
  console.error('no extension/src/policy.ts under ' + repo);
  process.exit(2);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tathabbut-gen-'));
for (const entry of fs.readdirSync(srcDir)) {
  if (entry.endsWith('.test.ts')) continue;
  const from = path.join(srcDir, entry);
  // Only rule sources belong in the temp copy. A directory here (a stray node_modules, say) is
  // never a source, and copying it used to abort the generator instead of failing with a message.
  if (!fs.statSync(from).isFile()) continue;
  fs.copyFileSync(from, path.join(work, entry));
}
const policyPath = path.join(work, 'policy.ts');
let policy = fs.readFileSync(policyPath, 'utf8');
policy = policy.replace(/from "\.\/([a-z0-9-]+)"/g, 'from "./$1.ts"');
// The guard constants (HATE_GROUP_RULE_IDS, COUNTERSPEECH_OR_ATTRIBUTION_CUE,
// AR_CONGRATULATION, MOCKERY_KHA_RULE_ID, MOCKERY_KHA_RUN) are exported from
// policy.ts itself, so only the non-exported tables need adding here.
policy += '\nexport { SPACED_LETTER_WORDS, CUE_CONNECTORS, patterns, CONTEXTUAL_RULE_IDS };\n';
fs.writeFileSync(policyPath, policy);


// Android's regular-expression engine (ICU) rejects a look-behind whose maximum length is unbounded,
// so `(?<!...\s+)` compiles on the desktop JVM and crashes on the phone. Bounding the whitespace run
// to 1-4 characters keeps the rule identical for real text and compiles on both. The differential
// test below proves the decisions do not change.
function boundLookbehinds(source) {
  let out = '';
  let index = 0;
  while (index < source.length) {
    const start = source.startsWith('(?<=', index) || source.startsWith('(?<!', index) ? index : -1;
    if (start < 0) {
      out += source[index];
      index += 1;
      continue;
    }
    let depth = 0;
    let cursor = start;
    for (; cursor < source.length; cursor += 1) {
      if (source[cursor] === '(') depth += 1;
      else if (source[cursor] === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = source.slice(start, cursor + 1);
    out += body.replace(/\\s\+/g, '\\s{1,4}');
    index = cursor + 1;
  }
  return out;
}

// Java spells an astral code point \x{1F600} where JavaScript writes \u{1F600}.
// The guard patterns use astral ranges (emoji separators), so translate the
// escape form; BMP \uXXXX escapes mean the same in both engines.
function javaRegexSource(source) {
  return boundLookbehinds(source).replace(/\\u\{([0-9a-fA-F]+)\}/g, '\\x{$1}');
}

const m = await import(policyPath);
const CATS = m.CATEGORIES;
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n');

const out = [];
out.push('package com.tathabbut.android.core;');
out.push('');
out.push('// GENERATED FILE - do not edit by hand.');
out.push('// Source of truth: extension/src/policy.ts + egyptian-arabic-abuse.ts in FekyBaz/Tathabbut.');
out.push('// Regenerate with tools/gen-rules.mjs so the Android rule tables cannot drift from the extension.');
out.push('public final class RulesData {');
out.push('  private RulesData() {}');
out.push('  public static final String[] CATEGORIES = {' + CATS.map((c) => '"' + c + '"').join(', ') + '};');
out.push('  public static final String[][] PATTERN_SOURCE = {');
for (const c of CATS) {
  out.push('    { // ' + c);
  for (const p of m.patterns[c]) out.push('      "' + esc(javaRegexSource(p.source)) + '",');
  out.push('    },');
}
out.push('  };');
out.push('  public static final String[][] PATTERN_FLAGS = {');
for (const c of CATS) out.push('    { ' + m.patterns[c].map((p) => '"' + p.flags + '"').join(', ') + ' },');
out.push('  };');
out.push('  public static final String[][] RULE_IDS = {');
for (const c of CATS) out.push('    { ' + m.RULE_IDS[c].map((id) => '"' + esc(id) + '"').join(', ') + ' },');
out.push('  };');
out.push('  public static final String[] CONTEXTUAL_RULE_IDS = {' + [...m.CONTEXTUAL_RULE_IDS].map((s) => '"' + esc(s) + '"').join(', ') + '};');
out.push('  public static final String[] SPACED_LETTER_WORDS = {' + m.SPACED_LETTER_WORDS.map((s) => '"' + esc(s) + '"').join(', ') + '};');
out.push('  public static final String[] CUE_CONNECTORS = {' + m.CUE_CONNECTORS.map((s) => '"' + esc(s) + '"').join(', ') + '};');
// Guard constants: logic that lives beside the patterns in policy.ts (the
// lone-خ run check, the congratulation neutralization, the counterspeech
// downgrade). Generating them is what stops the Android port from silently
// lacking a guard the extension has, which is how a lone «خ» and «بهنيك»
// used to hide on Android while staying visible in the extension.
out.push('  public static final String[] HATE_GROUP_RULE_IDS = {' + [...m.HATE_GROUP_RULE_IDS].map((s) => '"' + esc(s) + '"').join(', ') + '};');
out.push('  public static final String COUNTERSPEECH_CUE_SOURCE = "' + esc(javaRegexSource(m.COUNTERSPEECH_OR_ATTRIBUTION_CUE.source)) + '";');
out.push('  public static final String COUNTERSPEECH_CUE_FLAGS = "' + m.COUNTERSPEECH_OR_ATTRIBUTION_CUE.flags + '";');
out.push('  public static final String CONGRATULATION_SOURCE = "' + esc(javaRegexSource(m.AR_CONGRATULATION.source)) + '";');
out.push('  public static final String CONGRATULATION_FLAGS = "' + m.AR_CONGRATULATION.flags + '";');
out.push('  public static final String MOCKERY_KHA_RULE_ID = "' + esc(m.MOCKERY_KHA_RULE_ID) + '";');
out.push('  public static final String MOCKERY_KHA_RUN_SOURCE = "' + esc(javaRegexSource(m.MOCKERY_KHA_RUN.source)) + '";');
out.push('  public static final String MOCKERY_KHA_RUN_FLAGS = "' + m.MOCKERY_KHA_RUN.flags + '";');
out.push('  public static final double DEFAULT_THRESHOLD = ' + m.DEFAULT_SETTINGS.threshold + ';');
out.push('  public static final boolean DEFAULT_HIDE_NOISE = ' + m.DEFAULT_SETTINGS.hideNoise + ';');
out.push('  public static final int MAX_TEXT_LENGTH = 4000;');
out.push('}');

const target = path.join('app', 'src', 'main', 'java', 'com', 'tathabbut', 'android', 'core', 'RulesData.java');
fs.writeFileSync(target, out.join('\n') + '\n');

const texts = new Set();
const walk = (node) => {
  if (typeof node === 'string' || node === null) return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && (k === 'text' || k === 'sentence' || k === 'input')) texts.add(v);
      else if (Array.isArray(v) && (k === 'sentences' || k === 'mandatedMustInclude')) {
        v.forEach((x) => { if (typeof x === 'string') texts.add(x); });
      } else walk(v);
    }
  }
};
if (fs.existsSync(evalDir)) {
  for (const f of fs.readdirSync(evalDir)) {
    if (!f.endsWith('.json')) continue;
    try { walk(JSON.parse(fs.readFileSync(path.join(evalDir, f), 'utf8'))); } catch { /* not a corpus file */ }
  }
}
// The parity probes are the guard cases (lone خ, congratulation, counterspeech)
// that used to live only in TypeScript tests, so the differential corpus never
// contained them and DiffTest could not see the Android port missing the
// guards. Unlike the eval files above, this file is required and must parse:
// a missing or malformed probes file fails generation instead of silently
// shrinking the corpus back to guard-free texts.
const probesPath = path.join(evalDir, 'parity-probes.json');
let probeCount = 0;
try {
  const probes = JSON.parse(fs.readFileSync(probesPath, 'utf8'));
  const items = Array.isArray(probes) ? probes : probes.items;
  if (!Array.isArray(items) || items.length === 0) throw new Error('no items array');
  for (const item of items) {
    if (!item || typeof item.text !== 'string' || item.text.length === 0) {
      throw new Error('probe without a text: ' + JSON.stringify(item));
    }
    texts.add(item.text);
    probeCount += 1;
  }
} catch (error) {
  console.error('eval/parity-probes.json is required for the differential corpus: ' + error.message);
  process.exit(2);
}
const rows = [];
for (const t of texts) {
  const c = m.classifyLocally(t);
  const d = m.decidePolicy(c, m.DEFAULT_SETTINGS);
  rows.push([d.action, d.reason, d.categories.join(','), d.ruleIds.join(','), Buffer.from(t, 'utf8').toString('base64')].join('\u0001'));
}
fs.writeFileSync(path.join('tools', 'corpus-expected.psv'), rows.join('\n') + '\n');
console.log('wrote ' + target + ' (' + CATS.map((c) => c + '=' + m.patterns[c].length).join(' ') + ')');
console.log('wrote tools/corpus-expected.psv (' + texts.size + ' texts, including '
  + probeCount + ' parity probes)');
