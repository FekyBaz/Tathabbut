#!/usr/bin/env node
// Checks a screenshot against the rectangles the overlay logged, for covers that paint the feed's own
// background instead of a black slab.
//
// Two things must hold for every cover:
//   1. the rectangle is the same colour as the pixels just outside it, so the comment reads as gone
//      rather than as redacted;
//   2. there is ink inside it - the notice text and the reveal pill - so it is not an empty hole.
//
//   node tools/check-overlay.mjs overlay.png last-covers.json [label]
import fs from 'node:fs';
import { decodePng, pixel } from './png.mjs';

const [pngPath, coversPath, label, ...rest] = process.argv.slice(2);
const borderArg = rest.indexOf('--border') >= 0 ? rest[rest.indexOf('--border') + 1] : null;
const borderColour = borderArg ? parseHex(borderArg) : null;
if (!pngPath || !coversPath) {
  console.error('usage: node tools/check-overlay.mjs <overlay.png> <last-covers.json> [label]');
  process.exit(2);
}

const image = decodePng(fs.readFileSync(pngPath));
const covers = (JSON.parse(fs.readFileSync(coversPath, 'utf8')).covers || []).map((cover) => cover.bounds);
if (covers.length === 0) {
  console.error('FAIL the log has no covers to check');
  process.exit(1);
}

const failures = [];
covers.forEach((bounds, index) => {
  const [left, top, right, bottom] = bounds;
  // Compare with the card on either side at the same height, not above or below: a comment can sit at
  // the bottom of its card, where below is the page rather than the card.
  const inside = pixel(image, Math.min(right - 2, left + 3), Math.min(bottom - 2, top + 3));
  const midY = Math.round((top + bottom) / 2);
  const outsideLeft = pixel(image, Math.max(0, left - 5), midY);
  const outsideRight = pixel(image, Math.min(image.width - 1, right + 5), midY);
  const matchesLeft = close(inside, outsideLeft);
  const matchesRight = close(inside, outsideRight);
  const ink = inkFraction(image, bounds, inside);
  const hasInk = ink > 0.004 && ink < 0.45;
  // With the Ajr option on, the notice box carries a 3dp green border on its inline-start edge. That
  // colour is the one thing in the frame a plain notice never has, so it is the proof this mode drew.
  const hasBorder = borderColour === null || borderPresent(image, bounds, borderColour);
  const status = (matchesLeft || matchesRight) && hasInk && hasBorder ? 'ok  ' : 'FAIL';
  if (status === 'FAIL') {
    failures.push(`cover ${index} ${bounds.join(',')} matchesLeft=${matchesLeft} matchesRight=${matchesRight} `
      + `ink=${ink.toFixed(3)} border=${hasBorder}`);
  }
  console.log(`${status} cover ${index} bounds=${bounds.join(',')} background=${hex(inside)} `
    + `matchesLeft=${matchesLeft} matchesRight=${matchesRight} ink=${ink.toFixed(3)}`
    + (borderColour === null ? '' : ` ajrBorder=${hasBorder}`));
});

console.log('\n' + asciiMap(image, covers));

if (failures.length > 0) {
  for (const failure of failures) {
    console.error('FAIL ' + failure);
  }
  process.exit(1);
}
console.log(`${label || 'frame'}: every cover paints the surrounding background and carries the notice and pill`);

/** True when the expected border colour appears on either inline edge of the cover. */
function borderPresent(image, [left, top, right, bottom], colour) {
  const fromY = top + Math.round((bottom - top) * 0.1);
  const toY = top + Math.round((bottom - top) * 0.7);
  for (let y = fromY; y <= toY; y += 2) {
    for (let dx = 0; dx < 6; dx++) {
      for (const x of [left + dx, right - dx]) {
        if (x < 0 || x >= image.width) continue;
        const [r, g, b] = pixel(image, x, y);
        if (Math.abs(r - colour[0]) <= 40 && Math.abs(g - colour[1]) <= 40 && Math.abs(b - colour[2]) <= 40) {
          return true;
        }
      }
    }
  }
  return false;
}

function parseHex(value) {
  const clean = value.replace('#', '');
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function close(a, b) {
  return Math.abs(a[0] - b[0]) <= 12 && Math.abs(a[1] - b[1]) <= 12 && Math.abs(a[2] - b[2]) <= 12;
}

/** Pixels inside the rect that differ strongly from its background: the notice text and the pill. */
function inkFraction(image, [left, top, right, bottom], background) {
  let ink = 0;
  let total = 0;
  for (let y = top + 1; y < bottom; y += 2) {
    for (let x = left + 1; x < right; x += 2) {
      total++;
      const [r, g, b] = pixel(image, x, y);
      const diff = Math.max(Math.abs(r - background[0]), Math.abs(g - background[1]), Math.abs(b - background[2]));
      if (diff > 40) ink++;
    }
  }
  return total === 0 ? 0 : ink / total;
}

function hex([r, g, b]) {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function asciiMap(image, rects) {
  const cols = 64;
  const rows = 36;
  const ramp = ' .:-=+*#%@';
  let out = '';
  for (let row = 0; row < rows; row++) {
    let line = '';
    for (let col = 0; col < cols; col++) {
      const x = Math.min(image.width - 1, Math.floor((col + 0.5) * image.width / cols));
      const y = Math.min(image.height - 1, Math.floor((row + 0.5) * image.height / rows));
      const [r, g, b] = pixel(image, x, y);
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      const covered = rects.some(([l, t, rr, bb]) => x >= l && x <= rr && y >= t && y <= bb);
      const cell = ramp[Math.min(ramp.length - 1, Math.floor((255 - luminance) / 255 * ramp.length))];
      line += covered ? '[' + cell + ']' : ' ' + cell + ' ';
    }
    out += line + '\n';
  }
  return out + '([x] marks a cover, the rest is screen brightness: dark = dense content)';
}
