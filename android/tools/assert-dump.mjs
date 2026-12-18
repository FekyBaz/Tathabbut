#!/usr/bin/env node
// CI gate: the dump from the emulator must contain Arabic comment text and at least one hidden node.
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/assert-dump.mjs <dump.json>');
  process.exit(2);
}
const dump = JSON.parse(fs.readFileSync(file, 'utf8'));
const nodes = dump.nodes || [];
const textNodes = nodes.filter((n) => (n.text && n.text.trim()) || (n.desc && n.desc.trim()));
const hidden = textNodes.filter((n) => n.action === 'HIDE');
const arabic = textNodes.filter((n) => /[\u0600-\u06FF]/.test(n.text || n.desc || ''));
console.log('nodes=' + nodes.length + ' text=' + textNodes.length + ' arabic=' + arabic.length
  + ' hidden=' + hidden.length + ' covers=' + (dump.cover_count ?? '?'));

const failures = [];
if (dump.error) failures.push('dump error: ' + dump.error);
if (textNodes.length === 0) failures.push('no node exposed text or a content description');
if (arabic.length === 0) failures.push('no Arabic text reached the tree');
if (hidden.length === 0) failures.push('no node was hidden by the rules');
if ((dump.cover_count || 0) === 0) failures.push('no covers were produced');

if (failures.length > 0) {
  for (const failure of failures) console.error('FAIL ' + failure);
  process.exit(1);
}
console.log('dump assertions passed');
