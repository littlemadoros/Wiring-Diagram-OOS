/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 도면 보관함 자동 백업·되살리기 (v1.31)
// - 백업 파일 = 보관함(SQLite)을 VACUUM INTO 로 복사한 .db 한 개
//   + 그 안의 backup_files 표에 장비 라이브러리·커넥터·내 장비·환경설정(JSON) 사본
// - 자동 백업 이름: wiring-vault-auto-YYYYMMDD-HHMMSS.db (이 이름만 오래된 것 정리)
// - 백업하기 전 내용 지문(fingerprint)을 비교해, 바뀐 게 없으면 만들지 않음
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const AUTO_PREFIX = 'wiring-vault-auto-';
const AUTO_RE = /^wiring-vault-auto-(\d{8}-\d{6})(?:-\d+)?\.db$/;
const BEFORE_RESTORE_PREFIX = 'wiring-vault-before-restore-';
/** 백업에 함께 넣는 데이터 파일 (사용자 데이터 폴더) */
const AUX_FILES = ['settings.json', 'specs.json', 'connectors.json', 'templates.json'];
const STATE_FILE = 'autobackup-state.json';
const EVERY_HOURS = [0, 1, 4, 8, 24];
const DEFAULTS = { enabled: true, folder: '', keep: 14, everyHours: 4 };

const pad = (n, w = 2) => String(n).padStart(w, '0');
/** 이 PC 시각 기준 YYYYMMDD-HHMMSS */
function stamp(d = new Date()) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}
/** 같은 초에 두 번 만들어도 겹치지 않는 자동 백업 이름 */
function autoName(dir, d = new Date()) {
  const base = `${AUTO_PREFIX}${stamp(d)}`;
  let name = `${base}.db`;
  for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${base}-${i}.db`;
  return name;
}

/** 환경설정(settings.json)의 autoBackup → 쓸 수 있는 값으로 */
function cleanConfig(v) {
  const o = v && typeof v === 'object' ? v : {};
  const keep = Math.round(Number(o.keep));
  return {
    enabled: o.enabled !== false,
    folder: typeof o.folder === 'string' ? o.folder.trim() : '',
    keep: Number.isFinite(keep) ? Math.min(100, Math.max(1, keep)) : DEFAULTS.keep,
    everyHours: EVERY_HOURS.includes(Number(o.everyHours)) ? Number(o.everyHours) : DEFAULTS.everyHours,
  };
}
function readConfig(userData) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    return cleanConfig((raw && (raw.settings || raw).autoBackup) || {});
  } catch {
    return cleanConfig({});
  }
}
const defaultFolder = (userData) => path.join(userData, 'backups');
const folderOf = (cfg, userData) => (cfg.folder ? path.resolve(cfg.folder) : defaultFolder(userData));

function readState(userData) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(userData, STATE_FILE), 'utf8'));
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
function writeState(userData, state) {
  try {
    const f = path.join(userData, STATE_FILE);
    fs.writeFileSync(`${f}.tmp`, JSON.stringify(state, null, 1));
    fs.renameSync(`${f}.tmp`, f);
  } catch {
    /* 상태 기록 실패는 백업 자체와 무관 */
  }
}

/** 폴더의 자동 백업 목록 (새 것부터) */
function listAuto(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => AUTO_RE.test(n));
  } catch {
    return [];
  }
  return names
    .map((name) => {
      const file = path.join(dir, name);
      let size = 0;
      try {
        size = fs.statSync(file).size;
      } catch {
        /* 무시 */
      }
      return { name, file, size, stamp: name.match(AUTO_RE)[1] };
    })
    .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
}

/** 오래된 자동 백업 정리: 새 것 keep 개만 남김. 자동 백업 이름이 아닌 파일은 건드리지 않음 */
function prune(dir, keep) {
  const list = listAuto(dir);
  const removed = [];
  for (const b of list.slice(Math.max(1, keep))) {
    try {
      fs.unlinkSync(b.file);
      removed.push(b.name);
    } catch {
      /* 다음에 다시 */
    }
  }
  return removed;
}

/** 보관함 내용 지문: 도면·버전·프로젝트·사진·설정 중 하나라도 바뀌면 달라짐 (도면 내용은 버전으로) */
function fingerprint(db) {
  const h = crypto.createHash('sha1');
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  const add = (sql) => h.update(JSON.stringify(db.prepare(sql).all()));
  add('SELECT * FROM drawings ORDER BY id');
  add('SELECT drawing_id, ver, created_at, comment, revision, sha1 FROM versions ORDER BY drawing_id, ver');
  add('SELECT COUNT(*) AS n FROM images');
  add('SELECT * FROM meta ORDER BY key');
  if (tables.has('projects')) add('SELECT * FROM projects ORDER BY id');
  return h.digest('hex');
}

/**
 * 백업 만들기: 임시 파일에 VACUUM INTO → 데이터 파일 사본 넣기 → 무결성 확인 → 이름 바꾸기.
 * 중간에 실패하면 임시 파일만 지워지고 기존 백업은 그대로.
 */
function makeBackup(library, target, userData, info = {}) {
  const { DatabaseSync } = require('node:sqlite');
  const tmp = `${target}.partial`;
  try {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    library.backup(tmp);
    const db = new DatabaseSync(tmp);
    try {
      db.exec(`
        DROP TABLE IF EXISTS backup_files;
        DROP TABLE IF EXISTS backup_info;
        CREATE TABLE backup_files (name TEXT PRIMARY KEY, content TEXT NOT NULL, mtime TEXT);
        CREATE TABLE backup_info (key TEXT PRIMARY KEY, value TEXT);
      `);
      const putFile = db.prepare('INSERT INTO backup_files (name, content, mtime) VALUES (?, ?, ?)');
      for (const name of AUX_FILES) {
        const f = path.join(userData, name);
        if (!fs.existsSync(f)) continue;
        putFile.run(name, fs.readFileSync(f, 'utf8'), fs.statSync(f).mtime.toISOString());
      }
      const putInfo = db.prepare('INSERT INTO backup_info (key, value) VALUES (?, ?)');
      putInfo.run('created_at', new Date().toISOString());
      for (const [k, v] of Object.entries(info)) putInfo.run(k, String(v));
      const ok = db.prepare('PRAGMA integrity_check').get()?.integrity_check;
      if (ok !== 'ok') throw new Error(`integrity_check: ${ok}`);
    } finally {
      db.close();
    }
    fs.renameSync(tmp, target);
    return target;
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* 없음 */
    }
    throw err;
  }
}

/**
 * 백업 파일 살펴보기 (되살리기 전): 보관함 파일이 맞는지, 깨지지 않았는지, 무엇이 들었는지.
 * 문제가 있으면 code 가 붙은 Error.
 */
function inspectBackup(file, schemaVersion) {
  const { DatabaseSync } = require('node:sqlite');
  const fail = (code, message) => Object.assign(new Error(message || code), { code });
  if (!fs.existsSync(file)) throw fail('missing');
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
  } catch (e) {
    throw fail('not-db', e.message);
  }
  try {
    let tables;
    try {
      tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    } catch (e) {
      throw fail('not-db', e.message);
    }
    if (!['meta', 'drawings', 'versions', 'images'].every((t) => tables.has(t))) throw fail('not-vault');
    const sv = Number(db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()?.value || 0);
    if (sv > schemaVersion) throw fail('newer');
    const ok = db.prepare('PRAGMA integrity_check').get()?.integrity_check;
    if (ok !== 'ok') throw fail('broken', String(ok));
    const c = db.prepare('SELECT (SELECT COUNT(*) FROM drawings WHERE deleted_at IS NULL) AS drawings, (SELECT COUNT(*) FROM versions) AS versions').get();
    const info = tables.has('backup_info') ? Object.fromEntries(db.prepare('SELECT key, value FROM backup_info').all().map((r) => [r.key, r.value])) : {};
    const aux = tables.has('backup_files') ? db.prepare('SELECT name FROM backup_files ORDER BY name').all().map((r) => r.name) : [];
    const titles = db.prepare('SELECT title FROM drawings WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 5').all().map((r) => r.title);
    return {
      file,
      drawings: Number(c.drawings),
      versions: Number(c.versions),
      titles,
      createdAt: info.created_at || fs.statSync(file).mtime.toISOString(),
      appVersion: info.app_version || '',
      aux,
    };
  } finally {
    db.close();
  }
}

/** 백업 안의 데이터 파일(JSON) 꺼내기 */
function readAux(file) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'backup_files'").get();
    if (!has) return [];
    return db.prepare('SELECT name, content FROM backup_files').all().filter((r) => AUX_FILES.includes(r.name));
  } finally {
    db.close();
  }
}

module.exports = {
  AUTO_PREFIX,
  AUTO_RE,
  AUX_FILES,
  BEFORE_RESTORE_PREFIX,
  EVERY_HOURS,
  DEFAULTS,
  stamp,
  autoName,
  cleanConfig,
  readConfig,
  defaultFolder,
  folderOf,
  readState,
  writeState,
  listAuto,
  prune,
  fingerprint,
  makeBackup,
  inspectBackup,
  readAux,
};
