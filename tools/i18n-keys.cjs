#!/usr/bin/env node
/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 번역 키 모으기·점검 (v1.28)
 *   node tools/i18n-keys.cjs            → 언어별 빠진 번역 수
 *   node tools/i18n-keys.cjs missing en → 빠진 키 목록 (JSON)
 *   node tools/i18n-keys.cjs csv en > en.csv   → 번역가에게 줄 CSV (원문, 번역)
 *   node tools/i18n-keys.cjs import en en.csv  → CSV 번역을 src/i18n/en.json 에 합침
 * 키 = 소스의 tr('…') 첫 인자(한국어 원문) + electron/main.cjs 의 T('…')
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, out);
    else if (/\.(tsx?|cjs)$/.test(f.name)) out.push(p);
  }
  return out;
}
const unq = (s) => s.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');

function keys() {
  const set = new Set();
  const files = [...walk(path.join(ROOT, 'src')), path.join(ROOT, 'electron/main.cjs')];
  const re = /\b(?:tr|T|N_)\(\s*'((?:[^'\\]|\\.)*)'/g;
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(re)) set.add(unq(m[1]));
  }
  return [...set].filter((k) => /[가-힣]/.test(k)).sort();
}
const catPath = (l) => path.join(ROOT, 'src/i18n', `${l}.json`);
const readCat = (l) => JSON.parse(fs.readFileSync(catPath(l), 'utf8'));
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const [cmd, lang, file] = process.argv.slice(2);
const all = keys();
if (!cmd) {
  const langs = fs.readdirSync(path.join(ROOT, 'src/i18n')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  console.log(`키 ${all.length}개`);
  for (const l of langs) {
    const c = readCat(l);
    const miss = all.filter((k) => !c[k]);
    const unused = Object.keys(c).filter((k) => !all.includes(k));
    console.log(`${l}: 번역 ${all.length - miss.length}/${all.length}, 빠짐 ${miss.length}, 안 쓰는 키 ${unused.length}`);
  }
} else if (cmd === 'missing') {
  const c = readCat(lang);
  console.log(JSON.stringify(all.filter((k) => !c[k]), null, 1));
} else if (cmd === 'csv') {
  const c = readCat(lang);
  process.stdout.write('﻿' + ['원문,번역', ...all.map((k) => `${csvCell(k)},${csvCell(c[k] ?? '')}`)].join('\r\n'));
} else if (cmd === 'import') {
  const c = readCat(lang);
  const rows = parseCsv(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')).slice(1);
  let n = 0;
  for (const [k, v] of rows) if (k && v && all.includes(k)) { c[k] = v; n++; }
  const sorted = Object.fromEntries(Object.keys(c).sort().map((k) => [k, c[k]]));
  fs.writeFileSync(catPath(lang), JSON.stringify(sorted, null, 1) + '\n');
  console.log(`${n}개 합침 → src/i18n/${lang}.json`);
} else if (cmd === 'prune') {
  const c = readCat(lang);
  const kept = Object.fromEntries(Object.keys(c).filter((k) => all.includes(k)).sort().map((k) => [k, c[k]]));
  fs.writeFileSync(catPath(lang), JSON.stringify(kept, null, 1) + '\n');
  console.log(`정리 → ${Object.keys(kept).length}개`);
}
