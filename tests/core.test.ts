/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { describe, expect, it } from 'vitest';
import { emptyDoc, parseDoc, serialize } from '../src/lib/doc';
import { cableRows, deviceRows, maxCableNum, nextCableNo, rowsToCsv } from '../src/lib/graph';
import { decodeText, importCableCsv, parseCsv } from '../src/lib/csvImport';
import { buildPaste, copySelection } from '../src/lib/clipboard';
import { patchChains, renumberPatchChains, traceSignalPath } from '../src/lib/patch';
import { canPlace, findFreeU, unplaceInvalid } from '../src/lib/racks';
import { swapDevice } from '../src/lib/swap';
import { mergeTemplates, parseTemplateFile, templateFromNode, templatesToFile } from '../src/lib/library';
import { labelMode, pinPosition, shortLabel } from '../src/lib/panel';
import { BUILTIN_TEMPLATES, makeNode } from '../src/templates';
import { sampleDiagram } from '../src/sample';
import type { CableEdge, DeviceNode, Port } from '../src/types';

const edge = (id: string, s: string, sh: string, t: string, th: string, cableNo = 'C-001', signal = 'HDMI'): CableEdge => ({
  id, source: s, sourceHandle: sh, target: t, targetHandle: th,
  data: { cableNo, signal, cableType: '', connectorA: '', connectorB: '', lengthM: null, note: '' },
});

describe('파일 열기·변환 (doc)', () => {
  it('샘플 도면 저장 → 열기 왕복이 같다', () => {
    const d = sampleDiagram();
    expect(parseDoc(serialize(d))).toEqual(d);
  });
  it('v1 파일을 v7로 변환', () => {
    const v1 = { version: 1, title: 't', nodes: [{ id: 'a', type: 'device', position: { x: 0, y: 0 }, data: { name: 'A', model: '', location: '', category: '', ports: [{ id: 'o', name: 'O', dir: 'out', signal: 'HDMI' }, { id: 'i', name: 'I', dir: 'in', signal: 'HDMI' }] } }], edges: [{ id: 'e', source: 'a', sourceHandle: 'o', target: 'a', targetHandle: 'i', data: { cableNo: 'C-001', length: '5m', signal: 'HDMI' } }] };
    const d = parseDoc(JSON.stringify(v1));
    expect(d.version).toBe(8);
    expect(d.edges[0].data!.lengthM).toBe(5);
    expect(d.pages.length).toBe(1);
    expect(d.nodes[0].data.pageId).toBe(d.pages[0].id);
    expect(d.zones).toEqual([]);
    expect(d.racks).toEqual([]);
  });
  it('미래 버전은 거부', () => {
    expect(() => parseDoc(JSON.stringify({ ...emptyDoc(), version: 9 }))).toThrow(/버전/);
  });
  it('JSON이 아닌 파일은 한글 오류', () => {
    expect(() => parseDoc('hello')).toThrow(/배선도 파일/);
  });
  it('장비 data/ports가 없는 손상 파일도 열린다', () => {
    const bad = { ...emptyDoc(), nodes: [{ id: 'x', position: { x: 0, y: 0 } }, { id: 'y', type: 'device', position: { x: 0, y: 0 }, data: { name: 'Y' } }], edges: [] };
    const d = parseDoc(JSON.stringify(bad));
    expect(d.nodes.every((n) => Array.isArray(n.data.ports))).toBe(true);
  });
  it('없는 장비를 가리키는 케이블·data 없는 케이블은 정리', () => {
    const doc = sampleDiagram();
    const bad = { ...doc, edges: [...doc.edges, edge('ghost', 'nope', 'x', 'mp1', 'y'), { id: 'nodata', source: 'mp1', sourceHandle: 'out-hdmi-1', target: 'mx1', targetHandle: 'in-hdmi-1' }] };
    const d = parseDoc(JSON.stringify(bad));
    expect(d.edges.find((e) => e.id === 'ghost')).toBeUndefined();
    expect(d.edges.every((e) => e.data && typeof e.data.cableNo === 'string')).toBe(true);
  });
  it('구역은 있는 페이지 것만', () => {
    const d = parseDoc(JSON.stringify({ ...emptyDoc(), zones: [{ id: 'z', pageId: 'nope', label: '', x: 0, y: 0, w: 200, h: 200, color: '#000' }] }));
    expect(d.zones).toEqual([]);
  });
});

describe('케이블 번호', () => {
  it('다음 번호', () => {
    expect(nextCableNo([edge('a', 'x', 'o', 'y', 'i', 'C-009')])).toBe('C-010');
    expect(nextCableNo([])).toBe('C-001');
  });
  it('패치 접미사 -A 는 숫자로 보지 않음', () => {
    expect(maxCableNum([edge('a', 'x', 'o', 'y', 'i', 'C-005-B')])).toBe(5);
  });
  it('사용자 번호 형식(예: HDMI-12-3)에서 엉뚱하게 큰 번호를 만들지 않음', () => {
    expect(maxCableNum([edge('a', 'x', 'o', 'y', 'i', 'C-2026-01')])).toBeLessThan(10000);
  });
});

describe('케이블·장비 목록', () => {
  const d = sampleDiagram();
  it('케이블 행 수 = 케이블 수, 번호 순', () => {
    const rows = cableRows(d.nodes, d.edges, d.pages);
    expect(rows.length).toBe(d.edges.length);
    expect(rows.map((r) => r.cableNo)).toEqual([...rows.map((r) => r.cableNo)].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })));
  });
  it('CSV는 BOM + 따옴표 이스케이프', () => {
    const rows = cableRows(d.nodes, d.edges, d.pages);
    rows[0].note = '그는 "좋다"고';
    const csv = rowsToCsv(rows);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"그는 ""좋다""고"');
  });
  it('CSV 수식 주입 방지 (=,+,@ 로 시작하는 칸)', () => {
    const rows = cableRows(d.nodes, d.edges, d.pages);
    rows[0].note = '=HYPERLINK("http://x")';
    expect(rowsToCsv(rows)).not.toContain('"=HYPERLINK');
  });
  it('장비 행', () => {
    expect(deviceRows(d.nodes, d.racks, d.pages).length).toBe(d.nodes.length);
  });
});

describe('CSV 가져오기', () => {
  it('쉼표/탭/세미콜론 구분자, 따옴표 안 줄바꿈', () => {
    expect(parseCsv('a,b\n1,"x\ny"')).toEqual([['a', 'b'], ['1', 'x\ny']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('UTF-8 BOM 제거', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41]))).toBe('A');
  });
  it('EUC-KR(엑셀 기본) 판별', () => {
    // "장비" in CP949
    expect(decodeText(new Uint8Array([0xc0, 0xe5, 0xba, 0xf1]))).toBe('장비');
  });
  it('엑셀 "유니코드 텍스트"(UTF-16LE) 판별', () => {
    const s = '출발 장비\t출발 포트';
    const buf = new Uint8Array(2 + s.length * 2);
    buf[0] = 0xff; buf[1] = 0xfe;
    for (let i = 0; i < s.length; i++) { buf[2 + i * 2] = s.charCodeAt(i) & 0xff; buf[3 + i * 2] = s.charCodeAt(i) >> 8; }
    expect(decodeText(buf)).toBe(s);
  });
  it('장비·포트·케이블 생성, 같은 입력 포트 중복은 건너뜀', () => {
    const csv = '출발 장비,출발 포트,도착 장비,도착 포트,신호,길이\nPC,HDMI 1,MON,HDMI IN,HDMI,3\nPC2,HDMI 1,MON,HDMI IN,HDMI,2';
    const r = importCableCsv(csv, [], [], 'p9');
    expect(r.stats.cables).toBe(1);
    expect(r.stats.skipped.length).toBe(1);
    expect(r.newNodes.length).toBe(3);
    expect(r.edges[0].data!.lengthM).toBe(3);
  });
  it('길이 소수점 쉼표(1,5)는 1.5m', () => {
    const csv = '출발 장비;출발 포트;도착 장비;도착 포트;길이\nA;o;B;i;1,5';
    expect(importCableCsv(csv, [], [], 'p').edges[0].data!.lengthM).toBe(1.5);
  });
  it('기존 장비의 양방향(IO) 포트를 그대로 사용', () => {
    const n: DeviceNode = { id: 'n1', type: 'device', position: { x: 0, y: 0 }, data: { name: 'BP', model: '', location: '', category: '', ports: [{ id: 'j38', name: 'ETH0', dir: 'io', signal: 'LAN' }] } };
    const r = importCableCsv('출발 장비,출발 포트,도착 장비,도착 포트,신호\nBP,ETH0,SW,P1,LAN', [n], [], 'p');
    expect(r.edges[0].sourceHandle).toBe('j38');
    expect(r.updatedNodes.length).toBe(0);
  });
  it('필수 열이 없으면 한글 오류', () => {
    expect(() => importCableCsv('a,b\n1,2', [], [], 'p')).toThrow(/필수 열/);
  });
});

describe('복사·붙여넣기', () => {
  it('새 id, 케이블 번호 새로, 랙 자리·시리얼은 복사하지 않음', () => {
    const d = sampleDiagram();
    const nodes = d.nodes.map((n) => ({ ...n, selected: n.id === 'mp1' || n.id === 'mx1', data: n.id === 'mp1' ? { ...n.data, serial: 'SN1', assetNo: 'A1', ip: '10.0.0.1' } : n.data }));
    expect(copySelection(nodes, d.edges)).toBe(2);
    const p = buildPaste(d.edges)!;
    expect(p.nodes.map((n) => n.id)).not.toContain('mp1');
    expect(p.edges.length).toBe(1);
    expect(p.edges[0].data!.cableNo).toBe(nextCableNo(d.edges));
    const mp = p.nodes.find((n) => n.data.name === nodes.find((x) => x.id === 'mp1')!.data.name)!;
    expect(mp.data.rackId ?? null).toBeNull();
    expect(mp.data.serial ?? '').toBe('');
  });
});

describe('패치 패널', () => {
  it('경로 묶음과 A/B 번호', () => {
    const src = makeNode('pc', 'src', 0, 0);
    const pp = makeNode('patch-hdmi', 'pp', 0, 0);
    const dst = makeNode('monitor', 'dst', 0, 0);
    const inP = pp.data.ports.filter((p) => p.dir === 'in')[2];
    const outP = pp.data.ports.filter((p) => p.dir === 'out')[2];
    const es = [edge('e1', 'src', src.data.ports[0].id, 'pp', inP.id, 'C-007'), edge('e2', 'pp', outP.id, 'dst', dst.data.ports[0].id, 'C-008')];
    expect(patchChains([src, pp, dst], es).length).toBe(1);
    const r = renumberPatchChains([src, pp, dst], es);
    expect(r.edges.map((e) => e.data!.cableNo)).toEqual(['C-007-A', 'C-007-B']);
    const t = traceSignalPath('src', es, [src, pp, dst]);
    expect([...t.nodeIds].sort()).toEqual(['dst', 'pp', 'src']);
  });
});

describe('랙', () => {
  const rack = { id: 'r', name: '랙1', location: '', heightU: 10 };
  const at = (id: string, u: number, h: number): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports: [], rackId: 'r', rackU: u, heightU: h } });
  it('겹침·범위', () => {
    const ns = [at('a', 5, 2)];
    expect(canPlace(rack, 6, 1, ns).ok).toBe(false);
    expect(canPlace(rack, 7, 1, ns).ok).toBe(true);
    expect(canPlace(rack, 10, 2, ns).ok).toBe(false);
    expect(findFreeU(rack, 2, ns)).toBe(9);
  });
  it('높이를 줄이면 벗어난 장비는 랙에서 뺌', () => {
    const out = unplaceInvalid([at('a', 9, 2)], [{ ...rack, heightU: 8 }]);
    expect(out[0].data.rackId).toBeNull();
  });
});

describe('장비 교체·템플릿', () => {
  it('교체 시 같은 이름·신호 포트로 케이블 유지', () => {
    const a = makeNode('media-player', 'a', 0, 0);
    const mx = makeNode('matrix', 'mx', 0, 0);
    const es = [edge('e', 'a', a.data.ports[0].id, 'mx', mx.data.ports[0].id)];
    const r = swapDevice(a, BUILTIN_TEMPLATES.find((t) => t.key === 'pc')!, es);
    expect(r.kept).toBe(1);
  });
  it('템플릿 파일 왕복, 사진 포함', () => {
    const n = makeNode('pc', 'a', 0, 0);
    n.data.panel = { image: 'data:image/png;base64,AAAA', w: 10, h: 10, pins: { [n.data.ports[0].id]: { x: 0.1, y: 0.2 } } };
    n.data.panelView = true;
    const t = templateFromNode(n);
    const back = parseTemplateFile(templatesToFile([t]));
    expect(back[0].defaults.panel?.pins).toEqual(n.data.panel.pins);
    expect(mergeTemplates([t], back).length).toBe(1);
  });
  it('잘못된 템플릿 파일은 거부', () => {
    expect(() => parseTemplateFile('{"a":1}')).toThrow();
  });
});

describe('실물 포트 배치', () => {
  it('가까운 가장자리로 연결선 방향', () => {
    expect(pinPosition({ x: 0.05, y: 0.5 })).toBe('left');
    expect(pinPosition({ x: 0.95, y: 0.5 })).toBe('right');
    expect(pinPosition({ x: 0.5, y: 0.02 })).toBe('top');
    expect(pinPosition({ x: 0.5, y: 0.99 })).toBe('bottom');
  });
  it('짧은 이름', () => {
    expect(shortLabel('38 ETH0')).toBe('38');
    expect(shortLabel('J12 Light')).toBe('J12');
    expect(shortLabel('HDMI IN 1')).toBe('HDMI');
  });
  it('예전 boolean 라벨 설정 호환', () => {
    expect(labelMode({ image: '', w: 1, h: 1, pins: {}, labels: false as never })).toBe('none');
    expect(labelMode({ image: '', w: 1, h: 1, pins: {} })).toBe('name');
  });
});

describe('가벼운 직렬화 (실행 취소·변경 감지)', () => {
  it('사진은 짧은 키로 바뀌고 되돌리면 원래 사진', async () => {
    const { serializeLeanDoc, parseLean, serialize } = await import('../src/lib/doc');
    const d = sampleDiagram();
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(500_000);
    d.nodes[0].data.panel = { image: big, w: 10, h: 10, pins: {} };
    const lean = serializeLeanDoc(d);
    expect(lean.length).toBeLessThan(50_000);
    expect(serialize(parseLean(lean))).toBe(serialize(d));
  });
});

describe('전기 점검', async () => {
  const { electricalReport, autoWires, parsePinTable, voltsOk } = await import('../src/lib/electrical');
  const dev = (id: string, ports: DeviceNode['data']['ports'], extra: Partial<DeviceNode['data']> = {}): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports, ...extra } });
  const pe = (id: string, s: string, t: string, sh = 'o', th = 'i', data: Partial<CableEdge['data']> = {}): CableEdge => ({ ...edge(id, s, sh, t, th, id, 'POWER'), data: { ...edge(id, s, sh, t, th, id, 'POWER').data!, ...data } });

  it('AC/DC 불일치·전압 불일치', () => {
    const psu = dev('psu', [{ id: 'o', name: '24V', dir: 'out', signal: 'DC', elec: { volts: 24, amps: 5 } }]);
    const lcd = dev('lcd', [{ id: 'i', name: '12V', dir: 'in', signal: 'DC', elec: { volts: 12, amps: 1 } }]);
    const ac = dev('ac', [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER', elec: { volts: 220 } }]);
    const r = electricalReport([psu, lcd, ac], [pe('e1', 'psu', 'lcd'), pe('e2', 'psu', 'ac')]);
    expect(r.issues.some((i) => i.kind === '전압' && i.edgeId === 'e1')).toBe(true);
    expect(r.issues.some((i) => i.kind === 'AC/DC' && i.edgeId === 'e2')).toBe(true);
    expect(r.badEdges.has('e1')).toBe(true);
  });
  it('입력 전압 범위 (100~240V)', () => {
    expect(voltsOk({ volts: 220 }, { volts: 100, voltsMax: 240 })).toBe(true);
    expect(voltsOk({ volts: 24 }, { volts: 12 })).toBe(false);
    expect(voltsOk({ volts: 12.5 }, { volts: 12 })).toBe(true);
    expect(voltsOk({}, { volts: 12 })).toBeNull();
  });
  it('과부하·차단기·80% 경고', () => {
    const pdu = dev('pdu', [{ id: 'o', name: 'OUT', dir: 'out', signal: 'POWER', elec: { volts: 220, amps: 10 }, protect: { kind: 'breaker', ratingA: 6 } }]);
    const loads = ['a', 'b'].map((id) => dev(id, [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER', elec: { volts: 220, amps: 4 } }]));
    const r = electricalReport([pdu, ...loads], loads.map((l) => pe(`e${l.id}`, 'pdu', l.id)));
    expect(r.circuits[0].loadA).toBe(8);
    expect(r.issues.some((i) => i.kind === '보호 장치' && i.level === 'error')).toBe(true);
  });
  it('분전반 → PDU → 부하로 부하가 모임, 소비전력(W)으로 추정', () => {
    const panel = dev('panel', [{ id: 'o', name: 'CB1', dir: 'out', signal: 'POWER', elec: { volts: 220, amps: 20 }, protect: { kind: 'breaker', ratingA: 20 } }]);
    const pdu = dev('pdu', [{ id: 'i', name: 'IN', dir: 'in', signal: 'POWER', elec: { volts: 220 } }, { id: 'o', name: 'OUT', dir: 'out', signal: 'POWER', elec: { volts: 220 } }]);
    const tv = dev('tv', [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER', elec: { volts: 220 } }], { powerW: 440 });
    const r = electricalReport([panel, pdu, tv], [pe('e1', 'panel', 'pdu'), pe('e2', 'pdu', 'tv')]);
    const c = r.circuits.find((x) => x.nodeId === 'panel')!;
    expect(c.loadA).toBe(2);
    expect(c.est).toBe(true);
  });
  it('AC→DC 전원 공급기: DC 부하를 AC 입력 전류로 환산 (효율 85%)', () => {
    const cb = dev('cb', [{ id: 'o', name: 'CB', dir: 'out', signal: 'POWER', elec: { volts: 220, amps: 16 } }]);
    const psu = dev('psu', [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER', elec: { volts: 220 } }, { id: 'o', name: '24V', dir: 'out', signal: 'DC', elec: { volts: 24, amps: 25 } }]);
    const load = dev('ld', [{ id: 'i', name: '24V', dir: 'in', signal: 'DC', elec: { volts: 24, amps: 10 } }]);
    const r = electricalReport([cb, psu, load], [pe('e1', 'cb', 'psu'), pe('e2', 'psu', 'ld')]);
    expect(r.circuits.find((x) => x.nodeId === 'cb')!.loadA).toBeCloseTo((24 * 10) / 220 / 0.85, 1);
  });
  it('전원과 신호 포트 연결은 오류', () => {
    const a = dev('a', [{ id: 'o', name: 'AC', dir: 'out', signal: 'POWER' }]);
    const b = dev('b', [{ id: 'i', name: 'HDMI', dir: 'in', signal: 'HDMI' }]);
    expect(electricalReport([a, b], [pe('e', 'a', 'b')]).issues[0].kind).toBe('전원 연결');
  });
  it('접지 정보 없음·높은 저항', () => {
    const a = dev('a', [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER' }]);
    const b = dev('b', [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER' }], { ground: { kind: 'PE', ohm: 150 } });
    const r = electricalReport([a, b], []);
    expect(r.issues.some((i) => i.nodeId === 'a' && i.kind === '접지')).toBe(true);
    expect(r.issues.some((i) => i.nodeId === 'b' && i.level === 'warn')).toBe(true);
  });
  it('신호 변환기 목록', () => {
    const conv = dev('c', [{ id: 'i', name: 'SDI', dir: 'in', signal: 'SDI', format: '3G' }, { id: 'o', name: 'HDMI', dir: 'out', signal: 'HDMI' }, { id: 'p', name: 'DC', dir: 'in', signal: 'DC' }]);
    const r = electricalReport([conv], []);
    expect(r.converters[0].from).toEqual(['SDI 3G']);
  });
  it('핀맵 붙여넣기·자동 결선·결선표 오류', () => {
    const pins = parsePinTable('핀\t이름\t색\n1\t+24V\t빨강\n2\tGND\t검정');
    expect(pins).toEqual([{ pin: '1', name: '+24V', wire: '빨강', note: '' }, { pin: '2', name: 'GND', wire: '검정', note: '' }]);
    const a: Port = { id: 'o', name: 'J1', dir: 'out', signal: 'HARNESS', pins };
    const b: Port = { id: 'i', name: 'P1', dir: 'in', signal: 'HARNESS', pins: [{ pin: '3', name: 'GND' }, { pin: '4', name: '+24V' }] };
    expect(autoWires(a, b)).toEqual([{ a: '1', b: '4', color: '빨강', note: '+24V' }, { a: '2', b: '3', color: '검정', note: 'GND' }]);
    const r = electricalReport([dev('x', [a]), dev('y', [b])], [{ ...edge('e', 'x', 'o', 'y', 'i'), data: { ...edge('e', 'x', 'o', 'y', 'i').data!, signal: 'HARNESS', wires: [{ a: '9', b: '3' }] } }]);
    expect(r.issues.some((i) => i.kind === '결선표')).toBe(true);
  });
});

describe('입력 보호 장치', async () => {
  const { electricalReport } = await import('../src/lib/electrical');
  it('장비 주 퓨즈보다 출력 부하 합이 크면 오류', () => {
    const mod: DeviceNode = { id: 'm', type: 'device', position: { x: 0, y: 0 }, data: { name: 'AC 모듈', model: '', location: '', category: '', ports: [
      { id: 'i', name: 'AC IN', dir: 'in', signal: 'POWER', elec: { volts: 220 }, protect: { kind: 'fuse', ratingA: 1 } },
      { id: 'o', name: 'OUT', dir: 'out', signal: 'POWER', elec: { volts: 220 } },
    ] } };
    const ld: DeviceNode = { id: 'l', type: 'device', position: { x: 0, y: 0 }, data: { name: 'L', model: '', location: '', category: '', ports: [{ id: 'i', name: 'AC', dir: 'in', signal: 'POWER', elec: { volts: 220, amps: 2 } }] } };
    const r = electricalReport([mod, ld], [{ ...edge('e', 'm', 'o', 'l', 'i'), data: { ...edge('e', 'm', 'o', 'l', 'i').data!, signal: 'POWER' } }]);
    expect(r.issues.some((i) => i.kind === '보호 장치' && i.msg.includes('입력 부하 2A'))).toBe(true);
  });
});

describe('분배 장비 입력 전압 범위', async () => {
  const { electricalReport } = await import('../src/lib/electrical');
  it('입력 100~240V 장비의 220V 출력은 분배로 보고 그대로 합산', () => {
    const mk = (id: string, ports: Port[]): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports } });
    const site = mk('s', [{ id: 'o', name: 'O', dir: 'out', signal: 'POWER', elec: { volts: 220 } }]);
    const mod = mk('m', [{ id: 'i', name: 'I', dir: 'in', signal: 'POWER', elec: { volts: 100, voltsMax: 240 } }, { id: 'o', name: 'O', dir: 'out', signal: 'POWER', elec: { volts: 220 } }]);
    const ld = mk('l', [{ id: 'i', name: 'I', dir: 'in', signal: 'POWER', elec: { volts: 220, amps: 0.25 } }]);
    const pe = (id: string, s: string, t: string): CableEdge => ({ ...edge(id, s, 'o', t, 'i'), data: { ...edge(id, s, 'o', t, 'i').data!, signal: 'POWER' } });
    const r = electricalReport([site, mod, ld], [pe('a', 's', 'm'), pe('b', 'm', 'l')]);
    expect(r.circuits.find((c) => c.nodeId === 's')!.loadA).toBe(0.25);
  });
});

describe('커넥터 라이브러리·하네스·핀 경로', async () => {
  const { applyConnector, BUILTIN_CONNECTORS, connectorFromPort, connectorsToFile, parseConnectorFile, pinGrid } = await import('../src/lib/connectors');
  const { tracePin, harnessIssues } = await import('../src/lib/pinpath');
  const { autoHarnessWires, pinmapRows } = await import('../src/lib/electrical');
  const { parseTable } = await import('../src/components/TableEditor');
  const dev = (id: string, ports: Port[], extra: Partial<DeviceNode['data']> = {}): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports, ...extra } });
  const cab = (id: string, s: string, sh: string, t: string, th: string, wires?: { a: string; b: string }[]): CableEdge => ({ ...edge(id, s, sh, t, th, id, 'HARNESS'), data: { ...edge(id, s, sh, t, th, id, 'HARNESS').data!, ...(wires ? { wires } : {}) } });

  it('기본 커넥터: RS-232 핀 배열, Mini-Fit 부품번호', () => {
    const rs = BUILTIN_CONNECTORS.find((c) => c.id === 'builtin-dsub9-rs232')!;
    expect(rs.pins.map((p) => p.name).slice(1, 3)).toEqual(['RXD', 'TXD']);
    const mf = BUILTIN_CONNECTORS.find((c) => c.name === 'Molex Mini-Fit Jr 12P')!;
    expect(mf.housingPN).toBe('39-01-2120');
    expect(mf.rows).toBe(2);
    expect(BUILTIN_CONNECTORS.find((c) => c.name === 'Molex Micro-Fit 3.0 4P')!.housingPN).toBe('43025-0400');
  });
  it('포트에 적용: 적어 둔 핀 이름 유지 / 덮어쓰기, 부품 정보 복사', () => {
    const mf = BUILTIN_CONNECTORS.find((c) => c.name === 'Molex Mini-Fit Jr 4P')!;
    const port: Port = { id: 'p', name: 'J1', dir: 'io', signal: 'HARNESS', pins: [{ pin: '1', name: '+24V', wire: '빨강' }, { pin: '9', name: 'X' }] };
    const keep = applyConnector(port, mf, 'keep');
    expect(keep.pins![0]).toEqual({ pin: '1', name: '+24V', wire: '빨강' });
    expect(keep.pins!.length).toBe(5);
    expect(keep.connectorInfo!.housingPN).toBe('39-01-2040');
    expect(applyConnector(port, mf, 'replace').pins!.length).toBe(4);
    expect(connectorFromPort({ ...port, ...keep }).housingPN).toBe('39-01-2040');
  });
  it('라이브러리 파일 왕복 (기본 커넥터는 빼고 저장)', () => {
    const mine = { id: 'x', name: '내 커넥터', pins: [{ pin: '1', name: 'A' }] };
    const back = parseConnectorFile(connectorsToFile([mine, BUILTIN_CONNECTORS[0]]));
    expect(back.length).toBe(1);
    expect(back[0].name).toBe('내 커넥터');
  });
  it('핀 배치 행·열', () => {
    expect(pinGrid(24)).toEqual({ rows: 2, cols: 12 });
    expect(pinGrid(4, { rows: 2, cols: 2 })).toEqual({ rows: 2, cols: 2 });
  });
  it('엑셀 표 붙여넣기 (제목 줄 건너뜀, 열 순서대로)', () => {
    const cols = [{ key: 'pin', label: '핀' }, { key: 'name', label: '신호·기능' }, { key: 'wire', label: '선 색' }];
    expect(parseTable('핀\t신호·기능\t선 색\n1\t+24V\t빨강', cols as never)).toEqual([{ pin: '1', name: '+24V', wire: '빨강' }]);
  });

  // 백플레인 J28 ─(C1, 1:1 추정)─ 하네스 본선 → 분기 A(코인) / 분기 B(호퍼), GND는 두 갈래로 분기
  const bp = dev('bp', [{ id: 'j28', name: 'J28', dir: 'out', signal: 'HARNESS', pins: [{ pin: '1', name: '+12V' }, { pin: '2', name: 'COIN_IN' }, { pin: '3', name: 'HOP_OUT' }, { pin: '4', name: 'GND' }] }]);
  const hn = dev('hn', [
    { id: 'm', name: '본선', dir: 'io', signal: 'HARNESS', pins: [{ pin: '1', name: '+12V' }, { pin: '2', name: 'COIN_IN' }, { pin: '3', name: 'HOP_OUT' }, { pin: '4', name: 'GND' }] },
    { id: 'a', name: '분기 A', dir: 'io', signal: 'HARNESS', pins: [{ pin: '1', name: 'COIN_IN' }, { pin: '2', name: 'GND' }] },
    { id: 'b', name: '분기 B', dir: 'io', signal: 'HARNESS', pins: [{ pin: '1', name: '+12V' }, { pin: '2', name: 'HOP_OUT' }, { pin: '3', name: 'GND' }] },
  ], { harness: true });
  hn.data.harnessWires = autoHarnessWires(hn.data.ports);
  const coin = dev('coin', [{ id: 'i', name: 'P1', dir: 'in', signal: 'HARNESS', pins: [{ pin: '1', name: 'COIN_IN' }, { pin: '2', name: 'GND' }] }]);
  const hop = dev('hop', [{ id: 'i', name: 'P1', dir: 'in', signal: 'HARNESS', pins: [{ pin: '1', name: '+12V' }, { pin: '2', name: 'HOP_OUT' }, { pin: '3', name: 'GND' }] }]);
  const es = [cab('C1', 'bp', 'j28', 'hn', 'm'), cab('C2', 'hn', 'a', 'coin', 'i', [{ a: '1', b: '1' }, { a: '2', b: '2' }]), cab('C3', 'hn', 'b', 'hop', 'i', [{ a: '1', b: '1' }, { a: '2', b: '2' }, { a: '3', b: '3' }])];
  const ns = [bp, hn, coin, hop];

  it('하네스 자동 결선: 이름이 같은 핀끼리, GND는 두 갈래', () => {
    expect(hn.data.harnessWires!.length).toBe(5);
    expect(hn.data.harnessWires!.filter((w) => w.a === '4').map((w) => w.bp).sort()).toEqual(['a', 'b']);
  });
  it('핀 경로: J28-4(GND) → 코인 P1-2, 호퍼 P1-3 (C1은 1:1 추정)', () => {
    const r = tracePin(ns, es, 'bp', 'j28', '4');
    expect(r.map((x) => `${x.end.device}-${x.end.pin}`).sort()).toEqual(['coin-2', 'hop-3']);
    expect(r.every((x) => x.assumed)).toBe(true);
    expect(tracePin(ns, es, 'coin', 'i', '1').map((x) => `${x.end.device}-${x.end.pin}`)).toEqual(['bp-2']);
  });
  it('핀맵 보고서에 연결 끝·하네스 결선 포함', () => {
    const r = pinmapRows(ns, es);
    expect(r.pins.find((p) => p.device === 'bp' && p.pin === '3')!.ends).toContain('hop P1-2');
    expect(r.wires.filter((w) => w.kind === 'harness').length).toBe(5);
  });
  it('하네스 점검: 없는 핀, 결선 없음', () => {
    const bad = { ...hn, data: { ...hn.data, harnessWires: [{ ap: 'm', a: '9', bp: 'a', b: '1' }] } };
    expect(harnessIssues([bad], []).some((i) => i.msg.includes('핀맵에 없는 핀 9'))).toBe(true);
    expect(harnessIssues([{ ...hn, data: { ...hn.data, harnessWires: [] } }], []).some((i) => i.msg.includes('내부 결선이 없음'))).toBe(true);
  });
});

describe('핀 경로: 핀맵 없는 포트까지', async () => {
  const { tracePin } = await import('../src/lib/pinpath');
  it('반대쪽 포트에 핀맵이 없으면 그 포트까지 (핀 ?)', () => {
    const a: DeviceNode = { id: 'a', type: 'device', position: { x: 0, y: 0 }, data: { name: 'A', model: '', location: '', category: '', ports: [{ id: 'p', name: 'J1', dir: 'out', signal: 'HARNESS', pins: [{ pin: '1', name: 'X' }] }] } };
    const b: DeviceNode = { id: 'b', type: 'device', position: { x: 0, y: 0 }, data: { name: 'B', model: '', location: '', category: '', ports: [{ id: 'q', name: 'P1', dir: 'in', signal: 'HARNESS' }] } };
    const r = tracePin([a, b], [edge('e', 'a', 'p', 'b', 'q')], 'a', 'p', '1');
    expect(r[0].end.pin).toBe('?');
    expect(r[0].end.pinName).toBe('핀맵 없음');
  });
});

describe('단자대·선 번호', async () => {
  const { parseBridges, fmtBridges, terminalPorts, terminalRows, insideTerminal, TB_A, TB_B } = await import('../src/lib/terminals');
  const { tracePin } = await import('../src/lib/pinpath');
  const { assignWireNumbers, wireLabels, DEFAULT_WIRE_OPTIONS } = await import('../src/lib/wirenum');
  const { electricalReport } = await import('../src/lib/electrical');
  const { cableMismatch } = await import('../src/lib/graph');
  const dev = (id: string, ports: Port[], extra: Partial<DeviceNode['data']> = {}): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports, ...extra } });
  const cab = (id: string, s: string, sh: string, t: string, th: string, wires: { a: string; b: string; mark?: string }[], signal = 'POWER'): CableEdge => ({ ...edge(id, s, sh, t, th, id, signal), data: { ...edge(id, s, sh, t, th, id, signal).data!, wires } });

  it('점퍼 입력 읽기·표시', () => {
    expect(parseBridges('1-2; 5,6,7')).toEqual([['1', '2'], ['5', '6', '7']]);
    expect(parseBridges('1-2, 5-7')).toEqual([['1', '2'], ['5', '6', '7']]);
    expect(parseBridges('3')).toEqual([]);
    expect(fmtBridges([['1', '2'], ['5', '6', '7'], ['9', '11']])).toBe('1-2; 5-7; 9,11');
  });
  it('단자 수 바꿔도 단자 이름 유지', () => {
    const ports = terminalPorts({ prefix: 'X1', count: 3 });
    ports[0].pins![1].name = 'N';
    const more = terminalPorts({ prefix: 'X1', count: 5 }, ports);
    expect(more[0].pins!.length).toBe(5);
    expect(more[0].pins![1].name).toBe('N');
    expect(more[1].id).toBe(TB_B);
  });
  it('같은 단자 반대편, 점퍼 묶음으로 통함', () => {
    const x1 = dev('x1', terminalPorts({ prefix: 'X1', count: 6 }), { terminal: { prefix: 'X1', count: 6, bridges: [['1', '2']] } });
    expect(insideTerminal(x1, TB_A, '3')).toEqual([{ port: TB_B, pin: '3' }]);
    expect(insideTerminal(x1, TB_A, '1').length).toBe(3);
  });

  // 분전반 CB1(L,N,PE) ─ C1 ─▶ X1 외부측 1,2,3 │ X1 내부측 1,2 ─ C2 ─▶ 장비 AC IN L,N, 내부측 3 ─ C3 ─▶ 접지 바
  const cb: DeviceNode = dev('cb', [{ id: 'o', name: 'CB1', dir: 'out', signal: 'POWER', pins: [{ pin: 'L', name: 'L' }, { pin: 'N', name: 'N' }, { pin: 'PE', name: 'PE' }] }]);
  const x1 = dev('x1', terminalPorts({ prefix: 'X1', count: 4 }), { terminal: { prefix: 'X1', count: 4 } });
  const ld = dev('ld', [{ id: 'i', name: 'AC IN', dir: 'in', signal: 'POWER', pins: [{ pin: 'L', name: 'L' }, { pin: 'N', name: 'N' }] }]);
  const gb = dev('gb', [{ id: 'g', name: 'PE', dir: 'io', signal: 'GND', pins: [{ pin: '1', name: 'PE' }] }]);
  const es = [
    cab('C-001', 'cb', 'o', 'x1', TB_A, [{ a: 'L', b: '1' }, { a: 'N', b: '2' }, { a: 'PE', b: '3' }]),
    cab('C-002', 'x1', TB_B, 'ld', 'i', [{ a: '1', b: 'L' }, { a: '2', b: 'N' }]),
    cab('C-003', 'x1', TB_B, 'gb', 'g', [{ a: '3', b: '1' }], 'GND'),
  ];
  const ns = [cb, x1, ld, gb];

  it('핀 경로가 단자대를 통과', () => {
    expect(tracePin(ns, es, 'cb', 'o', 'L').map((p) => `${p.end.device}-${p.end.pin}`)).toEqual(['ld-L']);
    expect(tracePin(ns, es, 'cb', 'o', 'PE').map((p) => `${p.end.device}-${p.end.pin}`)).toEqual(['gb-1']);
  });
  it('단자도: 단자별 외부측·내부측 연결', () => {
    const rows = terminalRows(ns, es);
    expect(rows.length).toBe(4);
    expect(rows[0].a[0]).toContain('C-001');
    expect(rows[0].a[0]).toContain('cb CB1-L');
    expect(rows[0].b[0]).toContain('ld AC IN-L');
    expect(rows[3].a.length + rows[3].b.length).toBe(0);
  });
  it('단자대 연결은 신호 불일치·전원 연결 오류로 보지 않음', () => {
    expect(es.map((e) => cableMismatch(e, ns))).toEqual([null, null, null]);
    expect(electricalReport(ns, es).issues.some((i) => i.kind === '전원 연결')).toBe(false);
  });
  it('선 번호: 케이블-순번 / 일련 / 전위', () => {
    const a = assignWireNumbers(ns, es, { ...DEFAULT_WIRE_OPTIONS, scheme: 'cable' });
    expect(a.edges[0].data!.wires!.map((w) => w.mark)).toEqual(['C-001-1', 'C-001-2', 'C-001-3']);
    const s = assignWireNumbers(ns, es, { ...DEFAULT_WIRE_OPTIONS, scheme: 'serial' });
    expect(s.edges.flatMap((e) => e.data!.wires!.map((w) => w.mark))).toEqual(['W001', 'W002', 'W003', 'W004', 'W005', 'W006']);
    const p = assignWireNumbers(ns, es, { ...DEFAULT_WIRE_OPTIONS, scheme: 'potential', prefix: '' , digits: 1 });
    const m = (cable: number, i: number) => p.edges[cable].data!.wires![i].mark;
    // L: C-001 1번선과 C-002 1번선은 같은 전위, PE는 C-001 3번선 = C-003
    expect(m(0, 0)).toBe(m(1, 0));
    expect(m(0, 2)).toBe(m(2, 0));
    expect(new Set([m(0, 0), m(0, 1), m(0, 2)]).size).toBe(3);
  });
  it('빈 칸만 채우기·라벨 목록', () => {
    const pre = es.map((e, i) => (i === 0 ? { ...e, data: { ...e.data!, wires: e.data!.wires!.map((w, j) => (j === 0 ? { ...w, mark: 'KEEP' } : w)) } } : e));
    const r = assignWireNumbers(ns, pre, { ...DEFAULT_WIRE_OPTIONS, scheme: 'serial' });
    expect(r.edges[0].data!.wires![0].mark).toBe('KEEP');
    expect(r.changed).toBe(5);
    expect(wireLabels(ns, r.edges).find((x) => x.mark === 'KEEP')!.to).toBe('X1:1');
  });
});

describe('주석 (표시층)', async () => {
  const { serializeLeanDoc, parseLean, serialize } = await import('../src/lib/doc');
  const { diffDocs, diffSummary } = await import('../src/lib/diff');
  it('v5 파일은 주석 없이 v7로', () => {
    const d = sampleDiagram() as unknown as Record<string, unknown>;
    const v5 = { ...d, version: 5 };
    delete (v5 as Record<string, unknown>).notes;
    const out = parseDoc(JSON.stringify(v5));
    expect(out.version).toBe(8);
    expect(out.notes).toEqual([]);
  });
  it('잘못된 주석(없는 페이지·좌표 없음)은 버림', () => {
    const d = sampleDiagram();
    const pg = d.pages[0].id;
    const raw = { ...d, notes: [
      { id: 'ok', pageId: pg, kind: 'text', x: 0, y: 0, w: 100, h: 40, text: '안내' },
      { id: 'bad1', pageId: 'nope', kind: 'text', x: 0, y: 0, w: 100, h: 40 },
      { id: 'bad2', pageId: pg, kind: 'rect', x: 'a', y: 0, w: 100, h: 40 },
    ] };
    const out = parseDoc(JSON.stringify(raw));
    expect(out.notes.map((n) => n.id)).toEqual(['ok']);
  });
  it('주석 그림도 가벼운 직렬화에서 짧은 키 → 원래대로', () => {
    const d = sampleDiagram();
    const big = 'data:image/png;base64,' + 'B'.repeat(300_000);
    d.notes = [{ id: 'n1', pageId: d.pages[0].id, kind: 'image', x: 10, y: 10, w: 200, h: 100, image: big }];
    const lean = serializeLeanDoc(d);
    expect(lean.length).toBeLessThan(50_000);
    expect(parseLean(lean).notes[0].image).toBe(big);
    expect(serialize(parseLean(lean))).toBe(serialize(d));
  });
  it('주석은 장비 목록·케이블 목록에 들어가지 않음', () => {
    const d = sampleDiagram();
    const before = deviceRows(d.nodes, d.racks).length;
    d.notes = [{ id: 'n1', pageId: d.pages[0].id, kind: 'symbol', symbol: 'shock', x: 0, y: 0, w: 50, h: 50 }];
    expect(deviceRows(d.nodes, d.racks).length).toBe(before);
  });
  it('버전 비교에 주석 변경이 잡힘', () => {
    const a = sampleDiagram();
    const b = { ...a, notes: [{ id: 'n1', pageId: a.pages[0].id, kind: 'arrow' as const, x: 0, y: 0, w: 100, h: 20 }] };
    const df = diffDocs(a, b);
    expect(df.notes).toBe(1);
    expect(df.empty).toBe(false);
    expect(diffSummary(df)).toContain('주석 1');
  });
});

describe('장비 규격', async () => {
  const sp = await import('../src/lib/specs');
  const { templateFromNode } = await import('../src/lib/library');
  const { instantiate } = await import('../src/templates');
  const { serializeLeanDoc, parseLean } = await import('../src/lib/doc');
  const base = (): DeviceNode => ({
    id: 'a', type: 'device', position: { x: 0, y: 0 },
    data: {
      name: '슬롯 1', model: 'SL-100', location: '1번 구역', category: '슬롯', assetNo: 'A-001', serial: 'S1', ip: '10.0.0.1',
      powerW: 450, heightU: 2, firmware: '1.2', partNo: 'P-9',
      ground: { kind: 'PE' } as never,
      ports: [
        { id: 'p1', name: 'AC IN', dir: 'in', signal: 'POWER' },
        { id: 'p2', name: 'LAN', dir: 'io', signal: 'LAN' },
      ],
    },
  });
  it('템플릿 저장이 전원·랙 U·펌웨어·접지를 담고 개체 정보는 뺌', () => {
    const t = templateFromNode(base());
    expect(t.defaults.powerW).toBe(450);
    expect(t.defaults.heightU).toBe(2);
    expect(t.defaults.firmware).toBe('1.2');
    expect(t.defaults.ground).toBeTruthy();
    expect((t.defaults as Record<string, unknown>).assetNo).toBeUndefined();
    expect((t.defaults as Record<string, unknown>).serial).toBeUndefined();
  });
  it('규격 등록: 기종 공통 항목만', () => {
    const s = sp.specFromNode(base(), { title: '슬롯 SL-100' });
    expect(s.ver).toBe(1);
    expect(s.data.ports!.length).toBe(2);
    expect(s.data.powerW).toBe(450);
    expect((s.data as Record<string, unknown>).assetNo).toBeUndefined();
    expect((s.data as Record<string, unknown>).name).toBeUndefined();
  });
  it('규격 템플릿으로 놓은 장비는 규격 연결', () => {
    const s = sp.specFromNode(base(), { title: '슬롯' });
    const n = instantiate(sp.specToTemplate(s), 'b', 0, 0);
    expect(n.data.spec).toEqual({ id: s.id, ver: 1 });
    expect(n.data.ports.length).toBe(2);
    expect(n.data.assetNo).toBeUndefined();
  });
  it('장비에서 규격 항목을 고치면 덮어씀, 되돌리면 빠짐', () => {
    const s = sp.specFromNode(base());
    const n = base();
    n.data.spec = { id: s.id, ver: 1 };
    const l1 = sp.trackOverrides(n.data, { powerW: 500 }, [s]);
    expect(l1?.overrides).toEqual(['powerW']);
    n.data.spec = l1!;
    n.data.powerW = 500;
    const l2 = sp.trackOverrides(n.data, { powerW: 450 }, [s]);
    expect(l2?.overrides).toBeUndefined();
    expect(sp.trackOverrides(n.data, { location: 'x' }, [s])).toBeUndefined();
  });
  it('규격 갱신 적용: 포트 이름으로 케이블 유지, 없어진 포트는 끊김, 개체 정보 유지, 덮어씀 유지', () => {
    const v1 = sp.specFromNode(base());
    const n = base();
    n.data.spec = { id: v1.id, ver: 1, overrides: ['firmware'] };
    n.data.firmware = '9.9';
    const v2node = base();
    v2node.data.ports = [{ id: 'q1', name: 'AC IN', dir: 'in', signal: 'POWER' }, { id: 'q3', name: 'RS-485', dir: 'io', signal: 'RS485' }];
    v2node.data.powerW = 480;
    v2node.data.firmware = '2.0';
    const v2 = sp.specFromNode(v2node, { id: v1.id, ver: 2 });
    const edges = [edge('e1', 'pdu', 'o1', 'a', 'p1', 'C-001', 'POWER'), edge('e2', 'sw', 'o2', 'a', 'p2', 'C-002', 'LAN')];
    const ch = sp.specChanges(n, v2);
    expect(ch.find((c) => c.field === 'ports')?.detail).toContain('추가 RS-485');
    expect(ch.find((c) => c.field === 'firmware')?.kept).toBe(true);
    const r = sp.applySpec(n, v2, edges);
    expect(r.node.data.spec).toEqual({ id: v1.id, ver: 2, overrides: ['firmware'] });
    expect(r.node.data.powerW).toBe(480);
    expect(r.node.data.firmware).toBe('9.9');
    expect(r.node.data.assetNo).toBe('A-001');
    expect(r.node.data.location).toBe('1번 구역');
    expect(r.dropped).toBe(1);
    expect(r.edges.find((e) => e.id === 'e1')?.targetHandle).toBe('q1');
    const r2 = sp.applySpec(n, v2, edges, false);
    expect(r2.node.data.firmware).toBe('2.0');
    expect(r2.node.data.spec?.overrides).toBeUndefined();
  });
  it('상태: 최신 / 갱신 가능 / 라이브러리에 없음', () => {
    const v1 = sp.specFromNode(base());
    const v2 = { ...v1, ver: 2 };
    const n = base();
    n.data.spec = { id: v1.id, ver: 1 };
    expect(sp.specStatus(n, sp.latestSpecs([v1]))).toBe('current');
    expect(sp.specStatus(n, sp.latestSpecs([v1, v2]))).toBe('outdated');
    expect(sp.specStatus(n, sp.latestSpecs([]))).toBe('missing');
  });
  it('도면에 쓰는 버전만 사본으로, 다른 PC에서 열어도 규격 유지 (사진 포함)', () => {
    const v1 = sp.specFromNode(base());
    v1.data.panel = { image: 'data:image/png;base64,' + 'C'.repeat(200_000), w: 10, h: 10, pins: {} };
    const v2 = { ...v1, ver: 2 };
    const other = { ...sp.specFromNode(base()), id: 'spec-other' };
    const n = base();
    n.data.spec = { id: v1.id, ver: 1 };
    const used = sp.embedSpecs([n], [v1, v2, other]);
    expect(used.map((x) => `${x.id}@${x.ver}`)).toEqual([`${v1.id}@1`]);
    const d = sampleDiagram();
    d.nodes.push(n);
    d.specs = used;
    const lean = serializeLeanDoc(d);
    expect(lean.length).toBeLessThan(80_000);
    const back = parseLean(lean);
    expect(back.specs[0].data.panel!.image).toBe(v1.data.panel.image);
    expect(parseDoc(serialize(d)).specs.length).toBe(1);
  });
  it('라이브러리 합치기·버전 보관 수 제한', () => {
    const v = sp.specFromNode(base());
    const many = Array.from({ length: 14 }, (_, i) => ({ ...v, ver: i + 1 }));
    const r = sp.mergeSpecs([], many);
    expect(r.list.length).toBe(sp.KEEP_VERSIONS);
    expect(Math.min(...r.list.map((x) => x.ver))).toBe(5);
    expect(sp.mergeSpecs(r.list, [many[13]]).added).toBe(0);
    expect(sp.parseSpecFile(sp.specsToFile(r.list)).length).toBe(sp.KEEP_VERSIONS);
  });
  it('기종별 수량', () => {
    const v = sp.specFromNode(base(), { title: '슬롯 SL-100', maker: 'ACME' });
    const mk = (id: string, page: string): DeviceNode => ({ ...base(), id, data: { ...base().data, pageId: page, spec: { id: v.id, ver: 1 } } });
    const plain: DeviceNode = { ...base(), id: 'z', data: { ...base().data, model: 'X', pageId: 'p1' } };
    const rows = sp.specBom([mk('a', 'p1'), mk('b', 'p2'), plain], [v], (id) => (id === 'p1' ? '1층' : '2층'));
    expect(rows[0]).toMatchObject({ title: '슬롯 SL-100', maker: 'ACME', count: 2, pages: '1층, 2층', vers: 'v1' });
    expect(rows[1]).toMatchObject({ title: '(규격 없음)', model: 'X', count: 1 });
  });
});

describe('점검 수정 (v1.10.1)', async () => {
  const sp = await import('../src/lib/specs');
  const harness = (): DeviceNode => ({
    id: 'h', type: 'device', position: { x: 0, y: 0 },
    data: {
      name: 'Y 하네스', model: 'H-1', location: '', category: '전기', harness: true,
      ports: [{ id: 'a', name: 'A', dir: 'io', signal: 'POWER' }, { id: 'b', name: 'B', dir: 'io', signal: 'POWER' }],
      harnessWires: [{ ap: 'a', a: '1', bp: 'b', b: '1', color: 'RD' }, { ap: 'a', a: '2', bp: 'b', b: '2', color: 'BK' }],
    },
  });
  it('규격 적용해도 하네스 선 번호(자동 부여)는 유지, 선 번호만 다르면 바뀐 항목 아님', () => {
    const s = sp.specFromNode(harness());
    const n = harness();
    n.data.spec = { id: s.id, ver: 1 };
    n.data.harnessWires = n.data.harnessWires!.map((w, i) => ({ ...w, mark: `W00${i + 1}` }));
    expect(sp.specChanges(n, s).length).toBe(0);
    const v2 = { ...s, ver: 2, data: { ...s.data, harnessWires: [...s.data.harnessWires!, { ap: 'a', a: '3', bp: 'b', b: '3' }] } };
    const r = sp.applySpec(n, v2, []);
    expect(r.node.data.harnessWires!.map((w) => w.mark)).toEqual(['W001', 'W002', undefined]);
  });
  it('규격으로 교체(swap)하면 규격 연결 + 장비 이름 유지, 일반 템플릿으로 교체하면 연결 해제', async () => {
    const { swapDevice } = await import('../src/lib/swap');
    const base = harness();
    const s = sp.specFromNode({ ...base, data: { ...base.data, model: 'H-2', powerW: 5 } }, { title: 'H2' });
    const n: DeviceNode = { ...harness(), data: { ...harness().data, name: '현장 하네스' } };
    const r = swapDevice(n, sp.specToTemplate(s), [edge('e', 'h', 'a', 'x', 'i', 'C-1', 'POWER')]);
    expect(r.node.data.spec).toEqual({ id: s.id, ver: 1 });
    expect(r.node.data.name).toBe('현장 하네스');
    expect(r.node.data.model).toBe('H-2');
    expect(r.kept).toBe(1);
    const back = swapDevice(r.node, BUILTIN_TEMPLATES[0], []);
    expect(back.node.data.spec).toBeUndefined();
  });
  it('손상된 규격 파일은 이유와 함께 빈 목록', async () => {
    expect(() => sp.parseSpecFile('{"kind":"x"}')).toThrow('장비 규격 파일이 아닙니다');
  });
});

describe('규격 적용 후 랙 자리', () => {
  it('높이가 커져 겹치거나 범위를 넘는 바뀐 장비만 랙에서 뺌', async () => {
    const { fixRackConflicts } = await import('../src/lib/racks');
    const rack = { id: 'r1', name: '랙1', location: '', heightU: 10 };
    const dev = (id: string, u: number, h: number): DeviceNode => ({ id, type: 'device', position: { x: 0, y: 0 }, data: { name: id, model: '', location: '', category: '', ports: [], rackId: 'r1', rackU: u, heightU: h } });
    // a: 1~2U → 3U로 커져서 b(3U)와 겹침, c: 9~10U → 3U로 커져 범위 밖, d: 그대로
    const nodes = [dev('a', 1, 3), dev('b', 3, 1), dev('c', 9, 3), dev('d', 5, 1)];
    const r = fixRackConflicts(nodes, new Set(['a', 'c']), [rack]);
    expect(r.nodes.find((n) => n.id === 'a')!.data.rackId).toBeNull();
    expect(r.nodes.find((n) => n.id === 'c')!.data.rackId).toBeNull();
    expect(r.nodes.find((n) => n.id === 'b')!.data.rackId).toBe('r1');
    expect(r.nodes.find((n) => n.id === 'd')!.data.rackId).toBe('r1');
    expect(r.unracked).toBe(2);
  });
});

describe('센서·RFID 템플릿과 장비 등록 (v1.11)', async () => {
  const { SIGNAL_IDS } = await import('../src/signals');
  const eq = await import('../src/components/EquipmentDialog');
  it('모든 기본 템플릿: key 겹침 없음, 장비 안 포트 id 겹침 없음, 신호는 목록에 있음', () => {
    const keys = BUILTIN_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of BUILTIN_TEMPLATES) {
      const ids = t.defaults.ports.map((p) => p.id);
      expect(new Set(ids).size, t.key).toBe(ids.length);
      for (const p of t.defaults.ports) expect(SIGNAL_IDS, `${t.key} ${p.signal}`).toContain(p.signal);
    }
  });
  it('센서·RFID 분류가 있고, RFID 리더 안테나 출력과 안테나 입력은 같은 RF 신호', () => {
    expect(BUILTIN_TEMPLATES.filter((t) => t.category === '센서').length).toBeGreaterThanOrEqual(8);
    expect(BUILTIN_TEMPLATES.filter((t) => t.category === 'RFID').length).toBeGreaterThanOrEqual(8);
    const reader = BUILTIN_TEMPLATES.find((t) => t.key === 'rfid-reader-uhf')!;
    const ant = BUILTIN_TEMPLATES.find((t) => t.key === 'rfid-ant-uhf')!;
    expect(reader.defaults.ports.filter((p) => p.signal === 'RF' && p.dir === 'out').length).toBe(4);
    expect(ant.defaults.ports[0]).toMatchObject({ dir: 'in', signal: 'RF' });
    // 전원 입력에는 전압·전류
    const pir = BUILTIN_TEMPLATES.find((t) => t.key === 'sensor-pir')!;
    expect(pir.defaults.ports.find((p) => p.signal === 'DC')!.elec).toMatchObject({ kind: 'DC', volts: 12 });
  });
  it('장비 등록: 수량 펼치기, 이름 겹치면 오류, 전원은 전압·전류', () => {
    const rows = [
      eq.newRow({ dir: 'in', name: 'DI', signal: 'DIO', count: 3 }),
      eq.newRow({ dir: 'in', name: 'DC 24V IN', signal: 'DC', volts: 24, amps: 0.2 }),
      eq.newRow({ dir: 'out', name: 'ANT', signal: 'RF', count: 2 }),
    ];
    const ports = eq.buildPorts(rows);
    expect(ports.map((p) => p.name)).toEqual(['DI 1', 'DI 2', 'DI 3', 'DC 24V IN', 'ANT 1', 'ANT 2']);
    expect(new Set(ports.map((p) => p.id)).size).toBe(6);
    expect(ports[3].elec).toEqual({ kind: 'DC', volts: 24, amps: 0.2 });
    expect(ports[0].elec).toBeUndefined();
    const d = { ...eq.draftFromTemplate(), name: '테스트', rows: [...rows, eq.newRow({ dir: 'in', name: 'DI 2', signal: 'DIO' })] };
    expect(eq.draftProblems(d).errors.join()).toContain('DI 2');
    expect(eq.draftProblems({ ...d, name: '' }).errors.join()).toContain('장비 이름');
  });
  it('내 장비 고치기: 원래 포트 id·핀맵 유지, 신호를 전원이 아닌 것으로 바꾸면 전기 정보 지움', () => {
    const t = BUILTIN_TEMPLATES.find((x) => x.key === 'rfid-card-reader')!;
    const d = eq.draftFromTemplate(t);
    const ports = eq.buildPorts(d.rows.map((r) => ({ ...r, name: 'WG OUT' })));
    expect(ports[0]).toMatchObject({ id: 'out-wg', name: 'WG OUT', signal: 'WIEGAND' });
    expect(ports[0].pins!.map((p) => p.name)).toContain('D0');
    const psu = eq.draftFromTemplate(BUILTIN_TEMPLATES.find((x) => x.key === 'psu-24v'));
    const p2 = eq.buildPorts(psu.rows.map((r) => (r.signal === 'DC' ? { ...r, signal: 'DIO' } : r)));
    expect(p2.find((p) => p.id === 'out-dc')!.elec).toBeUndefined();
  });
});

describe('케이블 끝 커넥터 기본값', async () => {
  const { mateConnector } = await import('../src/signals');
  it('포트 커넥터의 짝: 인렛 C14 → C13, RF RP-TNC·N-type는 같은 이름, 없으면 신호 기본', () => {
    expect(mateConnector('C14', 'C13')).toBe('C13');
    expect(mateConnector('C20', 'C13')).toBe('C19');
    expect(mateConnector('N-type', 'RP-TNC')).toBe('N-type');
    expect(mateConnector(undefined, 'RJ45')).toBe('RJ45');
    expect(mateConnector('단자대', 'Molex')).toBe('단자');
  });
});

describe('페이지 배경 이미지 (v1.12)', async () => {
  const { serializeLeanDoc, parseLean, serialize } = await import('../src/lib/doc');
  const bg = (patch: Record<string, unknown> = {}) => ({ image: 'data:image/jpeg;base64,' + 'A'.repeat(400_000), name: '1층 평면도.jpg', x: -100, y: -50, w: 2400, h: 1600, opacity: 0.6, locked: true, ...patch });
  it('파일 저장·열기에 그대로, 가벼운 직렬화는 그림을 짧은 키로', () => {
    const d = sampleDiagram();
    d.pages[0] = { ...d.pages[0], bg: bg() as never };
    const back = parseDoc(serialize(d));
    expect(back.pages[0].bg).toMatchObject({ name: '1층 평면도.jpg', w: 2400, locked: true, opacity: 0.6 });
    const lean = serializeLeanDoc(d);
    expect(lean.length).toBeLessThan(60_000);
    expect(parseLean(lean).pages[0].bg!.image).toBe(d.pages[0].bg!.image);
  });
  it('잘못된 배경은 빼고 페이지는 유지, 불투명도는 0.1~1로', () => {
    const d = sampleDiagram();
    d.pages[0] = { ...d.pages[0], bg: bg({ image: 'http://example.com/x.png' }) as never };
    expect(parseDoc(serialize(d)).pages[0].bg).toBeUndefined();
    d.pages[0] = { ...d.pages[0], bg: bg({ w: 0 }) as never };
    expect(parseDoc(serialize(d)).pages[0].bg).toBeUndefined();
    d.pages[0] = { ...d.pages[0], bg: bg({ opacity: 5 }) as never };
    expect(parseDoc(serialize(d)).pages[0].bg!.opacity).toBe(1);
    expect(parseDoc(serialize(d)).pages.length).toBe(d.pages.length);
  });
});

describe('PC·주변기기·젠더·카지노 템플릿 (v1.13)', async () => {
  const { instantiate: inst } = await import('../src/templates');
  const { electricalReport: er } = await import('../src/lib/electrical');
  const { traceSignalPath, pairedPort } = await import('../src/lib/patch');
  const T = (key: string) => BUILTIN_TEMPLATES.find((t) => t.key === key)!;
  it('새 묶음과 장비', () => {
    const cats = (c: string) => BUILTIN_TEMPLATES.filter((t) => t.category === c).map((t) => t.key);
    expect(cats('PC·주변기기')).toEqual(expect.arrayContaining(['kvm-2', 'kvm-4', 'displaylink-hdmi', 'displaylink-dual']));
    expect(cats('변환/분배')).toEqual(expect.arrayContaining(['splitter', 'splitter-1x4', 'splitter-1x8', 'hdmi-dp', 'dp-hdmi']));
    expect(cats('젠더').length).toBeGreaterThanOrEqual(10);
    expect(cats('카지노')).toEqual(expect.arrayContaining(['casino-angel-eye', 'casino-table-pc', 'casino-roadmap', 'casino-slot']));
    const k4 = T('kvm-4').defaults.ports;
    expect(k4.filter((p) => p.signal === 'HDMI' && p.dir === 'in').length).toBe(4);
    expect(k4.filter((p) => p.signal === 'USB' && p.id.startsWith('io-pc-usb')).length).toBe(4);
    expect(T('pc').defaults.ports.filter((p) => p.signal === 'USB').length).toBe(2);
  });
  it('젠더는 통과형: 신호 경로가 젠더를 지나 이어지고, 변환기 목록에는 안 들어감 (액티브 컨버터는 들어감)', () => {
    const pc = inst(T('pc'), 'pc', 0, 0);
    const g = inst(T('gender-dp-hdmi'), 'g', 200, 0);
    const mon = inst(T('display'), 'lcd', 400, 0);
    const cv = inst(T('hdmi-dp'), 'cv', 200, 200);
    const m2 = inst(T('monitor'), 'm2', 400, 200);
    expect(pairedPort(g, 'in-1')).toBe('out-1');
    const edges = [
      edge('e1', 'pc', 'out-dp-1', 'g', 'in-1', 'C-001', 'DP'),
      edge('e2', 'g', 'out-1', 'lcd', 'in-hdmi-1', 'C-002', 'HDMI'),
      edge('e3', 'pc', 'out-hdmi-1', 'cv', 'in-hdmi', 'C-003', 'HDMI'),
      edge('e4', 'cv', 'out-dp', 'm2', 'in-dp-1', 'C-004', 'DP'),
    ];
    const tr = traceSignalPath('pc', edges, [pc, g, mon, cv, m2]);
    expect(tr.nodeIds.has('lcd')).toBe(true);
    const conv = er([pc, g, mon, cv, m2], edges).converters.map((c) => c.device);
    expect(conv).toContain('HDMI → DP 컨버터');
    expect(conv).not.toContain('DP → HDMI 젠더');
  });
});

describe('신호 경로: 한쪽만 양방향인 케이블', async () => {
  const { traceSignalPath } = await import('../src/lib/patch');
  const { instantiate: inst } = await import('../src/templates');
  const T = (key: string) => BUILTIN_TEMPLATES.find((t) => t.key === key)!;
  it('PC USB(양방향) → DisplayLink USB IN → HDMI → 모니터까지 이어짐, 양쪽 모두 양방향이면 한 단계만', () => {
    const pc = inst(T('pc'), 'pc', 0, 0);
    const dl = inst(T('displaylink-hdmi'), 'dl', 200, 0);
    const lcd = inst(T('display'), 'lcd', 400, 0);
    const kb = inst(T('kb-mouse'), 'kb', 0, 200);
    const kvm = inst(T('kvm-2'), 'kvm', 200, 200);
    const mon = inst(T('monitor'), 'mon', 400, 200);
    const edges = [
      edge('e1', 'pc', 'io-usb-1', 'dl', 'in-usb', 'C-1', 'USB'),
      edge('e2', 'dl', 'out-hdmi', 'lcd', 'in-hdmi-1', 'C-2', 'HDMI'),
      edge('e3', 'kb', 'io-kb', 'kvm', 'io-kb', 'C-3', 'USB'),
      edge('e4', 'kvm', 'out-hdmi', 'mon', 'in-hdmi-1', 'C-4', 'HDMI'),
    ];
    const all = [pc, dl, lcd, kb, kvm, mon];
    expect([...traceSignalPath('pc', edges, all).nodeIds].sort()).toEqual(['dl', 'lcd', 'pc']);
    expect([...traceSignalPath('lcd', edges, all).nodeIds].sort()).toEqual(['dl', 'lcd', 'pc']);
    // 키보드(io) ↔ KVM 키보드(io): 한 단계만, 모니터까지 가지 않음
    expect([...traceSignalPath('kb', edges, all).nodeIds].sort()).toEqual(['kb', 'kvm']);
  });
});

describe('배치 도구 (v1.14)', async () => {
  const ar = await import('../src/lib/arrange');
  const b = (id: string, x: number, y: number, w = 100, h = 40) => ({ id, x, y, w, h });
  it('맞춤: 왼쪽·가운데·아래', () => {
    const bs = [b('a', 10, 0), b('b', 200, 100, 60), b('c', 400, 40, 120)];
    expect([...ar.align(bs, 'left').values()].map((p) => p.x)).toEqual([10, 10, 10]);
    const hc = ar.align(bs, 'hcenter');
    // 범위 10~520, 가운데 265
    expect(Math.abs(hc.get('b')!.x + 30 - 265)).toBeLessThanOrEqual(5);
    expect(Math.abs(hc.get('c')!.x + 60 - 265)).toBeLessThanOrEqual(5);
    expect([...ar.align(bs, 'bottom').values()].map((p) => p.y + 40)).toEqual([140, 140, 140]);
  });
  it('간격 균등: 양 끝 고정, 사이 틈 같게', () => {
    const bs = [b('a', 0, 0), b('b', 130, 0), b('c', 600, 0)];
    const m = ar.distribute(bs, 'x');
    expect(m.get('a')!.x).toBe(0);
    expect(m.get('c')!.x).toBe(600);
    expect(m.get('b')!.x).toBe(300);
  });
  it('위쪽 반원: 왼쪽부터 순서 유지, 가운데가 가장 위, 양 끝 높이 같음', () => {
    const bs = [0, 1, 2, 3, 4].map((i) => b(`s${i}`, i * 150, 300));
    const m = ar.arrange(bs, 'arc-top');
    const pts = bs.map((x) => m.get(x.id)!);
    for (let i = 1; i < 5; i++) expect(pts[i].x).toBeGreaterThan(pts[i - 1].x);
    expect(pts[2].y).toBeLessThan(pts[1].y);
    expect(pts[1].y).toBeLessThan(pts[0].y);
    expect(Math.abs(pts[0].y - pts[4].y)).toBeLessThanOrEqual(10);
    // 아래쪽 반원은 반대
    const d = ar.arrange(bs, 'arc-bottom');
    expect(d.get('s2')!.y).toBeGreaterThan(d.get('s0')!.y);
  });
  it('원형·한 줄·격자: 겹치지 않음', () => {
    const bs = Array.from({ length: 8 }, (_, i) => b(`n${i}`, (i % 3) * 20, Math.floor(i / 3) * 10));
    for (const mode of ['circle', 'row', 'column', 'grid'] as const) {
      const m = ar.arrange(bs, mode);
      const rects = bs.map((x) => ({ ...m.get(x.id)!, w: x.w, h: x.h }));
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const A = rects[i], B = rects[j];
          const overlap = A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h;
          expect(overlap, `${mode} ${i}-${j}`).toBe(false);
        }
    }
  });
});

describe('환경설정 (v1.15)', async () => {
  const st = await import('../src/lib/settings');
  const { USER_CATEGORY } = await import('../src/templates');
  it('손상·다른 파일은 오류, 이상한 값은 기본값으로', () => {
    expect(() => st.parseSettings('{"kind":"x"}')).toThrow('환경설정 파일이 아닙니다');
    const s = st.parseSettings(JSON.stringify({ kind: 'wiring-diagram-settings', settings: { hiddenTemplates: ['camera', 3], newDeviceView: 'huge', theme: 'dark', snapToGrid: false, defaultPaper: 'B5' } }));
    expect(s).toMatchObject({ hiddenTemplates: ['camera'], newDeviceView: 'full', theme: 'dark', snapToGrid: false, showMinimap: true, defaultPaper: 'A3' });
    expect(st.parseSettings(st.settingsToFile(s))).toEqual(s);
  });
  it('팔레트에서 뺀 장비·묶음은 안 보이고, 내 장비는 늘 보임', () => {
    const user = { key: 'user-1', category: USER_CATEGORY, icon: '★', user: true, defaults: { category: '센서', name: '내 센서', model: 'X', ports: [] } };
    const all = [user, ...BUILTIN_TEMPLATES];
    const s = { ...st.DEFAULT_SETTINGS, hiddenTemplates: ['camera', 'user-1'], hiddenCategories: ['젠더'] };
    const v = st.visibleTemplates(s, all);
    expect(v.some((t) => t.key === 'camera')).toBe(false);
    expect(v.some((t) => t.category === '젠더')).toBe(false);
    expect(v.some((t) => t.key === 'user-1')).toBe(true);
    expect(v.length).toBe(all.length - 1 - BUILTIN_TEMPLATES.filter((t) => t.category === '젠더').length);
  });
  it('묶음 순서: 사용자 순서 먼저, 나머지는 기본 순서', () => {
    const s = { ...st.DEFAULT_SETTINGS, categoryOrder: ['카지노', 'RFID', '없는 묶음'] };
    const o = st.orderedCategories(s, BUILTIN_TEMPLATES);
    expect(o.slice(0, 2)).toEqual(['카지노', 'RFID']);
    expect(o).not.toContain('없는 묶음');
    expect(o).toContain('내 장비');
    expect(new Set(o).size).toBe(o.length);
  });
});

describe('Pro판 3D 데이터 보존 (공개판)', () => {
  const scene = (items: string[]) => ({ id: 's1', name: '바카라 1', table: { kind: 'rect', w: 2000, d: 1000, h: 750, seats: 6, felt: '#1f6b4a', pole: false, extra: { keep: true } }, items: items.map((nodeId) => ({ nodeId, spot: 'top', x: 0, y: 0, z: 0, rot: 0, w: 1, h: 1, d: 1 })), cameras: [{ name: '정면' }] });
  const tt = { id: 'tt-demo', name: '예시 테이블', kind: 'custom', w: 1800, d: 900, h: 750, seats: 6, felt: '#1f6b4a', pole: false, outline: { points: [[0, 0], [1800, 0], [1800, 900], [0, 900]] } };

  it('파일의 장면: 모양은 그대로, 없는 장비 배치·중복 id만 뺌', async () => {
    const { cleanScenes } = await import('../src/lib/scenes');
    const list = cleanScenes([scene(['a', 'zz']), scene(['a']), 'x'], new Set(['a']));
    expect(list).toHaveLength(1);
    expect(list[0].items.map((i) => i.nodeId)).toEqual(['a']);
    expect((list[0].table as unknown as { extra: unknown }).extra).toEqual({ keep: true });
    expect(cleanScenes(null, new Set())).toEqual([]);
  });

  it('배선도에서 지운 장비는 장면에서 빠짐, 바뀐 게 없으면 같은 배열', async () => {
    const { pruneScenes } = await import('../src/lib/scenes');
    const list = [scene(['a', 'b'])] as never[];
    expect(pruneScenes(list, new Set(['a', 'b']))).toBe(list);
    expect(pruneScenes(list, new Set(['a']))[0].items.map((i) => i.nodeId)).toEqual(['a']);
  });

  it('도면 저장·읽기: 장면이 그대로 남음, 버전 비교에 나옴', async () => {
    const { diffDocs, diffSummary } = await import('../src/lib/diff');
    const a = sampleDiagram();
    const id = a.nodes[0].id;
    const b = { ...a, scenes: [scene([id])] as never[] };
    const back = parseDoc(serialize(b));
    expect(back.scenes).toEqual(b.scenes);
    const d = diffDocs(a, b);
    expect(d.scenes).toBe(1);
    expect(diffSummary(d)).toContain('3D 설치도 변경');
  });

  it('테이블 종류: id·이름 없는 것·중복은 버리고 내용은 그대로, 파일 주고받기·합치기', async () => {
    const { cleanTableTypes, parseTableTypesFile, tableTypesToFile, mergeTableTypes } = await import('../src/lib/scenes');
    expect(cleanTableTypes([tt, { ...tt, name: '중복' }, { id: 'x', name: ' ' }, 3]).map((t) => t.name)).toEqual(['예시 테이블']);
    const back = parseTableTypesFile(tableTypesToFile([tt as never]));
    expect(back).toEqual([tt]);
    expect(() => parseTableTypesFile('{}')).toThrow();
    const m = mergeTableTypes(back, back, false);
    expect(m.list.map((t) => t.name)).toEqual(['예시 테이블', '예시 테이블 (가져옴)']);
    expect(mergeTableTypes(back, [{ ...back[0], seats: 7 }], true)).toMatchObject({ replaced: 1, added: 0 });
  });

  it('환경설정 파일: 테이블 종류·뺀 목록 저장·읽기', async () => {
    const { parseSettings, settingsToFile, DEFAULT_SETTINGS } = await import('../src/lib/settings');
    const s = { ...DEFAULT_SETTINGS, tableTypes: [tt as never], hiddenTables: ['roulette'] };
    const back = parseSettings(settingsToFile(s));
    expect(back.tableTypes).toEqual(s.tableTypes);
    expect(back.hiddenTables).toEqual(['roulette']);
  });
});

describe('리비전 기록 (v1.23)', () => {
  it('다음 리비전 기호', async () => {
    const { nextRev } = await import('../src/lib/revisions');
    expect(['A', 'B', 'Z', 'AZ', 'a', '0', '9', '09', 'R3', 'Rev B', '1.2', '', '가'].map(nextRev)).toEqual(['B', 'C', 'AA', 'BA', 'b', '1', '10', '10', 'R4', 'Rev C', '1.3', 'A', '가-1']);
  });

  it('발행: 첫 발행은 지금 리비전 그대로, 그다음은 다음 기호 · 기록 고치면 지금 리비전도 따라감', async () => {
    const r = await import('../src/lib/revisions');
    const { emptyMeta } = await import('../src/types');
    let m = emptyMeta();
    expect(r.proposedRev(m)).toBe('A');
    m = r.issueRevision(m, { rev: 'A', date: '2026-11-27', desc: '최초 발행', by: '홍', checked: '김', approved: '이' });
    expect(r.proposedRev(m)).toBe('B');
    m = r.issueRevision(m, { rev: 'B', date: '2026-12-01', desc: '리더 교체', by: '홍' });
    expect([m.revision, r.currentRevision(m)?.desc]).toEqual(['B', '리더 교체']);
    m = r.setRevisions(m, m.revisions!.slice(0, 1));
    expect([m.revision, m.revisions!.length]).toEqual(['A', 1]);
    m = r.setRevisions(m, []);
    expect('revisions' in m).toBe(false);
    // 손으로 리비전을 바꾸면 표제란 작성·검토·승인은 기록과 안 맞으므로 쓰지 않음
    expect(r.currentRevision({ revision: 'C', revisions: [{ rev: 'B', date: '', desc: '', by: '' }] })).toBeUndefined();
  });

  it('파일 검사: 기호 없는 줄·이상한 날짜는 버리거나 비움, 빈 기록은 칸 없음', async () => {
    const { parseDoc, serialize, emptyDoc } = await import('../src/lib/doc');
    const d = emptyDoc();
    const raw = JSON.parse(serialize({ ...d, meta: { ...d.meta, revisions: [{ rev: 'A', date: '2026/11/27', desc: 'x', by: 'h', checked: 7 }, { rev: '', date: '2026-11-27' }] as never } }));
    const back = parseDoc(JSON.stringify(raw));
    expect(back.meta.revisions).toEqual([{ rev: 'A', date: '', desc: 'x', by: 'h' }]);
    expect('revisions' in parseDoc(serialize(d)).meta).toBe(false);
  });

  it('지난 리비전을 발행한 보관함 버전 찾기', async () => {
    const { baseVersionOf, issueComment } = await import('../src/lib/revisions');
    const vs = [
      { ver: 1, revision: 'A', comment: '처음 저장' },
      { ver: 2, revision: 'A', comment: issueComment({ rev: 'A', desc: '최초 발행' }) },
      { ver: 3, revision: 'A', comment: '케이블 수정' },
      { ver: 4, revision: 'B', comment: '' },
    ];
    expect(baseVersionOf(vs, 'A')).toBe(2);
    expect(baseVersionOf(vs, 'B')).toBe(4);
    expect(baseVersionOf(vs, 'C')).toBeNull();
  });

  it('PDF: 표제란 위 리비전 표(최근 3개, 최근이 위), 발행일·작성/검토/승인, 4개 이상이면 기록 쪽', async () => {
    const { buildPrintHtml } = await import('../src/lib/pdf');
    const { emptyMeta } = await import('../src/types');
    const revisions = ['A', 'B', 'C', 'D'].map((rev, i) => ({ rev, date: `2026-12-0${i + 1}`, desc: `변경 ${rev}`, by: '홍', checked: '김', approved: '이' }));
    const meta = { ...emptyMeta(), revision: 'D', revisions };
    const html = buildPrintHtml({ title: 'T', meta, sheets: [{ name: '1', dataUrl: '' }], rows: [], patches: [], devices: [], racks: [] });
    const rv = html.slice(html.indexOf('<table class="rv">'), html.indexOf('</table>', html.indexOf('<table class="rv">')));
    expect(rv.indexOf('변경 D')).toBeLessThan(rv.indexOf('변경 B'));
    expect(rv).not.toContain('변경 A');
    expect(html).toContain('<th>발행일</th><td>2026-12-04</td>');
    expect(html).toContain('홍 / 김 / 이');
    expect(html).toContain('<h2>리비전 기록');
    const plain = buildPrintHtml({ title: 'T', meta: emptyMeta(), sheets: [{ name: '1', dataUrl: '' }], rows: [], patches: [], devices: [], racks: [] });
    expect(plain).not.toContain('<table class="rv">');
    expect(plain).toContain('<th>작성일</th>');
  });
});

describe('리비전 기록 정리 (v1.23.1)', () => {
  it('보관함 메모에서 발행한 리비전 찾기, 기호 겹침 검사', async () => {
    const { issuedVersions, revTaken } = await import('../src/lib/revisions');
    expect(issuedVersions([
      { ver: 2, comment: 'Rev A 발행 — 최초 발행' },
      { ver: 5, comment: 'Rev B 발행' },
      { ver: 7, comment: 'Rev B 발행 — 다시' },
      { ver: 8, comment: 'Rev Bx 메모' },
      { ver: 9, comment: '케이블 수정' },
    ])).toEqual({ A: 2, B: 7 });
    const log = [{ rev: 'A', date: '', desc: '', by: '' }, { rev: 'B', date: '', desc: '', by: '' }];
    expect([revTaken(log, 'B'), revTaken(log, ' B ', 1), revTaken(log, 'A', 1), revTaken(log, 'C')]).toEqual([true, false, true, false]);
  });
});
