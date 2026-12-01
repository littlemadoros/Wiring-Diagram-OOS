/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 신호 종류 설정.
 * 새 신호는 이 목록에 한 줄 추가하면 팔레트·포트 편집·범례·케이블 목록에 모두 반영됩니다.
 * - connector: 케이블을 만들 때 기본으로 채울 커넥터
 * - cableTypes: 케이블 속성에서 고를 수 있는 케이블 종류 (직접 입력도 가능)
 * - dashed: 제어/네트워크/전원처럼 영상 신호와 구분할 선은 점선
 */
import { tr } from './i18n';
export interface SignalDef {
  id: string;
  label: string;
  /** 한국어 이름 (다른 언어 화면에서도 한국어 CSV를 읽으려고) */
  ko?: string;
  color: string;
  connector: string;
  cableTypes: string[];
  dashed?: boolean;
}

export const SIGNAL_DEFS: SignalDef[] = [
  { id: 'HDMI', label: 'HDMI', color: '#2563eb', connector: 'HDMI-A', cableTypes: ['HDMI 2.0', 'HDMI 2.1', tr('광 HDMI (AOC)')] },
  { id: 'DP', label: 'DP', color: '#9333ea', connector: 'DP', cableTypes: ['DP 1.4', 'DP 2.1'] },
  { id: 'DVI', label: 'DVI', color: '#0891b2', connector: 'DVI-D', cableTypes: [tr('DVI-D 싱글링크'), tr('DVI-D 듀얼링크')] },
  { id: 'VGA', label: 'VGA', color: '#64748b', connector: 'D-sub 15', cableTypes: ['VGA'] },
  { id: 'SDI', label: 'SDI', color: '#ea580c', connector: 'BNC', cableTypes: [tr('3G-SDI 동축'), tr('12G-SDI 동축')] },
  { id: 'HDBaseT', label: 'HDBaseT', color: '#db2777', connector: 'RJ45', cableTypes: ['CAT6A STP', 'CAT6 STP'] },
  { id: 'LAN', label: 'LAN', color: '#16a34a', connector: 'RJ45', cableTypes: ['CAT5e', 'CAT6', 'CAT6A'], dashed: true },
  { id: 'FIBER', label: tr('광'), ko: '광', color: '#ca8a04', connector: 'LC', cableTypes: [tr('싱글모드'), tr('멀티모드 OM3'), tr('멀티모드 OM4')] },
  { id: 'USB', label: 'USB', color: '#0f766e', connector: 'USB-A', cableTypes: ['USB 2.0', 'USB 3.0', tr('액티브 USB 연장')] },
  { id: 'AUDIO', label: tr('오디오'), ko: '오디오', color: '#dc2626', connector: 'XLR', cableTypes: [tr('마이크 케이블'), tr('스피커 케이블'), tr('RCA 케이블')] },
  { id: 'RS232', label: 'RS-232', color: '#7c3aed', connector: 'D-sub 9', cableTypes: [tr('RS-232 직결'), tr('RS-232 크로스')], dashed: true },
  { id: 'IR', label: 'IR', color: '#a16207', connector: '3.5mm', cableTypes: [tr('IR 에미터 케이블')], dashed: true },
  { id: 'POWER', label: tr('전원'), ko: '전원', color: '#334155', connector: 'C13', cableTypes: [tr('전원 코드 C13-C14'), tr('전원 코드 C19-C20')], dashed: true },
  // ── 장비 내부 (게임기 등) ──
  { id: 'DC', label: tr('DC 전원'), ko: 'DC 전원', color: '#b91c1c', connector: 'Molex', cableTypes: [tr('DC 하네스'), tr('24V 하네스'), tr('12V 하네스')], dashed: true },
  { id: 'HARNESS', label: tr('I/O 하네스'), ko: 'I/O 하네스', color: '#78716c', connector: 'Molex', cableTypes: [tr('I/O 하네스'), tr('리본 케이블')] },
  { id: 'SWITCH', label: tr('스위치'), ko: '스위치', color: '#4d7c0f', connector: '단자', cableTypes: [tr('스위치 하네스')], dashed: true },
  { id: 'LED', label: tr('LED·조명'), ko: 'LED·조명', color: '#d97706', connector: 'JST', cableTypes: [tr('LED 하네스')] },
  { id: 'LVDS', label: 'LVDS', color: '#0e7490', connector: 'LVDS', cableTypes: [tr('LVDS 케이블')] },
  { id: 'EDP', label: 'eDP', color: '#6d28d9', connector: 'eDP', cableTypes: [tr('eDP 케이블')] },
  { id: 'SPDIF', label: 'S/PDIF', color: '#be185d', connector: 'RCA', cableTypes: [tr('S/PDIF 케이블')] },
  { id: 'TERM', label: tr('단자'), ko: '단자', color: '#475569', connector: '단자대', cableTypes: [tr('전선'), 'IV 2.5sq', 'KIV 1.5sq', tr('다심 케이블')] },
  // ── 센서·RFID·출입 (v1.11) ──
  { id: 'RS485', label: 'RS-485', color: '#9d174d', connector: '단자', cableTypes: [tr('RS-485 실드 2P (AWG24)'), 'STP 2P'], dashed: true },
  { id: 'RF', label: tr('RF 동축'), ko: 'RF 동축', color: '#0369a1', connector: 'RP-TNC', cableTypes: ['LMR-195', 'LMR-240', 'LMR-400', 'RG-58', 'RG-174'] },
  { id: 'WIEGAND', label: 'Wiegand', color: '#854d0e', connector: '단자', cableTypes: [tr('Wiegand 6심 실드 (AWG22)'), tr('8심 실드')], dashed: true },
  { id: 'DIO', label: tr('접점·DI/DO'), ko: '접점·DI/DO', color: '#15803d', connector: '단자', cableTypes: [tr('신호선 2심 (AWG22)'), tr('실드 2심'), tr('다심 신호 케이블')], dashed: true },
  { id: 'ANALOG', label: tr('아날로그'), ko: '아날로그', color: '#c2410c', connector: '단자', cableTypes: [tr('실드 2심 (4-20mA)'), tr('실드 3심 (0-10V)')], dashed: true },
  { id: 'GND', label: tr('접지'), ko: '접지', color: '#65a30d', connector: '링 단자', cableTypes: [tr('접지선 GV 2.5sq'), tr('접지선 GV 4sq'), tr('본딩 브레이드')], dashed: true },
];

/** 전원 신호 (전압·전류·보호 장치 입력 대상) */
export const POWER_SIGNALS: Record<string, 'AC' | 'DC'> = { POWER: 'AC', DC: 'DC' };
export const isPowerSignal = (id: string) => id in POWER_SIGNALS;
/** 단자대 포트: 어떤 신호든 받고, 케이블 여러 개를 꽂을 수 있음 */
export const TERM = 'TERM';

/** 케이블 속성의 커넥터 선택 목록 (직접 입력도 가능) */
export const CONNECTORS = [
  'HDMI-A', 'Mini HDMI', 'Micro HDMI', 'DP', 'Mini DP', 'USB-C', 'DVI-D', 'D-sub 15',
  'BNC', 'RJ45', 'LC', 'SC', 'USB-A', 'USB-B', 'XLR', 'TRS 6.3mm', '3.5mm', 'RCA',
  'Phoenix', 'D-sub 9', 'C13', 'C14', 'C19', 'C20', tr('220V 플러그'),
  'Molex', 'Molex Mini-Fit', 'Molex Micro-Fit', 'JST', 'JST XH', tr('단자대'), tr('링 단자'), tr('Y 단자'), tr('DC 잭 5.5/2.1'),
  'RP-TNC', 'TNC', 'RP-SMA', 'SMA', 'N-type', 'MMCX', 'U.FL', tr('단자'), tr('M12 4핀'), tr('M12 8핀'), 'RJ12',
  'USB Micro-B', tr('전용 커넥터'),
];

const BY_ID = new Map(SIGNAL_DEFS.map((s) => [s.id, s]));

/** 목록에 없는 신호(다른 PC에서 만든 파일 등)도 회색으로 표시 */
export function signalDef(id: string): SignalDef {
  return BY_ID.get(id) ?? { id, label: id, color: '#64748b', connector: '', cableTypes: [] };
}

export const signalColor = (id: string) => signalDef(id).color;
export const SIGNAL_IDS = SIGNAL_DEFS.map((s) => s.id);

/** 장비 포트(소켓) 커넥터에 꽂히는 케이블 쪽 커넥터. 이름이 짝이 다른 것만 (전원 인렛 C14 ↔ 플러그 C13 등) */
const MATE: Record<string, string> = { C14: 'C13', C13: 'C14', C20: 'C19', C19: 'C20', 단자대: tr('단자') };
/** 케이블 끝 커넥터 기본값: 포트에 커넥터가 적혀 있으면 그 짝(단자대에는 단자), 없으면 신호 기본 커넥터 */
export function mateConnector(port: string | undefined, fallback: string) {
  const c = port?.trim();
  if (!c) return fallback;
  return MATE[c] ?? c;
}
