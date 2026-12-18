#!/usr/bin/env node
// Reads a dump produced by the app's dump button and answers the question the build exists for:
// does Facebook expose comment text to an accessibility service, and at what granularity?
//
//   node tools/analyze-dump.mjs dump-20261216-153000.json
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/analyze-dump.mjs <dump.json>');
  process.exit(2);
}
const dump = JSON.parse(fs.readFileSync(file, 'utf8'));
const nodes = dump.nodes || [];
const textNodes = nodes.filter((n) => (n.text && n.text.trim()) || (n.desc && n.desc.trim()));
const arabic = /[\u0600-\u06FF]/;
// A comment node is an aggregate when it carries the card chrome too: a separator, a relative
// timestamp, or the Like/Reply row, inside a text long enough to hold more than one field.
const looksAggregate = (content) =>
  content.trim().length > 40
  && (/[·|]/.test(content) || /(?:^|\s)\d+\s*[hmd]\b/.test(content) || /\b(?:Like|Reply|Share)\b/.test(content));
const chrome = /^(?:Like|Reply|Share|Comment|Send|Write a comment|أعجبني|رد|مشاركة|تعليق|اكتب تعليق)/i;

console.log('file            ' + file);
console.log('captured_at     ' + (dump.captured_at || '?'));
console.log('package         ' + (dump.package || '?'));
console.log('screen          ' + (dump.screen ? dump.screen.width + 'x' + dump.screen.height : '?'));
console.log('nodes           ' + nodes.length + '  with text: ' + textNodes.length
  + '  hidden: ' + (dump.hidden_nodes ?? '?') + '  covers: ' + (dump.cover_count ?? '?'));
if (dump.error) console.log('error           ' + dump.error);
if (textNodes.length === 0) {
  console.log('\nVERDICT: no node in this frame carried text or a content description.');
  console.log('That means the tree is present but opaque - the design has to change (screenshot + OCR,');
  console.log('or per-node accessibility focus), and the dump should be repeated on a post with comments');
  console.log('and on the comments screen before concluding.');
  process.exit(0);
}

const byClass = new Map();
let important = 0;
let arabicNodes = 0;
let chromeOnly = 0;
for (const node of textNodes) {
  const cls = node.cls || '?';
  byClass.set(cls, (byClass.get(cls) || 0) + 1);
  if (node.important) important++;
  const content = (node.text || node.desc || '');
  if (arabic.test(content)) arabicNodes++;
  if (chrome.test(content.trim())) chromeOnly++;
}
console.log('important=true  ' + important + ' / ' + textNodes.length);
console.log('arabic text     ' + arabicNodes);
console.log('chrome only     ' + chromeOnly + '   (buttons and labels, not comments)');
console.log('\nclasses of text-bearing nodes:');
for (const [cls, count] of [...byClass.entries()].sort((a, b) => b[1] - a[1])) {
  console.log('  ' + String(count).padStart(4) + '  ' + cls);
}

const commentish = textNodes.filter((n) => {
  const content = (n.text || n.desc || '');
  return arabic.test(content) && content.trim().length > 12 && !chrome.test(content.trim());
});
const aggregate = commentish.filter((n) => looksAggregate(n.text || n.desc || '')).length;
console.log('aggregate among comments  ' + aggregate + ' / ' + commentish.length);

const hidden = textNodes.filter((n) => n.action === 'HIDE');
console.log('\nhidden by the rules: ' + hidden.length);
for (const node of hidden.slice(0, 15)) {
  const bounds = (node.bounds || []).join(',');
  console.log('  [' + bounds + '] ' + (node.rules || []).join(' ') + ' :: ' + trunc(node.text || node.desc));
}

console.log('\nplausible comment text nodes: ' + commentish.length);
for (const node of commentish.slice(0, 10)) {
  console.log('  [' + (node.bounds || []).join(',') + '] depth=' + node.depth + ' ' + trunc(node.text || node.desc));
}

console.log('\nVERDICT: ' + verdict(commentish.length, aggregate));

function verdict(commentCount, aggregates) {
  if (commentCount === 0) {
    return 'text is exposed but no comment-shaped node was found - check the dump was taken on a '
      + 'post with comments, and look at the plausible nodes above.';
  }
  if (aggregates > commentCount / 2) {
    return 'comments arrive inside aggregate nodes (author, text, time and Like/Reply together). '
      + 'Covering one covers the whole card; per-line covering would need node-level text or a '
      + 'screenshot pass.';
  }
  return commentCount + ' comment-shaped nodes with their own bounds: the per-node design works, '
    + 'and the covers should land on single comments.';
}

function trunc(value) {
  const text = String(value || '').replace(/\s+/g, ' ');
  return text.length > 90 ? text.slice(0, 90) + '…' : text;
}
