/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 장비 라이브러리 (v1.25): 관리 항목, 기종 코드, 템플릿 변환, CSV, 단종·대체 */
import { describe, expect, it } from 'vitest';
import { importLibraryCsv, libraryToCsv, parsePortsSummary, portsSummary } from '../src/lib/libraryCsv';
import { templatesToSpecs } from '../src/lib/migrate';
import { bumpSpec, cleanSpecInfo, discontinuedDevices, fillCodes, latestSpecs, parseSpecFile, patchSpecInfo, specsToFile, specToTemplate, suggestCode } from '../src/lib/specs';
import { withoutPurchase } from '../src/lib/bundle';
import type { DeviceTemplate } from '../src/templates';
import type { DeviceNode, DeviceSpec, Port } from '../src/types';

const port = (id: string, dir: Port['dir'], signal: string): Port => ({ id, name: id, dir, signal });
const spec = (id: string, ver: number, extra: Partial<DeviceSpec> = {}): DeviceSpec => ({
  id, ver, title: `기종 ${id}`, name: `장비 ${id}`, updatedAt: '2026-11-27',
  data: { model: `M-${id}`, category: '카지노', ports: [port('h', 'out', 'HDMI'), port('l', 'io', 'LAN')] }, ...extra,
});
const tpl = (name: string, model: string, label?: string): DeviceTemplate => ({
  key: `user-${name}`, category: '내 장비', icon: '★', user: true, ...(label ? { label } : {}),
  defaults: { name, model, category: 'PC·주변기기', ports: [port('u', 'in', 'USB')] },
});

describe('관리 항목·기종 코드', () => {
  it('관리 항목 검사: 빈 칸·이상한 값은 뺌, 없으면 undefined', () => {
    expect(cleanSpecInfo({ code: ' A-1 ', price: -5, weightKg: 3.2, status: 'gone', discontinuedAt: '2026/1/1', supplier: '' })).toEqual({ code: 'A-1', weightKg: 3.2 });
    expect(cleanSpecInfo({ status: 'discontinued', discontinuedAt: '2026-12-31' })).toEqual({ status: 'discontinued', discontinuedAt: '2026-12-31' });
    expect(cleanSpecInfo({})).toBeUndefined();
    // 규격 파일 읽을 때도 같은 검사
    const [s] = parseSpecFile(specsToFile([spec('a', 1, { info: { code: 'X', price: Number.NaN } as never })]));
    expect(s.info).toEqual({ code: 'X' });
  });

  it('기종 코드 제안: 제조사-모델 대문자, 겹치면 -2', () => {
    expect(suggestCode('Angel', 'BAC-01', '슈')).toBe('ANGEL-BAC01');
    expect(suggestCode('Angel', 'BAC-01', '슈', ['angel-bac01'])).toBe('ANGEL-BAC01-2');
    expect(suggestCode(undefined, '', '전원 분배기')).toBe('전원분배기');
    const filled = fillCodes([spec('a', 1, { maker: 'TFS' }), spec('a', 2, { maker: 'TFS' }), spec('b', 1, { info: { code: 'KEEP' } })]);
    expect(filled.filter((s) => s.id === 'a').map((s) => s.info?.code)).toEqual(['TFS-MA', 'TFS-MA']);
    expect(filled.find((s) => s.id === 'b')!.info!.code).toBe('KEEP');
  });

  it('관리 항목 고치기는 모든 버전에, 장비 항목 고치기는 새 버전', () => {
    const list = [spec('a', 1), spec('a', 2)];
    const p = patchSpecInfo(list, 'a', { supplier: '○○상사', price: 1250000 });
    expect(p.map((s) => [s.ver, s.info?.supplier])).toEqual([[1, '○○상사'], [2, '○○상사']]);
    const b = bumpSpec(p, 'a', { category: '네트워크/전원', size3d: { w: 200, h: 120, d: 450 } });
    const top = latestSpecs(b).get('a')!;
    expect([top.ver, top.data.category, top.data.size3d, top.info?.supplier]).toEqual([3, '네트워크/전원', { w: 200, h: 120, d: 450 }, '○○상사']);
    expect(bumpSpec(b, 'a', { category: '네트워크/전원' })).toBe(b); // 같으면 그대로
  });

  it('구매 정보 빼기 (외부 업체용)', () => {
    const [s] = withoutPurchase([spec('a', 1, { info: { code: 'A', supplier: 'S', price: 10 } })]);
    expect(s.info).toEqual({ code: 'A' });
  });

  it('규격 → 팔레트: 대분류 묶음, 고치기 가능, 아이콘·크기가 장비로', () => {
    const t = specToTemplate(spec('a', 2, { data: { model: 'M', category: '카지노', icon: '♠', size3d: { w: 1, h: 2, d: 3 }, ports: [] } }));
    expect([t.key, t.category, t.user, t.icon, t.defaults.spec]).toEqual(['spec:a', '카지노', true, '♠', { id: 'a', ver: 2 }]);
    expect(t.defaults.size3d).toEqual({ w: 1, h: 2, d: 3 });
  });
});

describe('템플릿 → 장비 라이브러리 변환', () => {
  it('템플릿마다 규격 v1, 이름+모델이 같은 기종이 있으면 합침, 코드 채움', () => {
    const have = [spec('a', 1, { name: '리더', data: { model: 'R1', category: '카지노', ports: [] } })];
    const r = templatesToSpecs([tpl('리더', 'R1'), tpl('키보드', 'K1', '사무용 키보드'), tpl('마우스', 'MS1')], have);
    expect([r.added, r.merged]).toEqual([2, 1]);
    const latest = [...latestSpecs(r.specs).values()];
    expect(latest.map((s) => s.title).sort()).toEqual(['기종 a', '마우스 MS1', '사무용 키보드']);
    const kb = latest.find((s) => s.title === '사무용 키보드')!;
    expect([kb.ver, kb.name, kb.data.category, kb.data.icon, kb.data.ports!.length, !!kb.info?.code]).toEqual([1, '키보드', 'PC·주변기기', '★', 1, true]);
    expect(new Set(latest.map((s) => s.id)).size).toBe(3);
  });
});

describe('장비 라이브러리 CSV', () => {
  it('포트 한 칸 표기 ↔ 포트', () => {
    expect(portsSummary([port('a', 'out', 'HDMI'), port('b', 'out', 'HDMI'), port('c', 'io', 'LAN')])).toBe('HDMI 출력×2, LAN 양방향×1');
    const p = parsePortsSummary('HDMI 출력×2, lan io x1, 이상한것');
    expect(p.ports.map((x) => [x.name, x.dir, x.signal])).toEqual([['HDMI 출력 1', 'out', 'HDMI'], ['HDMI 출력 2', 'out', 'HDMI'], ['LAN 양방향', 'io', 'LAN']]);
    expect(p.errors).toEqual(['이상한것']);
  });

  it('내보내기 → 그대로 가져오면 바뀐 것 없음, 구매 정보 빼기', () => {
    const list = fillCodes([spec('a', 1, { maker: 'Angel', info: { supplier: 'S', price: 1000, status: 'discontinued', replacedBy: 'b' } }), spec('b', 1)]);
    const csv = libraryToCsv(list);
    expect(csv.startsWith('\uFEFF"기종코드","규격이름"')).toBe(true);
    expect(csv).toContain('단종');
    expect(csv).toContain('HDMI 출력×1, LAN 양방향×1');
    const r = importLibraryCsv(csv, list);
    expect([r.added, r.updated, r.versioned, r.errors]).toEqual([[], [], [], []]);
    expect(csv).toContain('"S","1000"');
    expect(libraryToCsv(list, false)).not.toContain('"S","1000"');
  });

  it('가져오기: 코드로 찾아 관리 항목 반영, 장비 항목 바뀌면 새 버전, 새 코드는 새 기종(포트 포함), 대체 기종 코드 연결, 잘못된 숫자 알림', () => {
    const list = fillCodes([spec('a', 1, { maker: 'Angel' })]);
    const code = list[0].info!.code!;
    const csv = [
      '기종코드,규격이름,제조사,모델,대분류,포트,공급사,단가,상태,대체기종코드,가로mm,높이mm,깊이mm',
      `${code},기종 a,Angel,M-a,카지노,,새상사,"1,250,000",단종,NEW-1,,,`,
      'NEW-1,새 리더,TFS,R2,카지노,"LAN 양방향×1, POWER 입력",,,,,120,80,200',
      'BAD-1,불량,,,,,,abc,,,,,',
    ].join('\n');
    const r = importLibraryCsv(csv, list);
    const latest = latestSpecs(r.list);
    const a = latest.get('a')!;
    expect([a.ver, a.info?.supplier, a.info?.price, a.info?.status]).toEqual([1, '새상사', 1250000, 'discontinued']);
    const nw = [...latest.values()].find((s) => s.info?.code === 'NEW-1')!;
    expect([nw.title, nw.maker, nw.data.ports!.length, nw.data.size3d]).toEqual(['새 리더', 'TFS', 2, { w: 120, h: 80, d: 200 }]);
    expect(a.info?.replacedBy).toBe(nw.id);
    expect(r.errors.join()).toMatch(/3번째 줄|4번째 줄/);
    expect(r.errors.some((e) => e.includes('단가'))).toBe(true);
    expect(r.added).toEqual(['새 리더']);
    // 대분류를 바꾸면 새 버전
    const r2 = importLibraryCsv(`기종코드,대분류\n${code},네트워크/전원`, r.list);
    expect(r2.versioned).toEqual(['기종 a v2']);
  });

  it('첫 줄에 기종코드·규격이름이 없으면 거절', () => {
    expect(() => importLibraryCsv('a,b\n1,2', [])).toThrow(/기종코드/);
  });
});

describe('단종 기종 장비', () => {
  it('도면에서 단종 기종 장비와 대체 기종 찾기 (대체도 단종이면 없음)', () => {
    const list = [spec('a', 1, { info: { status: 'discontinued', replacedBy: 'b' } }), spec('b', 1), spec('c', 1, { info: { status: 'discontinued', replacedBy: 'd' } }), spec('d', 1, { info: { status: 'discontinued' } })];
    const node = (id: string, sid: string): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports: [], spec: { id: sid, ver: 1 } } });
    const r = discontinuedDevices([node('n1', 'a'), node('n2', 'b'), node('n3', 'c')], latestSpecs(list));
    expect(r.map((x) => [x.node.id, x.replacement?.id ?? null])).toEqual([['n1', 'b'], ['n3', null]]);
  });
});
