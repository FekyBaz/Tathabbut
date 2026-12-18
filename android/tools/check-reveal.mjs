#!/usr/bin/env node
// After a tap on a reveal pill, that one comment must be back and the others must still be hidden.
//
// The cover paints the feed's own background, so "still hidden" cannot be judged by darkness. Instead
// the two frames are compared: inside the tapped rectangle the pixels must have changed a lot (the
// comment's glyphs are back), and inside every other rectangle they must be unchanged.
//
//   node tools/check-reveal.mjs covered.png revealed.png last-covers.json [tappedIndex]
import fs from 'node:fs';
import { decodePng, pixel } from './png.mjs';

const [coveredPath, revealedPath, coversPath, indexArg] = process.argv.slice(2);
if (!coveredPath || !revealedPath || !coversPath) {
  console.error('usage: node tools/check-reveal.mjs <covered.png> <revealed.png> <last-covers.json> [tappedIndex]');
  process.exit(2);
}

const before = decodePng(fs.readFileSync(coveredPath));
const after = decodePng(fs.readFileSync(revealedPath));
const covers = (JSON.parse(fs.readFileSync(coversPath, 'utf8')).covers || []).map((cover) => cover.bounds);
if (covers.length === 0) {
  console.error('FAIL there were no covers to reveal');
  process.exit(1);
}
const tapped = indexArg === undefined ? covers.length - 1 : Number(indexArg);
if (!covers[tapped]) {
  console.error(`FAIL no cover ${tapped} in the log`);
  process.exit(1);
}

const failures = [];
covers.forEach((bounds, index) => {
  const changed = changedFraction(before, after, bounds);
  if (index === tapped) {
    const revealed = changed > 0.05;
    if (!revealed) failures.push(`cover ${tapped} did not change after the tap (${(changed * 100).toFixed(1)}% of pixels)`);
    console.log(`${revealed ? 'ok  ' : 'FAIL'} tapped cover ${tapped} bounds=${bounds.join(',')} `
      + `changed=${(changed * 100).toFixed(1)}% (the comment should be back)`);
    return;
  }
  const stillCovered = changed < 0.02;
  if (!stillCovered) failures.push(`cover ${index} changed too: one tap revealed more than one comment`);
  console.log(`${stillCovered ? 'ok  ' : 'FAIL'} other cover ${index} bounds=${bounds.join(',')} `
    + `changed=${(changed * 100).toFixed(1)}% (should stay hidden)`);
});

if (failures.length > 0) {
  for (const failure of failures) console.error('FAIL ' + failure);
  process.exit(1);
}
console.log(`tapping the pill on cover ${tapped} revealed that comment and only that comment`);

function changedFraction(before, after, [left, top, right, bottom]) {
  let changed = 0;
  let total = 0;
  for (let y = top + 1; y < Math.min(bottom, after.height, before.height); y += 2) {
    for (let x = left + 1; x < Math.min(right, after.width, before.width); x += 2) {
      total++;
      const a = pixel(before, x, y);
      const b = pixel(after, x, y);
      const diff = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
      if (diff > 24) changed++;
    }
  }
  return total === 0 ? 0 : changed / total;
}
