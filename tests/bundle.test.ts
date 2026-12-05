/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 장비 라이브러리 묶음 파일 (.wdlib) */
import { describe, expect, it } from 'vitest';
import { applyBundle, bundleToFile, contentCounts, parseBundle, previewBundle, type LibraryContent } from '../src/lib/bundle';
import { connectorsToFile } from '../src/lib/connectors';
import { templatesToFile } from '../src/lib/library';
import type { TableType } from '../src/types';
import type { DeviceTemplate } from '../src/templates';
import type { ConnectorDef, DeviceSpec } from '../src/types';

const tpl = (name: string, model: string, ports = 1, key = `user-${name}`): DeviceTemplate => ({
  key,
  category: '내 장비',
  icon: '★',
  user: true,
  defaults: { name, model, category: '카지노', ports: Array.from({ length: ports }, (_, i) => ({ id: `p${i}`, name: `P${i}`, dir: 'io' as const, signal: 'LAN' })) },
});
const spec = (id: string, ver: number, title = id): DeviceSpec => ({ id, ver, title, name: title, data: { model: title, ports: [] }, updatedAt: '2026-11-27' });
const conn = (name: string, pins = 2, id = `c-${name}`): ConnectorDef => ({ id, name, pins: Array.from({ length: pins }, (_, i) => ({ pin: String(i + 1), name: `S${i}` })) });
const demoTable: TableType = { id: 'tt-demo', name: '예시 테이블', kind: 'custom', w: 1800, d: 900, h: 750, seats: 6, felt: '#1f6b4a', pole: false, outline: { points: [[0, 0], [1800, 0], [1800, 450], [900, 900], [0, 450]] } as never };

const mine: LibraryContent = {
  templates: [tpl('엔젤아이 슈', 'BAC-01'), tpl('리더', 'R1')],
  specs: [spec('s-shoe', 1, '슈'), spec('s-shoe', 2, '슈')],
  connectors: [conn('Molex 12P')],
  tableTypes: [demoTable],
};

describe('라이브러리 묶음 (.wdlib)', () => {
  it('내보내기 → 읽기: 고른 종류만, 기본 커넥터는 빠짐, 정보(프로그램·메모) 남김', () => {
    const text = bundleToFile({ ...mine, connectors: [...mine.connectors, { ...conn('RJ45'), builtin: true }] }, ['templates', 'connectors'], { app: '장비 배선도 1.24.0', note: '본사 표준 v3', now: new Date('2026-11-27T00:00:00Z') });
    const b = parseBundle(text);
    expect(contentCounts(b)).toEqual({ templates: 2, specs: 0, connectors: 1, tableTypes: 0 });
    expect(b.info).toMatchObject({ app: '장비 배선도 1.24.0', note: '본사 표준 v3', createdAt: '2026-11-27T00:00:00.000Z' });
    const all = parseBundle(bundleToFile(mine, ['templates', 'specs', 'connectors', 'tableTypes'], { app: 'x' }));
    expect(all.tableTypes[0].outline!.points.length).toBe(demoTable.outline!.points.length);
    expect(all.specs.map((s) => s.ver)).toEqual([1, 2]);
  });

  it('예전 단일 파일도 읽음 (그 종류만 든 묶음), 다른 파일은 거절', () => {
    expect(parseBundle(templatesToFile([tpl('A', 'a')])).info.legacy).toBe('templates');
    expect(parseBundle(connectorsToFile([conn('X')])).connectors.map((c) => c.name)).toEqual(['X']);
    expect(() => parseBundle('{"kind":"wiring-diagram"}')).toThrow(/\.wdlib/);
    expect(() => parseBundle('not json')).toThrow(/JSON/);
  });

  it('미리보기: 추가·변경·같음', () => {
    const incoming: LibraryContent = {
      templates: [tpl('엔젤아이 슈', 'BAC-01', 1, 'other-key'), tpl('리더', 'R1', 3), tpl('새 장비', 'N1')],
      specs: [spec('s-shoe', 2, '슈'), spec('s-shoe', 3, '슈'), spec('s-new', 1, '새 규격')],
      connectors: [conn('Molex 12P', 4, 'other'), conn('Deutsch 6P')],
      tableTypes: [{ ...demoTable, seats: 5 }],
    };
    const pv = previewBundle(mine, incoming);
    expect(pv.templates).toEqual({ added: ['새 장비 · N1'], changed: ['리더 · R1'], same: 1 }); // key만 다른 것은 같음
    expect(pv.specs).toEqual({ added: ['새 규격 v1'], changed: ['슈 v2 → v3'], same: 0 });
    expect(pv.connectors).toEqual({ added: ['Deutsch 6P'], changed: ['Molex 12P'], same: 0 });
    expect(pv.tableTypes).toEqual({ added: [], changed: [demoTable.name], same: 0 });
  });

  it('가져오기: 지금 것 유지 / 덮어쓰기, 고르지 않은 종류는 그대로, 같은 테이블 종류는 사본 안 생김', () => {
    const incoming: LibraryContent = {
      templates: [tpl('리더', 'R1', 3), tpl('새 장비', 'N1')],
      specs: [spec('s-shoe', 3, '슈')],
      connectors: [conn('Molex 12P', 4)],
      tableTypes: [demoTable, { ...demoTable, id: 'tt-other', name: '다른 테이블' }],
    };
    const keep = applyBundle(mine, incoming, ['templates', 'connectors', 'tableTypes'], false);
    expect(keep.next.templates.find((t) => t.defaults.name === '리더')!.defaults.ports).toHaveLength(1);
    expect(keep.next.templates).toHaveLength(3);
    expect(keep.next.connectors[0].pins).toHaveLength(2);
    expect(keep.next.specs).toBe(mine.specs); // 고르지 않음
    expect(keep.next.tableTypes.map((t) => t.name)).toEqual([demoTable.name, '다른 테이블']);
    expect(keep.counts.templates).toEqual({ added: 1, replaced: 0 });

    const over = applyBundle(mine, incoming, ['templates', 'specs', 'connectors'], true);
    const reader = over.next.templates.find((t) => t.defaults.name === '리더')!;
    expect([reader.defaults.ports.length, reader.key]).toEqual([3, 'user-리더']); // 내용은 새것, 키는 지금 것
    expect(over.next.connectors[0]).toMatchObject({ id: 'c-Molex 12P' });
    expect(over.next.connectors[0].pins).toHaveLength(4);
    expect(over.next.specs.map((s) => s.ver).sort()).toEqual([1, 2, 3]); // 규격 버전은 쌓임
    expect(over.counts).toMatchObject({ templates: { added: 1, replaced: 1 }, specs: { added: 0, replaced: 1 }, connectors: { added: 0, replaced: 1 } });
  });
});

describe('라이브러리 묶음: 기종 코드로 같은 기종 (v1.25)', () => {
  it('id가 달라도 기종 코드가 같으면 같은 기종: 같으면 "같음", 다르면 "변경" → 덮어쓰면 지금 기종의 새 버전', () => {
    const local = { ...spec('s-local', 1, '리더'), info: { code: 'R1' } };
    const remote = { ...spec('s-remote', 1, '리더'), info: { code: 'r1' } };
    const cur: LibraryContent = { templates: [], specs: [local], connectors: [], tableTypes: [] };
    expect(previewBundle(cur, { ...cur, specs: [{ ...remote, info: { code: 'R1' } }] }).specs).toMatchObject({ added: [], changed: [], same: 1 });
    const changed = { ...remote, data: { ...remote.data, model: 'R1-B' } };
    const pv = previewBundle(cur, { ...cur, specs: [changed] }).specs;
    expect([pv.added.length, pv.changed.length]).toEqual([0, 1]);
    const keep = applyBundle(cur, { ...cur, specs: [changed] }, ['specs'], false);
    expect(keep.next.specs).toHaveLength(1);
    const over = applyBundle(cur, { ...cur, specs: [changed] }, ['specs'], true);
    expect([...over.next.specs].sort((a, b) => a.ver - b.ver).map((s) => [s.id, s.ver, s.data.model])).toEqual([['s-local', 1, local.data.model], ['s-local', 2, 'R1-B']]);
  });
});
