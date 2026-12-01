/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 다국어 (v1.28): 번역·자리표시자, 언어가 달라도 CSV 주고받기 */
import { afterEach, describe, expect, it } from 'vitest';
import { catalogOf, LANGS, tr, useLangForTests } from '../src/i18n';
import { canonHeader, importLibraryCsv, libraryToCsv, parsePortsSummary } from '../src/lib/libraryCsv';
import { importCableCsv } from '../src/lib/csvImport';
import type { DeviceSpec } from '../src/types';

afterEach(() => useLangForTests('ko'));

const spec: DeviceSpec = {
  id: 's1',
  ver: 1,
  title: '리더',
  name: '리더',
  maker: 'ACME',
  data: { model: 'R1', category: '카지노', ports: [{ id: 'p1', name: 'HDMI 출력', dir: 'out', signal: 'HDMI' }, { id: 'p2', name: 'LAN', dir: 'io', signal: 'LAN' }] },
  info: { code: 'ACME-R1', status: 'discontinued' },
  updatedAt: '2026-11-30',
};

describe('번역', () => {
  it('한국어는 원문, 영어는 카탈로그, 없으면 원문으로', () => {
    expect(tr('도면 보관함')).toBe('도면 보관함');
    useLangForTests('en');
    expect(tr('도면 보관함')).toBe('Drawing vault');
    expect(tr('카탈로그에 없는 글')).toBe('카탈로그에 없는 글');
  });
  it('자리표시자: 번호·이름, 없는 자리는 그대로', () => {
    useLangForTests('en');
    expect(tr('도면 {0}개를 옮겼습니다', { 0: 3 })).toBe('Moved 3 drawings');
    expect(tr('{a} 와 {b}', { a: 1 })).toBe('1 와 {b}');
  });
  it('모든 언어 카탈로그: 자리표시자 개수가 원문과 같음', () => {
    for (const l of LANGS) {
      const c = catalogOf(l.code);
      if (!c) continue;
      const bad = Object.entries(c).filter(([k, v]) => (k.match(/\{\d+\}/g) ?? []).sort().join() !== (v.match(/\{\d+\}/g) ?? []).sort().join());
      expect(bad.map(([k]) => k)).toEqual([]);
    }
  });
});

describe('언어가 달라도 CSV 주고받기', () => {
  it('영어로 내보낸 장비 라이브러리 CSV를 한국어 화면에서 가져옴 (열 이름·상태·포트 표기)', () => {
    useLangForTests('en');
    const csv = libraryToCsv([spec]);
    expect(csv.split('\r\n')[0]).toContain('"Model code"');
    expect(csv).toContain('Discontinued');
    useLangForTests('ko');
    const r = importLibraryCsv(csv.replace('"HDMI 출력×1', '"HDMI Output×1'), []);
    expect(r.errors).toEqual([]);
    expect(r.list).toHaveLength(1);
    expect(r.list[0]).toMatchObject({ info: { code: 'ACME-R1', status: 'discontinued' }, data: { model: 'R1', category: '카지노' } });
  });
  it('열 이름 맞추기: 한국어·영어·공백·대소문자', () => {
    expect(canonHeader('기종 코드')).toBe('기종코드');
    expect(canonHeader('model CODE')).toBe('기종코드');
    expect(canonHeader('Weight kg')).toBe('무게kg');
  });
  it('포트 표기: 입력/출력/양방향을 두 언어로', () => {
    const p = parsePortsSummary('HDMI Output×2, LAN 양방향×1, USB input');
    expect(p.errors).toEqual([]);
    expect(p.ports.map((x) => x.dir)).toEqual(['out', 'out', 'io', 'in']);
  });
  it('케이블 목록 CSV: 영어 열 이름과 한국어 신호 이름', () => {
    const text = 'Cable No.,Signal,From device,From port,To device,To port\nC-001,전원,A,PWR OUT,B,PWR IN\n';
    const r = importCableCsv(text, [], [], 'p1');
    expect(r.edges).toHaveLength(1);
    expect(r.edges[0].data!.signal).toBe('POWER');
  });
});
