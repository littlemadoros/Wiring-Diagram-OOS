/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 커넥터 라이브러리
 * - 기본 커넥터: 표준 핀 배열이 정해진 것(RS-232, RJ45, USB, HDMI, IEC …)과 자주 쓰는 하네스 커넥터
 * - 사용자 커넥터: 데스크톱은 사용자 데이터 폴더의 connectors.json, 브라우저는 localStorage
 * - 포트에 적용하면 커넥터 정보와 핀 목록이 포트에 복사됨 (도면 파일만으로 다른 PC에서도 보임)
 */
import type { ConnectorDef, ConnectorInfo, PinDef, Port } from '../types';
import { desktop } from './fileio';
import { tr } from '../i18n';

const P = (pin: string | number, name: string, wire?: string): PinDef => ({ pin: String(pin), name, ...(wire ? { wire } : {}) });

/** 핀 이름 없이 번호만 있는 n핀 커넥터 */
const numbered = (n: number) => Array.from({ length: n }, (_, i) => P(i + 1, ''));

function family(prefix: string, base: Omit<ConnectorDef, 'id' | 'name' | 'pins' | 'rows' | 'cols'>, counts: number[], dual: boolean, pn?: (n: number) => string): ConnectorDef[] {
  return counts.map((n) => ({
    ...base,
    id: `builtin-${prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${n}`,
    name: `${prefix} ${n}P`,
    rows: dual ? 2 : 1,
    cols: dual ? n / 2 : n,
    pins: numbered(n),
    ...(pn ? { housingPN: pn(n) } : {}),
    builtin: true,
  }));
}

export const BUILTIN_CONNECTORS: ConnectorDef[] = [
  {
    id: 'builtin-dsub9-rs232', name: 'D-sub 9 RS-232 (DTE)', gender: 'M', rows: 2, cols: 5, builtin: true,
    pins: [P(1, 'DCD'), P(2, 'RXD'), P(3, 'TXD'), P(4, 'DTR'), P(5, 'GND'), P(6, 'DSR'), P(7, 'RTS'), P(8, 'CTS'), P(9, 'RI')],
    note: tr('수 커넥터 정면 기준 위 1~5, 아래 6~9'),
  },
  {
    id: 'builtin-rj45-t568b', name: 'RJ45 (T568B)', rows: 1, cols: 8, builtin: true,
    pins: [P(1, 'BI_DA+', tr('흰/주황')), P(2, 'BI_DA−', tr('주황')), P(3, 'BI_DB+', tr('흰/초록')), P(4, 'BI_DC+', tr('파랑')), P(5, 'BI_DC−', tr('흰/파랑')), P(6, 'BI_DB−', tr('초록')), P(7, 'BI_DD+', tr('흰/갈색')), P(8, 'BI_DD−', tr('갈색'))],
    note: tr('10/100M: 1·2 송신, 3·6 수신'),
  },
  {
    id: 'builtin-usb-a', name: 'USB-A', rows: 1, cols: 4, builtin: true,
    pins: [P(1, 'VBUS', tr('빨강')), P(2, 'D−', tr('흰')), P(3, 'D+', tr('초록')), P(4, 'GND', tr('검정'))],
  },
  {
    id: 'builtin-hdmi-a', name: 'HDMI Type A', gender: 'F', rows: 2, cols: 10, builtin: true,
    pins: [
      P(1, 'TMDS Data2+'), P(2, 'Data2 Shield'), P(3, 'TMDS Data2−'), P(4, 'TMDS Data1+'), P(5, 'Data1 Shield'), P(6, 'TMDS Data1−'),
      P(7, 'TMDS Data0+'), P(8, 'Data0 Shield'), P(9, 'TMDS Data0−'), P(10, 'TMDS Clock+'), P(11, 'Clock Shield'), P(12, 'TMDS Clock−'),
      P(13, 'CEC'), P(14, 'Utility/HEAC+'), P(15, 'SCL (DDC)'), P(16, 'SDA (DDC)'), P(17, 'DDC/CEC GND'), P(18, '+5V'), P(19, 'Hot Plug Detect'),
    ],
    note: tr('홀수 핀 윗줄, 짝수 핀 아랫줄'),
  },
  {
    id: 'builtin-iec-c14', name: tr('IEC C14 (전원 인렛)'), gender: 'M', rows: 1, cols: 3, builtin: true,
    pins: [P('L', tr('L (활선)'), tr('갈색')), P('N', tr('N (중성선)'), tr('청색')), P('PE', tr('PE (접지)'), tr('녹황'))],
  },
  {
    id: 'builtin-iec-c13', name: tr('IEC C13 (전원 코드)'), gender: 'F', rows: 1, cols: 3, builtin: true,
    pins: [P('L', tr('L (활선)'), tr('갈색')), P('N', tr('N (중성선)'), tr('청색')), P('PE', tr('PE (접지)'), tr('녹황'))],
  },
  {
    id: 'builtin-xlr3', name: tr('XLR 3핀 (밸런스 오디오)'), rows: 1, cols: 3, builtin: true,
    pins: [P(1, 'GND (Shield)'), P(2, 'Hot (+)'), P(3, 'Cold (−)')],
  },
  {
    id: 'builtin-dc-jack', name: tr('DC 잭 5.5/2.1'), gender: 'F', rows: 1, cols: 2, builtin: true,
    pins: [P('C', tr('+ (중심)'), tr('빨강')), P('S', tr('− (바깥)'), tr('검정'))],
    note: tr('중심 + 가 일반적이나 장비 표시 확인'),
  },
  ...family('Molex Mini-Fit Jr', { maker: 'Molex', terminalPN: '39-00-0039', gender: 'F', note: tr('4.2mm 2열. 부품번호는 제조사 자료로 확인') }, [2, 4, 6, 8, 10, 12, 14, 16, 20, 24], true, (n) => `39-01-2${String(n).padStart(2, '0')}0`),
  ...family('Molex Micro-Fit 3.0', { maker: 'Molex', terminalPN: '43030-0001', gender: 'F', note: tr('3.0mm 2열. 부품번호는 제조사 자료로 확인') }, [2, 4, 6, 8, 10, 12, 14, 16, 20, 24], true, (n) => `43025-${String(n).padStart(2, '0')}00`),
  ...family('JST XH', { maker: 'JST', terminalPN: 'SXH-001T-P0.6', gender: 'F', note: tr('2.5mm 1열') }, [2, 3, 4, 5, 6, 7, 8, 10, 12], false, (n) => `XHP-${n}`),
  ...family(tr('단자대'), { note: tr('나사 단자') }, [2, 3, 4, 6, 8, 10, 12], false),
];

// ── 사용자 커넥터 저장 ─────────────────────────────
const LS_KEY = 'wiring-diagram:connectors:v1';
const FILE_KIND = 'wiring-diagram-connectors';

export async function loadUserConnectors(): Promise<ConnectorDef[]> {
  try {
    const raw = desktop ? await desktop.readConnectors() : localStorage.getItem(LS_KEY);
    return raw ? parseConnectorFile(raw) : [];
  } catch {
    return [];
  }
}

export async function saveUserConnectors(list: ConnectorDef[]) {
  const text = connectorsToFile(list);
  if (desktop) await desktop.writeConnectors(text);
  else localStorage.setItem(LS_KEY, text);
}

export const connectorsToFile = (list: ConnectorDef[]) =>
  JSON.stringify({ kind: FILE_KIND, version: 1, connectors: list.filter((c) => !c.builtin) }, null, 2);

export function parseConnectorFile(text: string): ConnectorDef[] {
  const raw = JSON.parse(text);
  if (raw?.kind !== FILE_KIND || !Array.isArray(raw.connectors)) throw new Error(tr('커넥터 라이브러리 파일이 아닙니다.'));
  return (raw.connectors as ConnectorDef[])
    .filter((c) => c && typeof c.name === 'string' && Array.isArray(c.pins))
    .map((c) => ({ ...c, id: c.id || newConnectorId(), builtin: false, pins: c.pins.map((p) => ({ ...p, pin: String(p.pin ?? ''), name: String(p.name ?? '') })) }));
}

export const newConnectorId = () => `conn-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 가져온 커넥터 합치기: 같은 이름이면 덮어씀 */
export function mergeConnectors(current: ConnectorDef[], incoming: ConnectorDef[]) {
  const byName = new Map(current.map((c) => [c.name, c]));
  for (const c of incoming) byName.set(c.name, { ...c, id: byName.get(c.name)?.id ?? c.id });
  return [...byName.values()];
}

// ── 포트에 적용 ─────────────────────────────────
export type ApplyMode = 'keep' | 'replace';

/**
 * 커넥터를 포트에 적용한 결과 (포트 패치).
 * keep: 같은 핀 번호에 이미 적은 신호 이름·선 색은 유지, replace: 라이브러리 내용으로 덮어씀
 */
export function applyConnector(port: Port, def: ConnectorDef, mode: ApplyMode = 'keep'): Partial<Port> {
  const old = new Map((port.pins ?? []).map((p) => [p.pin, p]));
  const pins = def.pins.map((p) => {
    const o = mode === 'keep' ? old.get(p.pin) : undefined;
    return { pin: p.pin, name: o?.name || p.name, ...(o?.wire || p.wire ? { wire: o?.wire || p.wire } : {}), ...(o?.note || p.note ? { note: o?.note || p.note } : {}) };
  });
  // keep: 라이브러리에 없는 핀 번호에 적어 둔 내용은 뒤에 남김
  if (mode === 'keep') for (const o of port.pins ?? []) if (!def.pins.some((p) => p.pin === o.pin) && (o.name || o.wire)) pins.push(o);
  const info: ConnectorInfo = { libId: def.id, maker: def.maker, housingPN: def.housingPN, terminalPN: def.terminalPN, gender: def.gender, rows: def.rows, cols: def.cols };
  return { connector: def.name, connectorInfo: Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined && v !== '')) as ConnectorInfo, pins };
}

/** 포트의 핀맵·커넥터 → 라이브러리 항목 (사용자 커넥터로 저장) */
export function connectorFromPort(port: Port): ConnectorDef {
  const i = port.connectorInfo ?? {};
  return {
    id: newConnectorId(),
    name: port.connector || tr('{0} 커넥터', { 0: port.name }),
    maker: i.maker, housingPN: i.housingPN, terminalPN: i.terminalPN, gender: i.gender, rows: i.rows, cols: i.cols,
    pins: (port.pins ?? []).map((p) => ({ ...p })),
  };
}

/** 핀 배치 그림용 행·열 (정보가 없으면 핀 수로 정함) */
export function pinGrid(count: number, info?: ConnectorInfo) {
  const rows = Math.max(1, info?.rows ?? (count > 12 ? 2 : 1));
  const cols = Math.max(1, info?.cols ?? Math.ceil(count / rows));
  return { rows, cols };
}

export const fmtConnectorInfo = (i?: ConnectorInfo) =>
  i
    ? [i.maker, i.housingPN && tr('하우징 {0}', { 0: i.housingPN }), i.terminalPN && tr('터미널 {0}', { 0: i.terminalPN }), i.gender === 'M' ? tr('수') : i.gender === 'F' ? tr('암') : '']
        .filter(Boolean)
        .join(' · ')
    : '';
