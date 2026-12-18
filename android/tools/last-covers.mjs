#!/usr/bin/env node
// Pulls the most recent "covers ..." and "pills ..." lines the overlay logged, so a screenshot can be
// checked against exactly the rectangles that were on screen when it was taken.
//
//   node tools/last-covers.mjs logcat.txt > last-covers.json
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/last-covers.mjs <logcat.txt>');
  process.exit(2);
}
const lines = fs.readFileSync(file, 'utf8').split('\n');
const coverLines = lines.filter((line) => line.includes('covers '));
if (coverLines.length === 0) {
  console.error('FAIL no "covers" line in the log: the overlay never drew');
  process.exit(1);
}
const parse = (raw) => raw.split(';').filter(Boolean).map((pair) => pair.split(',').map(Number));

const rawCovers = coverLines[coverLines.length - 1].split('covers ').pop().trim();
const covers = parse(rawCovers).map(([l, t, r, b]) => ({
  bounds: [l, t, r, b],
  rule: 'from-log',
  reason: 'drawn',
}));

// The pills are logged on their own line right after the covers, one per cover in the same order.
const pillLines = lines.filter((line) => line.includes('pills '));
const pills = pillLines.length > 0
  ? parse(pillLines[pillLines.length - 1].split('pills ').pop().trim()).map(([l, t, r, b]) => [l, t, r, b])
  : [];

console.log(JSON.stringify({ covers, pills }, null, 2));
console.error(`last drawn covers: ${covers.length}, pills: ${pills.length}`);
