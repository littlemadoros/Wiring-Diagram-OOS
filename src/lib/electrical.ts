/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 전기·신호 점검
 * - 전원 케이블: AC/DC 불일치, 전압 불일치, 주파수 불일치
 * - 전원 출력: 연결된 부하 합계 vs 공급 정격·퓨즈/차단기 정격·케이블 허용 전류
 *   (분배기·분전반은 출력 부하를 입력으로 모으고, AC→DC 전원 공급기는 전력으로 환산)
 * - 접지 정보 누락, 결선표 핀 오류, 신호 변환기 목록
 */
import { POWER_SIGNALS, isPowerSignal, signalDef } from '../signals';
import type { CableEdge, DeviceNode, HarnessWire, Port, PortElec, PowerKind, Protection } from '../types';
import { fmtConnectorInfo } from './connectors';
import { fmtPinPath, harnessIssues, pinEndpoints } from './pinpath';
import { isPassive, terminalIssues, terminalRows } from './terminals';
import { TERM } from '../signals';
import { tr } from '../i18n';

export type IssueLevel = 'error' | 'warn' | 'info';
export interface ElecIssue {
  level: IssueLevel;
  kind: string;
  msg: string;
  nodeId?: string;
  edgeId?: string;
}

export interface Eff extends PortElec {
  kind?: PowerKind;
}

/** 포트의 전기 정보 (종류는 신호에서 기본값: 전원=AC, DC 전원=DC) */
export const effElec = (p: Port): Eff => ({ ...p.elec, kind: p.elec?.kind ?? POWER_SIGNALS[p.signal] });
export const isPowerPort = (p: Port) => isPowerSignal(p.signal) || !!p.elec?.kind;

export const fmtVolts = (e: Eff) => (e.volts == null ? '' : e.voltsMax ? `${e.volts}~${e.voltsMax}V` : `${e.volts}V`);
export const fmtElec = (e: Eff) => [e.kind, fmtVolts(e), e.amps != null ? `${e.amps}A` : '', e.kind === 'AC' && e.hz ? `${e.hz}Hz` : ''].filter(Boolean).join(' ');
const PROTECT_LABEL: Record<string, string> = { fuse: tr('퓨즈'), breaker: tr('차단기'), elcb: tr('누전차단기') };
export const fmtProtect = (p?: Protection) =>
  p ? [PROTECT_LABEL[p.kind] ?? p.kind, p.ratingA != null ? `${p.ratingA}A` : '', p.spec ?? ''].filter(Boolean).join(' ') : '';
const r1 = (n: number) => Math.round(n * 100) / 100;

/** 공급 전압이 부하의 허용 범위 안인지 (범위가 없으면 ±10%). 모르면 null */
export function voltsOk(src: Eff, dst: Eff): boolean | null {
  if (src.volts == null || dst.volts == null) return null;
  const lo = dst.voltsMax ? dst.volts : dst.volts * 0.9;
  const hi = dst.voltsMax ?? dst.volts * 1.1;
  return src.volts >= lo - 1e-9 && src.volts <= hi + 1e-9;
}

interface Load {
  amps: number;
  /** 값을 모르는 부하 수 */
  unknown: number;
  /** 소비전력(W)에서 추정한 값 포함 */
  est: boolean;
}
const ZERO: Load = { amps: 0, unknown: 0, est: false };
const add = (a: Load, b: Load): Load => ({ amps: a.amps + b.amps, unknown: a.unknown + b.unknown, est: a.est || b.est });

/** 전원 효율 (AC→DC 변환 시 입력 전류 추정용) */
const PSU_EFFICIENCY = 0.85;

export interface PowerContext {
  nodes: Map<string, DeviceNode>;
  /** 포트 키 → 그 포트에 꽂힌 케이블 */
  byPort: Map<string, CableEdge[]>;
}

const key = (nodeId: string, portId?: string | null) => `${nodeId}|${portId ?? ''}`;

export function powerContext(nodes: DeviceNode[], edges: CableEdge[]): PowerContext {
  const byPort = new Map<string, CableEdge[]>();
  for (const e of edges) {
    for (const k of [key(e.source, e.sourceHandle), key(e.target, e.targetHandle)]) byPort.set(k, [...(byPort.get(k) ?? []), e]);
  }
  return { nodes: new Map(nodes.map((n) => [n.id, n])), byPort };
}

const portOf = (ctx: PowerContext, nodeId: string, portId?: string | null) => ctx.nodes.get(nodeId)?.data.ports.find((p) => p.id === portId);

/** 케이블의 반대쪽 끝 */
function otherEnd(e: CableEdge, nodeId: string, portId: string) {
  return e.source === nodeId && e.sourceHandle === portId ? { node: e.target, port: e.targetHandle } : { node: e.source, port: e.sourceHandle };
}

/** 장비의 전원 출력 포트 */
const powerOuts = (n: DeviceNode) => n.data.ports.filter((p) => isPowerPort(p) && p.dir === 'out');
const powerIns = (n: DeviceNode) => n.data.ports.filter((p) => isPowerPort(p) && p.dir !== 'out');

/** 전원 출력 포트에 걸린 부하 (A) */
export function outputLoad(ctx: PowerContext, nodeId: string, portId: string, seen = new Set<string>()): Load {
  const k = key(nodeId, portId);
  if (seen.has(k)) return ZERO;
  seen.add(k);
  let total = ZERO;
  for (const e of ctx.byPort.get(k) ?? []) {
    const o = otherEnd(e, nodeId, portId);
    const p = portOf(ctx, o.node, o.port);
    if (!p || !isPowerPort(p) || p.dir === 'out') continue;
    total = add(total, inputLoad(ctx, o.node, p, seen));
  }
  return total;
}

/** 전원 입력 포트가 끌어가는 전류 (A) */
export function inputLoad(ctx: PowerContext, nodeId: string, p: Port, seen = new Set<string>()): Load {
  const n = ctx.nodes.get(nodeId);
  if (!n) return ZERO;
  const me = effElec(p);
  const outs = powerOuts(n);
  if (outs.length) {
    // 분배기·분전반·전원 공급기: 출력 부하를 입력으로 환산
    let sameKind = ZERO;
    let watts = 0;
    let unknown = 0;
    let est = false;
    for (const o of outs) {
      const l = outputLoad(ctx, nodeId, o.id, seen);
      const oe = effElec(o);
      unknown += l.unknown;
      est ||= l.est;
      // 같은 종류이고 출력 전압이 입력 허용 범위 안이면 그대로 통과(분배), 아니면 전력으로 환산(변환)
      if (oe.kind === me.kind && voltsOk(oe, me) !== false) sameKind = add(sameKind, { ...l, unknown: 0 });
      else if (oe.volts != null) watts += l.amps * oe.volts;
      else if (l.amps > 0) unknown += 1;
    }
    let amps = sameKind.amps;
    if (watts > 0) {
      // 입력 전압이 범위면 낮은 전압 기준 (전류가 가장 큰 경우)
      if (me.volts) {
        amps += watts / me.volts / PSU_EFFICIENCY;
        est = true;
      } else unknown += 1;
    }
    return { amps, unknown, est: est || sameKind.est };
  }
  if (me.amps != null) return { amps: me.amps, unknown: 0, est: false };
  // 소비전력(W)으로 추정 (전원 입력이 하나일 때)
  const ins = powerIns(n);
  if (n.data.powerW && me.volts && ins.length === 1) return { amps: n.data.powerW / me.volts, unknown: 0, est: true };
  return { amps: 0, unknown: 1, est: false };
}

export interface CircuitRow {
  nodeId: string;
  device: string;
  port: string;
  portId: string;
  elec: string;
  kind?: PowerKind;
  ratedA: number | null;
  protect: string;
  protectA: number | null;
  loads: number;
  loadA: number;
  unknown: number;
  est: boolean;
  /** 공급·보호 정격 중 작은 값 대비 사용률 (%) */
  usage: number | null;
  verdict: 'ok' | 'warn' | 'error' | 'unknown';
}

export interface ElecReport {
  issues: ElecIssue[];
  circuits: CircuitRow[];
  converters: { nodeId: string; device: string; model: string; from: string[]; to: string[] }[];
  /** 문제(오류)가 있는 케이블·장비 */
  badEdges: Set<string>;
  badNodes: Set<string>;
  counts: Record<IssueLevel, number>;
}

/** 신호 변환기: 입력 신호와 출력 신호가 다른 장비 (전원·접지 제외) */
function converters(nodes: DeviceNode[]) {
  const skip = (s: string) => isPowerSignal(s) || s === 'GND';
  const fmt = (p: Port) => `${signalDef(p.signal).label}${p.format ? ` ${p.format}` : ''}`;
  return nodes.flatMap((n) => {
    if (n.data.passthrough) return [];
    const ins = n.data.ports.filter((p) => p.dir === 'in' && !skip(p.signal));
    const outs = n.data.ports.filter((p) => p.dir === 'out' && !skip(p.signal));
    if (!ins.length || !outs.length) return [];
    const a = new Set(ins.map((p) => p.signal));
    const b = new Set(outs.map((p) => p.signal));
    const differs = [...b].some((s) => !a.has(s)) || [...a].some((s) => !b.has(s));
    if (!differs) return [];
    return [{ nodeId: n.id, device: n.data.name, model: n.data.model, from: [...new Set(ins.map(fmt))], to: [...new Set(outs.map(fmt))] }];
  });
}

export function electricalReport(nodes: DeviceNode[], edges: CableEdge[]): ElecReport {
  const ctx = powerContext(nodes, edges);
  const issues: ElecIssue[] = [];
  const badEdges = new Set<string>();
  const badNodes = new Set<string>();
  const push = (i: ElecIssue) => {
    issues.push(i);
    if (i.level === 'error') {
      if (i.edgeId) badEdges.add(i.edgeId);
      if (i.nodeId) badNodes.add(i.nodeId);
    }
  };
  const name = (id: string) => ctx.nodes.get(id)?.data.name ?? id;

  const termPowerNoted = new Set<string>();
  // ── 케이블 단위 ──
  for (const e of edges) {
    const sp = portOf(ctx, e.source, e.sourceHandle);
    const tp = portOf(ctx, e.target, e.targetHandle);
    if (!sp || !tp) continue;
    const label = `${e.data?.cableNo ?? ''} ${name(e.source)} → ${name(e.target)}`;
    // 단자대를 거치는 연결: 단자 단위 전기 점검은 하지 않음 (단자대마다 참고 1건)
    if (sp.signal === TERM || tp.signal === TERM) {
      const other = sp.signal === TERM ? tp : sp;
      const strip = ctx.nodes.get(sp.signal === TERM ? e.source : e.target);
      if (isPowerPort(other) && strip && !termPowerNoted.has(strip.id)) {
        termPowerNoted.add(strip.id);
        push({ level: 'info', kind: '단자대', msg: tr('{0}: 단자대를 거치는 전원은 전압·부하 계산에서 빠짐 (단자도에서 확인)', { 0: strip.data.name }), nodeId: strip.id });
      }
      continue;
    }
    const sPow = isPowerPort(sp);
    const tPow = isPowerPort(tp);
    if (sPow !== tPow) {
      push({ level: 'error', kind: '전원 연결', msg: tr('{0}: 전원 포트와 신호 포트가 연결됨', { 0: label }), edgeId: e.id });
      continue;
    }
    if (sPow && tPow) {
      // 출력 → 입력 방향으로 정리
      const [src, dst] = sp.dir === 'in' || tp.dir === 'out' ? [effElec(tp), effElec(sp)] : [effElec(sp), effElec(tp)];
      if (src.kind && dst.kind && src.kind !== dst.kind) push({ level: 'error', kind: 'AC/DC', msg: tr('{0}: {1} 공급 → {2} 입력', { 0: label, 1: src.kind, 2: dst.kind }), edgeId: e.id });
      else {
        const ok = voltsOk(src, dst);
        if (ok === false) push({ level: 'error', kind: '전압', msg: tr('{0}: 공급 {1} → 입력 {2} (전압 불일치)', { 0: label, 1: fmtVolts(src), 2: fmtVolts(dst) }), edgeId: e.id });
        if (src.kind === 'AC' && src.hz && dst.hz && src.hz !== dst.hz) push({ level: 'warn', kind: '주파수', msg: `${label}: ${src.hz}Hz → ${dst.hz}Hz`, edgeId: e.id });
      }
    }
    // 결선표 핀 확인
    const wires = e.data?.wires ?? [];
    if (wires.length) {
      const aPins = new Set((sp.pins ?? []).map((p) => p.pin));
      const bPins = new Set((tp.pins ?? []).map((p) => p.pin));
      const badA = aPins.size ? wires.filter((w) => w.a && !aPins.has(w.a)).map((w) => w.a) : [];
      const badB = bPins.size ? wires.filter((w) => w.b && !bPins.has(w.b)).map((w) => w.b) : [];
      if (badA.length || badB.length)
        push({ level: 'warn', kind: '결선표', msg: tr('{0}: 핀맵에 없는 핀 {1}', { 0: label, 1: [...badA.map((x) => tr('출발 {0}', { 0: x })), ...badB.map((x) => tr('도착 {0}', { 0: x }))].join(', ') }), edgeId: e.id });
      const dupB = wires.map((w) => w.b).filter((b, i, arr) => b && arr.indexOf(b) !== i);
      if (dupB.length) push({ level: 'warn', kind: '결선표', msg: tr('{0}: 도착 핀 중복 {1}', { 0: label, 1: [...new Set(dupB)].join(', ') }), edgeId: e.id });
    }
  }

  // ── 전원 출력: 부하 vs 정격 ──
  const circuits: CircuitRow[] = [];
  for (const n of nodes) {
    for (const p of powerOuts(n)) {
      const conns = ctx.byPort.get(key(n.id, p.id)) ?? [];
      if (!conns.length && !p.elec?.amps && !p.protect) continue;
      const el = effElec(p);
      const load = outputLoad(ctx, n.id, p.id);
      const rated = el.amps ?? null;
      const protA = p.protect?.ratingA ?? null;
      const limit = [rated, protA].filter((x): x is number => x != null && x > 0);
      const lim = limit.length ? Math.min(...limit) : null;
      const usage = lim && load.amps > 0 ? Math.round((load.amps / lim) * 100) : null;
      let verdict: CircuitRow['verdict'] = lim == null || (load.amps === 0 && load.unknown) ? 'unknown' : 'ok';
      const where = `${n.data.name} ${p.name}`;
      if (rated != null && load.amps > rated + 1e-9) {
        verdict = 'error';
        push({ level: 'error', kind: '과부하', msg: tr('{0}: 부하 {1}A > 공급 정격 {2}A{3}', { 0: where, 1: r1(load.amps), 2: rated, 3: load.est ? tr(' (추정 포함)') : '' }), nodeId: n.id });
      } else if (protA != null && load.amps > protA + 1e-9) {
        verdict = 'error';
        push({ level: 'error', kind: '보호 장치', msg: tr('{0}: 부하 {1}A > {2} 정격', { 0: where, 1: r1(load.amps), 2: fmtProtect(p.protect) }), nodeId: n.id });
      } else if (lim && load.amps > lim * 0.8) {
        verdict = 'warn';
        push({ level: 'warn', kind: '여유 부족', msg: tr('{0}: 부하 {1}A = 정격의 {2}% (80% 초과)', { 0: where, 1: r1(load.amps), 2: usage }), nodeId: n.id });
      }
      if (protA != null && rated != null && protA > rated) {
        push({ level: 'warn', kind: '보호 장치', msg: tr('{0}: {1}가 공급 정격 {2}A보다 커서 과전류를 막지 못함', { 0: where, 1: fmtProtect(p.protect), 2: rated }), nodeId: n.id });
        if (verdict === 'ok') verdict = 'warn';
      }
      if (load.unknown && conns.length) push({ level: 'info', kind: '전류 미입력', msg: tr('{0}: 소비 전류를 모르는 부하 {1}개 (합계에서 빠짐)', { 0: where, 1: load.unknown }), nodeId: n.id });
      // 케이블 허용 전류
      for (const e of conns) {
        const ratedA = e.data?.ratedA;
        if (ratedA == null) continue;
        const o = otherEnd(e, n.id, p.id);
        const op = portOf(ctx, o.node, o.port);
        if (!op) continue;
        const l = inputLoad(ctx, o.node, op);
        if (l.amps > ratedA + 1e-9) push({ level: 'error', kind: '케이블 전류', msg: tr('{0} {1} → {2}: {3}A > 케이블 허용 {4}A', { 0: e.data?.cableNo, 1: where, 2: name(o.node), 3: r1(l.amps), 4: ratedA }), edgeId: e.id });
      }
      circuits.push({
        nodeId: n.id, device: n.data.name, port: p.name, portId: p.id, elec: fmtElec(el), kind: el.kind, ratedA: rated, protect: fmtProtect(p.protect), protectA: protA,
        loads: conns.length, loadA: r1(load.amps), unknown: load.unknown, est: load.est, usage, verdict,
      });
    }
  }

  // ── 전원 입력의 보호 장치 (예: 장비 주 퓨즈) ──
  for (const n of nodes) {
    for (const p of powerIns(n)) {
      const protA = p.protect?.ratingA;
      if (protA == null) continue;
      const l = inputLoad(ctx, n.id, p);
      if (l.amps > protA + 1e-9) push({ level: 'error', kind: '보호 장치', msg: tr('{0} {1}: 입력 부하 {2}A > {3}', { 0: n.data.name, 1: p.name, 2: r1(l.amps), 3: fmtProtect(p.protect) }), nodeId: n.id });
      else if (l.amps > protA * 0.8) push({ level: 'warn', kind: '여유 부족', msg: tr('{0} {1}: 입력 부하 {2}A = {3}의 {4}%', { 0: n.data.name, 1: p.name, 2: r1(l.amps), 3: fmtProtect(p.protect), 4: Math.round((l.amps / protA) * 100) }), nodeId: n.id });
    }
  }

  // ── 접지 ──
  for (const n of nodes) {
    const ac = powerIns(n).some((p) => effElec(p).kind === 'AC');
    const bonded = n.data.ports.some((p) => p.signal === 'GND' && (ctx.byPort.get(key(n.id, p.id))?.length ?? 0) > 0);
    const g = n.data.ground;
    if (ac && !g && !bonded) push({ level: 'info', kind: '접지', msg: tr('{0}: AC 전원 장비인데 접지 정보가 없음', { 0: n.data.name }), nodeId: n.id });
    if (g?.ohm != null && g.ohm > 100) push({ level: 'warn', kind: '접지', msg: tr('{0}: 접지 저항 {1}Ω (참고 기준 100Ω 초과)', { 0: n.data.name, 1: g.ohm }), nodeId: n.id });
    // 핀맵 중복
    for (const p of n.data.ports) {
      const pins = (p.pins ?? []).map((x) => x.pin).filter(Boolean);
      const dup = pins.filter((x, i) => pins.indexOf(x) !== i);
      if (dup.length) push({ level: 'warn', kind: '핀맵', msg: tr('{0} {1}: 핀 번호 중복 {2}', { 0: n.data.name, 1: p.name, 2: [...new Set(dup)].join(', ') }), nodeId: n.id });
    }
  }

  harnessIssues(nodes, edges).forEach(push);
  terminalIssues(terminalRows(nodes, edges), nodes).forEach(push);

  const counts = { error: 0, warn: 0, info: 0 };
  issues.forEach((i) => counts[i.level]++);
  const order = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { issues, circuits, converters: converters(nodes), badEdges, badNodes, counts };
}

/** 양쪽 포트 핀맵에서 같은 이름(기능)끼리 이어 결선표 자동 작성 */
export function autoWires(src?: Port, dst?: Port) {
  const a = src?.pins ?? [];
  const b = dst?.pins ?? [];
  const norm = (s: string) => s.trim().toUpperCase().replace(/[\s_-]/g, '');
  return a
    .map((pa) => {
      const pb = b.find((x) => norm(x.name) === norm(pa.name)) ?? (b.length ? undefined : null);
      return pb === undefined ? null : { a: pa.pin, b: pb?.pin ?? pa.pin, color: pa.wire ?? pb?.wire ?? '', note: pa.name };
    })
    .filter((w): w is { a: string; b: string; color: string; note: string } => !!w);
}

/** 하네스 자동 결선: 첫 포트(본선)의 핀 이름과 같은 이름의 핀을 나머지 포트에서 찾아 연결 */
export function autoHarnessWires(ports: Port[]): HarnessWire[] {
  const [main, ...rest] = ports;
  if (!main) return [];
  const norm = (s: string) => s.trim().toUpperCase().replace(/[\s_-]/g, '');
  const out: HarnessWire[] = [];
  for (const mp of main.pins ?? []) {
    if (!mp.name) continue;
    for (const bp of rest) {
      for (const q of bp.pins ?? []) if (norm(q.name) === norm(mp.name)) out.push({ ap: main.id, a: mp.pin, bp: bp.id, b: q.pin, ...(mp.wire ? { color: mp.wire } : {}), note: mp.name });
    }
  }
  return out;
}

/** 엑셀에서 복사한 표(탭/쉼표 구분) → 핀맵. 첫 줄이 제목이면 건너뜀 */
export function parsePinTable(text: string) {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.split(l.includes('\t') ? '\t' : ',').map((c) => c.trim()))
    .filter((r) => r.some(Boolean));
  if (rows.length && /^(핀|pin|no|번호)/i.test(rows[0][0] ?? '') && !/\d/.test(rows[0][0])) rows.shift();
  return rows.map((r) => ({ pin: r[0] ?? '', name: r[1] ?? '', wire: r[2] ?? '', note: r[3] ?? '' }));
}

// ── 핀맵·결선표 목록 ──────────────────────────────
export interface PinRow { nodeId: string; device: string; port: string; connector: string; part: string; pin: string; name: string; wire: string; note: string; harness: boolean; ends: string; assumed: boolean }
export interface WireRow { edgeId?: string; nodeId?: string; kind: 'cable' | 'harness'; cableNo: string; from: string; to: string; a: string; b: string; color: string; note: string; gauge: string; mark: string }

export function pinmapRows(nodes: DeviceNode[], edges: CableEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pname = (nid: string, h?: string | null) => byId.get(nid)?.data.ports.find((p) => p.id === h)?.name ?? '';
  const ends = pinEndpoints(nodes, edges);
  const pins: PinRow[] = nodes.flatMap((n) =>
    n.data.ports.flatMap((p) =>
      (p.pins ?? []).map((x) => {
        const paths = ends.get(`${n.id}|${p.id}|${x.pin}`) ?? [];
        return {
          nodeId: n.id, device: n.data.name, port: p.name, connector: p.connector ?? '', part: fmtConnectorInfo(p.connectorInfo),
          pin: x.pin, name: x.name, wire: x.wire ?? '', note: x.note ?? '', harness: isPassive(n),
          ends: paths.map(fmtPinPath).join(' / '), assumed: paths.some((q) => q.assumed),
        };
      }),
    ),
  );
  const wires: WireRow[] = [
    ...edges.flatMap((e) =>
      (e.data?.wires ?? []).map((w) => ({
        kind: 'cable' as const,
        edgeId: e.id,
        cableNo: e.data?.cableNo ?? '',
        from: `${byId.get(e.source)?.data.name ?? ''} ${pname(e.source, e.sourceHandle)}`,
        to: `${byId.get(e.target)?.data.name ?? ''} ${pname(e.target, e.targetHandle)}`,
        a: w.a, b: w.b, color: w.color ?? '', note: w.note ?? '', gauge: w.gauge || e.data?.gauge || '', mark: w.mark ?? '',
      })),
    ),
    ...nodes.flatMap((n) =>
      n.data.harness
        ? (n.data.harnessWires ?? []).map((w) => ({
            kind: 'harness' as const,
            nodeId: n.id,
            cableNo: n.data.name,
            from: pname(n.id, w.ap),
            to: pname(n.id, w.bp),
            a: w.a, b: w.b, color: w.color ?? '', note: w.note ?? '', gauge: w.gauge ?? '', mark: w.mark ?? '',
          }))
        : [],
    ),
  ];
  return { pins, wires };
}

const LEVEL_LABEL: Record<IssueLevel, string> = { error: tr('오류'), warn: tr('주의'), info: tr('참고') };
export const levelLabel = (l: IssueLevel) => LEVEL_LABEL[l];
const VERDICT_LABEL: Record<CircuitRow['verdict'], string> = { ok: tr('정상'), warn: tr('주의'), error: tr('초과'), unknown: tr('정보 부족') };
export const verdictLabel = (v: CircuitRow['verdict']) => VERDICT_LABEL[v];
