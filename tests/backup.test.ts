/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 보관함 자동 백업 (v1.31): 이름·정리·설정값, 지문, 백업 만들기·살펴보기·데이터 파일 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const bk = require('../electron/backup.cjs');
const { Library, SCHEMA_VERSION } = require('../electron/library.cjs');

let dir: string;
let lib: InstanceType<typeof Library> | null = null;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-bk-'));
});
afterEach(() => {
  lib?.close();
  lib = null;
  fs.rmSync(dir, { recursive: true, force: true });
});
const doc = (title: string, n = 1) => JSON.stringify({ version: 8, title, meta: {}, racks: [], zones: [], pages: [{ id: 'p', name: '1' }], nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, type: 'device', position: { x: 0, y: 0 }, data: { name: `장비${i}`, ports: [] } })), edges: [] });
const openLib = () => (lib = new Library(path.join(dir, 'ud', 'library.db')));

describe('설정값·이름·정리', () => {
  it('설정 정리: 기본값, 범위 밖 값', () => {
    expect(bk.cleanConfig(undefined)).toEqual({ enabled: true, folder: '', keep: 14, everyHours: 4 });
    expect(bk.cleanConfig({ enabled: false, folder: ' D:\\백업 ', keep: 500, everyHours: 3 })).toEqual({ enabled: false, folder: 'D:\\백업', keep: 100, everyHours: 4 });
    expect(bk.cleanConfig({ keep: 0, everyHours: 0 })).toMatchObject({ keep: 1, everyHours: 0 });
  });
  it('환경설정 파일에서 읽기, 없거나 깨지면 기본값', () => {
    const ud = path.join(dir, 'ud');
    fs.mkdirSync(ud);
    expect(bk.readConfig(ud).enabled).toBe(true);
    fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({ kind: 'wiring-diagram-settings', settings: { autoBackup: { enabled: false, keep: 3 } } }));
    expect(bk.readConfig(ud)).toMatchObject({ enabled: false, keep: 3 });
    fs.writeFileSync(path.join(ud, 'settings.json'), '{깨짐');
    expect(bk.readConfig(ud).enabled).toBe(true);
    expect(bk.folderOf(bk.cleanConfig({}), ud)).toBe(path.join(ud, 'backups'));
  });
  it('이름: 시각, 같은 초면 -2', () => {
    const d = new Date(2026, 11, 6, 9, 5, 7);
    expect(bk.autoName(dir, d)).toBe('wiring-vault-auto-20261206-090507.db');
    fs.writeFileSync(path.join(dir, 'wiring-vault-auto-20261206-090507.db'), '');
    expect(bk.autoName(dir, d)).toBe('wiring-vault-auto-20261206-090507-2.db');
  });
  it('정리: 새 것 N개만, 다른 파일은 건드리지 않음, 최소 1개', () => {
    const names = ['20261201-010101', '20261203-010101', '20261202-010101', '20261204-010101'].map((s) => `wiring-vault-auto-${s}.db`);
    for (const n of [...names, '내 백업.db', 'wiring-vault-before-restore-20261201-000000.db']) fs.writeFileSync(path.join(dir, n), 'x');
    expect(bk.listAuto(dir).map((b: { stamp: string }) => b.stamp)).toEqual(['20261204-010101', '20261203-010101', '20261202-010101', '20261201-010101']);
    expect(bk.prune(dir, 2).sort()).toEqual([names[0], names[2]].sort());
    expect(fs.readdirSync(dir).sort()).toEqual(['wiring-vault-auto-20261203-010101.db', 'wiring-vault-auto-20261204-010101.db', 'wiring-vault-before-restore-20261201-000000.db', '내 백업.db'].sort());
    bk.prune(dir, 0);
    expect(bk.listAuto(dir)).toHaveLength(1);
    expect(bk.listAuto(path.join(dir, '없는 폴더'))).toEqual([]);
  });
});

describe('보관함 백업', () => {
  it('지문: 저장·메모·삭제·프로젝트가 바뀌면 달라지고, 그대로면 같음', () => {
    const L = openLib();
    const f0 = L.fingerprint();
    expect(L.fingerprint()).toBe(f0);
    const r = L.save(doc('A'), { author: 'a' });
    const f1 = L.fingerprint();
    expect(f1).not.toBe(f0);
    L.setComment(r.id, 1, '메모');
    const f2 = L.fingerprint();
    expect(f2).not.toBe(f1);
    L.remove(r.id);
    expect(L.fingerprint()).not.toBe(f2);
  });
  it('만들기 → 살펴보기: 도면·버전 수, 데이터 파일, 무결성. 원본은 그대로', () => {
    const L = openLib();
    const ud = path.join(dir, 'ud');
    L.save(doc('메인홀'), { author: 'a' });
    const r2 = L.save(doc('장비실'), { author: 'a' });
    L.save(JSON.stringify({ ...JSON.parse(doc('장비실', 2)), meta: { docId: r2.id } }), { author: 'a' });
    fs.writeFileSync(path.join(ud, 'specs.json'), '{"kind":"specs","list":[1]}');
    fs.writeFileSync(path.join(ud, 'settings.json'), '{"kind":"wiring-diagram-settings","settings":{}}');
    const before = L.fingerprint();
    const out = path.join(dir, 'b', 'x.db');
    fs.mkdirSync(path.dirname(out));
    bk.makeBackup(L, out, ud, { app_version: '1.31.0' });
    expect(fs.existsSync(`${out}.partial`)).toBe(false);
    const info = bk.inspectBackup(out, SCHEMA_VERSION);
    expect(info).toMatchObject({ drawings: 2, appVersion: '1.31.0', aux: ['settings.json', 'specs.json'] });
    expect(info.versions).toBeGreaterThanOrEqual(2);
    expect(info.titles).toEqual(expect.arrayContaining(['메인홀', '장비실']));
    expect(bk.readAux(out).find((f: { name: string }) => f.name === 'specs.json').content).toContain('"list":[1]');
    expect(L.fingerprint()).toBe(before);
    // 백업을 다시 백업해도 (되살린 보관함) 표가 겹치지 않음
    const L2 = new Library(out);
    const out2 = path.join(dir, 'b', 'y.db');
    bk.makeBackup(L2, out2, ud);
    L2.close();
    expect(bk.inspectBackup(out2, SCHEMA_VERSION).drawings).toBe(2);
  });
  it('살펴보기: 없는 파일, 보관함 아님, 깨진 파일, 더 새 버전', () => {
    const code = (f: string) => {
      try {
        bk.inspectBackup(f, SCHEMA_VERSION);
        return 'ok';
      } catch (e) {
        return (e as { code: string }).code;
      }
    };
    expect(code(path.join(dir, 'none.db'))).toBe('missing');
    fs.writeFileSync(path.join(dir, 'text.db'), '보관함 아님 '.repeat(100));
    expect(code(path.join(dir, 'text.db'))).toBe('not-db');
    const { DatabaseSync } = require('node:sqlite');
    const other = new DatabaseSync(path.join(dir, 'other.db'));
    other.exec('CREATE TABLE t (a)');
    other.close();
    expect(code(path.join(dir, 'other.db'))).toBe('not-vault');
    const L = openLib();
    L.setMeta('schema_version', String(SCHEMA_VERSION + 1));
    const out = path.join(dir, 'newer.db');
    L.backup(out);
    expect(code(out)).toBe('newer');
  });
  it('상태 파일 읽기·쓰기', () => {
    const ud = path.join(dir, 'ud');
    fs.mkdirSync(ud, { recursive: true });
    expect(bk.readState(ud)).toEqual({});
    bk.writeState(ud, { lastAt: '2026-12-06T00:00:00.000Z', fingerprint: 'abc' });
    expect(bk.readState(ud)).toEqual({ lastAt: '2026-12-06T00:00:00.000Z', fingerprint: 'abc' });
  });
});
