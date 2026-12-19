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
import { pathToFileURL } from 'node:url';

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

const m = await import(pathToFileURL(policyPath).href);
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
  for (const p of m.patterns[c]) out.push('      "' + esc(boundLookbehinds(p.source)) + '",');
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
const rows = [];
for (const t of texts) {
  const c = m.classifyLocally(t);
  const d = m.decidePolicy(c, m.DEFAULT_SETTINGS);
  rows.push([d.action, d.reason, d.categories.join(','), d.ruleIds.join(','), Buffer.from(t, 'utf8').toString('base64')].join('\u0001'));
}
fs.writeFileSync(path.join('tools', 'corpus-expected.psv'), rows.join('\n') + '\n');
console.log('wrote ' + target + ' (' + CATS.map((c) => c + '=' + m.patterns[c].length).join(' ') + ')');
console.log('wrote tools/corpus-expected.psv (' + texts.size + ' texts)');
