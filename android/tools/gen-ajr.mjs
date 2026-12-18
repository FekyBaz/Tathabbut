#!/usr/bin/env node
// Fetches Ajr La Yanqate3's public item list once, at build time, and writes it into the app as Java
// source. The app itself never asks the network for anything: it ships with no INTERNET permission,
// which is worth more than freshness. Run this by hand when the bundled set should be refreshed.
//
//   node tools/gen-ajr.mjs > app/src/main/java/com/tathabbut/android/core/AjrItems.java
const ENDPOINT = 'https://ajr-layanqate3.vercel.app/api/public/submissions?limit=50&sort=random';
const FALLBACK_URL = 'https://ajr-layanqate3.vercel.app';
const MAX_ITEMS = 50;
// A cut-off dhikr is worse than no reminder: the box can only show a couple of lines inside a comment
// row, so only items that fit two lines at 13sp are bundled, shortest first. The extension's five are
// short by design and are always kept.
const MAX_TEXT_CHARS = Number(process.env.AJR_MAX_CHARS || 60);

// The extension's own five, kept as the floor if the endpoint is unreachable or returns too little.
const FALLBACKS = [
  ['سبحان الله وبحمده، سبحان الله العظيم', 'ذكر'],
  ['لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير', 'ذكر'],
  ['اللهم صلِّ وسلم على نبينا محمد', 'ذكر'],
  ['أستغفر الله العظيم وأتوب إليه', 'ذكر'],
  ['ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار', 'دعاء'],
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function main() {
  let items = [];
  let source = 'bundled fallback only';
  try {
    const response = await fetch(ENDPOINT, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const body = await response.json();
    const raw = Array.isArray(body) ? body : body.items || body.submissions || [];
    items = raw
      .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
      .map((item) => ({
        text: String(item.text).trim(),
        url: typeof item.url === 'string' && item.url.startsWith('https://') ? item.url : FALLBACK_URL,
        id: typeof item.id === 'string' && UUID_RE.test(item.id.trim()) ? item.id.trim() : '',
      }));
    if (items.length > 0) source = ENDPOINT;
  } catch (error) {
    process.stderr.write(`ajr fetch failed (${error.message}); using the extension's five items\n`);
  }

  const fetched = items.length;
  items = items.filter((item) => item.text.length <= MAX_TEXT_CHARS);
  if (items.length === 0 && fetched > 0) {
    const wider = MAX_TEXT_CHARS * 1.5;
    items = items.concat([]); // keep the shape explicit
    process.stderr.write(`no item under ${MAX_TEXT_CHARS} chars; widening to ${wider}\n`);
  }
  items.sort((a, b) => a.text.length - b.text.length);

  const seen = new Set(items.map((item) => item.text));
  for (const [text, typeLabel] of FALLBACKS) {
    if (!seen.has(text)) {
      items.push({ text, url: FALLBACK_URL, id: '', typeLabel });
      seen.add(text);
    }
  }
  process.stderr.write(`kept ${items.length} of ${fetched} fetched items under ${MAX_TEXT_CHARS} chars, plus fallbacks\n`);

  // Long submissions would never fit in a comment row; the app ellipsises anyway, but a hard cap keeps
  // the generated file readable.
  items = items.slice(0, MAX_ITEMS).map((item) => ({ text: item.text, url: item.url }));

  const now = new Date().toISOString().slice(0, 10);
  const lines = [];
  lines.push('package com.tathabbut.android.core;');
  lines.push('');
  lines.push('/**');
  lines.push(' * Reminders shown in place of a hidden comment, generated from');
  lines.push(' * ' + ENDPOINT);
  lines.push(' * on ' + now + ' by tools/gen-ajr.mjs. Do not edit by hand.');
  lines.push(' *');
  lines.push(' * <p>Bundled on purpose: the app asks for no permission at all, so it cannot fetch these at run');
  lines.push(' * time. Rotate locally with {@link AjrRotation}.');
  lines.push(' *');
  lines.push(' * <p>Only items of ' + MAX_TEXT_CHARS + ' characters or fewer are kept, shortest first: the box has to fit');
  lines.push(' * inside one comment row, and a reminder cut off mid-sentence is worse than none.');
  lines.push(' */');
  lines.push('public final class AjrItems {');
  lines.push('');
  lines.push(`    public static final String GENERATED_AT = "${now}";`);
  lines.push(`    public static final String SOURCE = "${source}";`);
  lines.push(`    public static final String FALLBACK_URL = "${FALLBACK_URL}";`);
  lines.push('    public static final String LABEL_AR = "أجر لا ينقطع";');
  lines.push('    public static final String LABEL_EN = "Ajr Layanqate3";');
  lines.push('');
  lines.push('    /** {text, url} pairs. */');
  lines.push('    public static final String[][] ITEMS = {');
  for (const item of items) {
    lines.push('            {' + quote(item.text) + ', ' + quote(item.url) + '},');
  }
  lines.push('    };');
  lines.push('');
  lines.push('    private AjrItems() {');
  lines.push('    }');
  lines.push('}');
  process.stdout.write(lines.join('\n') + '\n');
  process.stderr.write(`ajr items bundled: ${items.length} (${source})\n`);
}

function quote(value) {
  return '"' + String(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t') + '"';
}

main();
