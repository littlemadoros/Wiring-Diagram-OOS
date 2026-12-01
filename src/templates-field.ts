/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 센서·RFID·출입 장비 템플릿 (v1.11)
 * - 센서: 접점(DI/DO)·RS-485·아날로그(4-20mA) 출력, DC 12/24V 전원
 * - RFID: 리더(안테나 포트 RF 동축) ↔ 안테나, 멀티플렉서, 출입용 카드 리더(Wiegand)
 * 전원 입력에는 전압·전류를 넣어 두어 전기 점검(전원 용량·전압 불일치)에 바로 쓰임
 */
import type { Port, PortDir, PortElec, Signal } from './types';
import type { DeviceTemplate } from './templates';
import { tr } from './i18n';

const dc = (volts: number, amps: number): PortElec => ({ kind: 'DC', volts, amps });

/** DC 전원 입력 포트 */
const dcIn = (volts: number, amps: number, connector = tr('단자'), id = 'in-dc'): Port => ({
  id,
  name: `DC ${volts}V IN`,
  dir: 'in',
  signal: 'DC',
  connector,
  elec: dc(volts, amps),
  pins: [
    { pin: '1', name: `+${volts}V`, wire: tr('빨강') },
    { pin: '2', name: '0V', wire: tr('검정') },
  ],
});

/** 같은 종류 포트 n개: 이름 뒤에 번호 */
const many = (dir: PortDir, signal: Signal, n: number, name: string, idBase: string, extra: Partial<Port> = {}): Port[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${idBase}-${i + 1}`, name: n === 1 ? name : `${name} ${i + 1}`, dir, signal, ...extra }));

const contact = (id: string, name: string, dir: PortDir = 'out', nc = true): Port => ({
  id,
  name,
  dir,
  signal: 'DIO',
  connector: '단자',
  format: nc ? tr('무전압 접점 NC') : tr('무전압 접점 NO'),
  pins: [
    { pin: '1', name: nc ? 'NC' : 'NO' },
    { pin: '2', name: 'COM' },
  ],
});

const rs485 = (id = 'io-rs485', name = 'RS-485'): Port => ({
  id,
  name,
  dir: 'io',
  signal: 'RS485',
  connector: '단자',
  format: 'Modbus RTU 9600 8N1',
  pins: [
    { pin: '1', name: 'A (D+)' },
    { pin: '2', name: 'B (D-)' },
    { pin: '3', name: 'GND' },
  ],
});

const lan = (id = 'io-lan', name = 'LAN', poe = false): Port => ({ id, name, dir: 'io', signal: 'LAN', connector: 'RJ45', ...(poe ? { format: 'PoE (802.3af)' } : {}) });

const rfOut = (n: number, connector: string, format?: string): Port[] =>
  Array.from({ length: n }, (_, i) => ({ id: `out-ant-${i + 1}`, name: `ANT ${i + 1}`, dir: 'out' as const, signal: 'RF', connector, ...(format ? { format } : {}) }));

const wiegandPins = [
  { pin: '1', name: '+12V', wire: tr('빨강') },
  { pin: '2', name: 'GND', wire: tr('검정') },
  { pin: '3', name: 'D0', wire: tr('초록') },
  { pin: '4', name: 'D1', wire: tr('흰색') },
  { pin: '5', name: 'LED', wire: tr('갈색') },
  { pin: '6', name: 'BEEP', wire: tr('노랑') },
];

export const SENSOR_CATEGORY = tr('센서');
export const RFID_CATEGORY = 'RFID';

export const FIELD_TEMPLATES: DeviceTemplate[] = [
  // ── 센서 ──
  {
    key: 'sensor-door', category: SENSOR_CATEGORY, icon: '⊓',
    defaults: { category: SENSOR_CATEGORY, name: tr('도어 센서'), model: tr('마그네틱 MC-38'), ports: [contact('out-door', tr('도어 접점'))] },
  },
  {
    key: 'sensor-pir', category: SENSOR_CATEGORY, icon: '◔',
    defaults: { category: SENSOR_CATEGORY, name: tr('PIR 동작 감지기'), model: 'PIR-12', powerW: 0.3, ports: [dcIn(12, 0.025), contact('out-alarm', tr('알람 접점')), contact('out-tamper', tr('탬퍼 접점'))] },
  },
  {
    key: 'sensor-temp', category: SENSOR_CATEGORY, icon: '🌡',
    defaults: { category: SENSOR_CATEGORY, name: tr('온습도 센서'), model: 'TH-485 (Modbus)', powerW: 0.5, ports: [dcIn(24, 0.02), rs485()] },
  },
  {
    key: 'sensor-smoke', category: SENSOR_CATEGORY, icon: '◌',
    defaults: { category: SENSOR_CATEGORY, name: tr('연기 감지기'), model: tr('SD-24 (광전식)'), powerW: 1.2, ports: [dcIn(24, 0.05), contact('out-fire', tr('화재 접점'), 'out', false)] },
  },
  {
    key: 'sensor-vibration', category: SENSOR_CATEGORY, icon: '≋',
    defaults: { category: SENSOR_CATEGORY, name: tr('진동·충격 센서'), model: 'VS-12', powerW: 0.3, ports: [dcIn(12, 0.02), contact('out-alarm', tr('알람 접점'))] },
  },
  {
    key: 'sensor-leak', category: SENSOR_CATEGORY, icon: '💧',
    defaults: { category: SENSOR_CATEGORY, name: tr('누수 감지기'), model: 'WL-12', powerW: 0.5, ports: [dcIn(12, 0.04), { id: 'in-probe', name: tr('감지 케이블'), dir: 'in', signal: 'ANALOG', connector: '단자' }, contact('out-leak', tr('누수 접점'))] },
  },
  {
    key: 'sensor-ct', category: SENSOR_CATEGORY, icon: '⊚',
    defaults: { category: SENSOR_CATEGORY, name: tr('전류 센서 (CT)'), model: 'CT-50A 4-20mA', powerW: 0.6, ports: [dcIn(24, 0.025), { id: 'out-ai', name: '4-20mA OUT', dir: 'out', signal: 'ANALOG', connector: '단자', format: '4-20mA = 0-50A', pins: [{ pin: '1', name: 'I+' }, { pin: '2', name: 'I-' }] }] },
  },
  {
    key: 'sensor-counter', category: SENSOR_CATEGORY, icon: '⇵',
    defaults: { category: SENSOR_CATEGORY, name: tr('피플 카운터'), model: tr('3D 스테레오 (PoE)'), powerW: 5, ports: [lan('io-lan', 'LAN (PoE)', true)] },
  },
  {
    key: 'sensor-io', category: SENSOR_CATEGORY, icon: '▦',
    defaults: {
      category: SENSOR_CATEGORY, name: tr('센서 I/O 모듈'), model: 'DI8 · DO4 · AI2', powerW: 2.4,
      ports: [
        dcIn(24, 0.1),
        ...many('in', 'DIO', 8, 'DI', 'in-di', { connector: '단자' }),
        ...many('in', 'ANALOG', 2, 'AI', 'in-ai', { connector: '단자', format: '4-20mA' }),
        ...many('out', 'DIO', 4, 'DO', 'out-do', { connector: '단자', format: tr('릴레이 30V 1A') }),
        rs485(),
        { ...lan(), format: 'Modbus TCP' },
      ],
    },
  },

  // ── RFID ──
  {
    key: 'rfid-reader-uhf', category: RFID_CATEGORY, icon: '⌬',
    defaults: {
      category: RFID_CATEGORY, name: tr('UHF RFID 리더'), model: tr('4포트 920MHz'), powerW: 12,
      ports: [
        ...rfOut(4, 'RP-TNC', '920MHz 30dBm'),
        lan('io-lan', 'LAN (PoE+)', true),
        { id: 'io-rs232', name: 'RS-232', dir: 'io', signal: 'RS232', connector: 'D-sub 9' },
        ...many('in', 'DIO', 2, 'GPI', 'in-gpi', { connector: '단자' }),
        ...many('out', 'DIO', 2, 'GPO', 'out-gpo', { connector: '단자' }),
        dcIn(12, 1.5, tr('DC 잭 5.5/2.1')),
      ],
    },
  },
  {
    key: 'rfid-ant-uhf', category: RFID_CATEGORY, icon: '◇',
    defaults: { category: RFID_CATEGORY, name: tr('UHF RFID 안테나'), model: tr('패널 9dBi 원형편파'), ports: [{ id: 'in-rf', name: 'RF IN', dir: 'in', signal: 'RF', connector: 'N-type', format: '902-928MHz' }] },
  },
  {
    key: 'rfid-reader-hf', category: RFID_CATEGORY, icon: '⌬',
    defaults: {
      category: RFID_CATEGORY, name: tr('테이블 RFID 리더 (HF)'), model: tr('8안테나 13.56MHz'), powerW: 8,
      ports: [...rfOut(8, 'SMA', '13.56MHz'), rs485(), lan(), dcIn(24, 0.35)],
    },
  },
  {
    key: 'rfid-ant-table', category: RFID_CATEGORY, icon: '▱',
    defaults: { category: RFID_CATEGORY, name: tr('테이블 RFID 안테나'), model: tr('HF 베팅 구역'), ports: [{ id: 'in-rf', name: 'RF IN', dir: 'in', signal: 'RF', connector: 'SMA', format: '13.56MHz' }] },
  },
  {
    key: 'rfid-ant-tray', category: RFID_CATEGORY, icon: '▤',
    defaults: { category: RFID_CATEGORY, name: tr('칩 트레이 RFID 안테나'), model: tr('HF 칩 트레이'), ports: [{ id: 'in-rf', name: 'RF IN', dir: 'in', signal: 'RF', connector: 'SMA', format: '13.56MHz' }] },
  },
  {
    key: 'rfid-mux', category: RFID_CATEGORY, icon: '⑃',
    defaults: {
      category: RFID_CATEGORY, name: tr('RFID 안테나 멀티플렉서'), model: '1×8', powerW: 1,
      ports: [
        { id: 'in-rf', name: 'RF IN', dir: 'in', signal: 'RF', connector: 'RP-TNC' },
        ...rfOut(8, 'RP-TNC'),
        { id: 'in-ctl', name: tr('제어 (GPO)'), dir: 'in', signal: 'DIO', connector: '단자' },
        dcIn(12, 0.08),
      ],
    },
  },
  {
    key: 'rfid-desktop', category: RFID_CATEGORY, icon: '▭',
    defaults: { category: RFID_CATEGORY, name: tr('데스크탑 RFID 리더'), model: 'USB HF/UHF', ports: [{ id: 'io-usb', name: 'USB', dir: 'io', signal: 'USB', connector: 'USB-A' }] },
  },
  {
    key: 'rfid-card-reader', category: RFID_CATEGORY, icon: '▯',
    defaults: { category: RFID_CATEGORY, name: tr('출입 카드 리더'), model: tr('RF 카드 (Wiegand 26)'), powerW: 1.2, ports: [{ id: 'out-wg', name: 'Wiegand OUT', dir: 'out', signal: 'WIEGAND', connector: '단자', format: 'Wiegand 26bit', pins: wiegandPins }] },
  },
  {
    key: 'rfid-access-ctl', category: RFID_CATEGORY, icon: '⊡',
    defaults: {
      category: RFID_CATEGORY, name: tr('출입 컨트롤러'), model: tr('2도어'), powerW: 6,
      ports: [
        ...many('in', 'WIEGAND', 2, 'Wiegand IN', 'in-wg', { connector: '단자', pins: wiegandPins }),
        ...many('in', 'DIO', 2, tr('도어 센서'), 'in-door', { connector: '단자' }),
        ...many('in', 'DIO', 2, tr('퇴실 버튼'), 'in-exit', { connector: '단자' }),
        ...many('out', 'DIO', 2, tr('도어락 릴레이'), 'out-lock', { connector: '단자', format: tr('릴레이 NO/NC 30V 2A') }),
        lan(),
        dcIn(12, 0.5),
      ],
    },
  },
];
