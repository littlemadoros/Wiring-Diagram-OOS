/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { DeviceInfo, DeviceNode, Port, PortDir, PortElec, Signal } from './types';
import { terminalPorts } from './lib/terminals';
import { FIELD_TEMPLATES } from './templates-field';
import { EXTRA_TEMPLATES } from './templates-extra';
import { N_, tr } from './i18n';

/** 포트 묶음 생성: ports('in', 'HDMI', 4) → HDMI IN 1~4 */
function ports(dir: PortDir, signal: Signal, count: number, label = signal): Port[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${dir}-${signal}-${i + 1}`.toLowerCase(),
    name: count === 1 ? `${label} ${dir.toUpperCase()}` : `${label} ${dir.toUpperCase()} ${i + 1}`,
    dir,
    signal,
  }));
}

const AC220: PortElec = { kind: 'AC', volts: 220, hz: 60 };
const withElec = (list: Port[], elec: PortElec): Port[] => list.map((p) => ({ ...p, elec: { ...elec } }));

/** 패치 패널 포트: 후면 n(입력) ↔ 전면 n(출력) */
function patchPorts(signal: Signal, count: number): Port[] {
  const sig = signal.toLowerCase();
  return [
    ...Array.from({ length: count }, (_, i) => ({ id: `in-${sig}-${i + 1}`, name: tr('후면 {0}', { 0: i + 1 }), dir: 'in' as const, signal })),
    ...Array.from({ length: count }, (_, i) => ({ id: `out-${sig}-${i + 1}`, name: tr('전면 {0}', { 0: i + 1 }), dir: 'out' as const, signal })),
  ];
}

export interface DeviceTemplate {
  key: string;
  category: string;
  icon: string;
  defaults: Omit<DeviceInfo, 'location'>;
  /** 사용자가 저장한 템플릿 (내 장비) */
  user?: boolean;
  /** 팔레트에 보일 이름 (없으면 장비 이름) */
  label?: string;
  /** 팔레트 작은 글씨 뒤에 붙일 말 (예: 규격 버전) */
  badge?: string;
}

export const USER_CATEGORY = '내 장비'; // 분류 이름은 데이터(설정·파일에 저장) — 화면에서만 tr()

/** 기본 장비 팔레트. 현장 장비는 "템플릿으로 저장"으로 내 장비에 추가하세요. */
export const BUILTIN_TEMPLATES: DeviceTemplate[] = [
  { key: 'media-player', category: '소스', icon: '▶', defaults: { category: '소스', name: tr('미디어 플레이어'), model: 'MP-100', ports: [...ports('out', 'HDMI', 1), ...ports('out', 'LAN', 1)] } },
  { key: 'pc', category: '소스', icon: '🖥', defaults: { category: '소스', name: tr('운영 PC'), model: 'WS-01', ports: [...ports('out', 'HDMI', 1), ...ports('out', 'DP', 1), ...ports('out', 'LAN', 1), ...ports('io', 'USB', 2)] } },
  { key: 'camera', category: '소스', icon: '◉', defaults: { category: '소스', name: tr('카메라'), model: 'CAM-SDI', ports: ports('out', 'SDI', 1) } },
  { key: 'sdi-hdmi', category: '변환/분배', icon: '⇄', defaults: { category: '변환/분배', name: tr('SDI→HDMI 컨버터'), model: 'CV-SH', ports: [...ports('in', 'SDI', 1), ...ports('out', 'HDMI', 1)] } },
  { key: 'splitter', category: '변환/분배', icon: '⑂', defaults: { category: '변환/분배', name: tr('HDMI 분배기 1×2'), model: 'SP-12', ports: [...ports('in', 'HDMI', 1), ...ports('out', 'HDMI', 2)] } },
  { key: 'hdbt-tx', category: '전송', icon: '⇥', defaults: { category: '전송', name: tr('HDBaseT 송신기'), model: 'HDBT-TX', ports: [...ports('in', 'HDMI', 1), ...ports('out', 'HDBaseT', 1)] } },
  { key: 'hdbt-rx', category: '전송', icon: '⇤', defaults: { category: '전송', name: tr('HDBaseT 수신기'), model: 'HDBT-RX', ports: [...ports('in', 'HDBaseT', 1), ...ports('out', 'HDMI', 1)] } },
  { key: 'matrix', category: '스위칭', icon: '▦', defaults: { category: '스위칭', name: tr('매트릭스 스위처 4×4'), model: 'MX-44', ports: [...ports('in', 'HDMI', 4), ...ports('out', 'HDMI', 4), ...ports('out', 'LAN', 1)] } },
  { key: 'wall-controller', category: '스위칭', icon: '▤', defaults: { category: '스위칭', name: tr('월컨트롤러'), model: 'WC-408', ports: [...ports('in', 'HDMI', 4), ...ports('out', 'HDMI', 8), ...ports('out', 'LAN', 1)] } },
  { key: 'display', category: '디스플레이', icon: '▭', defaults: { category: '디스플레이', name: 'LCD', model: '55" DID', ports: ports('in', 'HDMI', 1) } },
  { key: 'monitor', category: '디스플레이', icon: '▢', defaults: { category: '디스플레이', name: tr('프리뷰 모니터'), model: '27"', ports: [...ports('in', 'HDMI', 1), ...ports('in', 'DP', 1)] } },
  { key: 'amp', category: '오디오', icon: '♪', defaults: { category: '오디오', name: tr('앰프'), model: 'AMP-2CH', ports: [...ports('in', 'AUDIO', 2, 'AUDIO'), ...ports('out', 'AUDIO', 2, 'SPK')] } },
  { key: 'speaker', category: '오디오', icon: '◖', defaults: { category: '오디오', name: tr('스피커'), model: 'SPK', ports: ports('in', 'AUDIO', 1, 'SPK') } },
  { key: 'patch-hdmi', category: '패치', icon: '⧉', defaults: { category: '패치', name: tr('HDMI 패치 패널'), model: 'PP-HDMI8', ports: patchPorts('HDMI', 8), passthrough: true } },
  { key: 'patch-sdi', category: '패치', icon: '⧉', defaults: { category: '패치', name: tr('SDI 패치베이'), model: 'PB-SDI16', ports: patchPorts('SDI', 16), passthrough: true } },
  { key: 'patch-lan', category: '패치', icon: '⧉', defaults: { category: '패치', name: tr('LAN 패치 패널'), model: 'PP-24', ports: patchPorts('LAN', 24), passthrough: true } },
  { key: 'switch', category: '네트워크/전원', icon: '⋮⋮', defaults: { category: '네트워크/전원', name: tr('네트워크 스위치'), model: 'SW-8P', ports: ports('in', 'LAN', 8, 'LAN') } },
  {
    key: 'pdu', category: '네트워크/전원', icon: 'ϟ',
    defaults: { category: '네트워크/전원', name: tr('전원 분배기(PDU)'), model: 'PDU-8', ports: [{ id: 'in-power-1', name: 'AC IN', dir: 'in', signal: 'POWER', connector: 'C20', elec: AC220 }, ...withElec(ports('out', 'POWER', 8, tr('전원')), AC220)] },
  },
  // ── 전기 ──
  {
    key: 'breaker-panel', category: '전기', icon: '⊟',
    defaults: {
      category: '전기', name: tr('분전반'), model: tr('분기 6회로'),
      ports: [
        { id: 'in-main', name: tr('주 입력'), dir: 'in', signal: 'POWER', connector: '단자대', elec: AC220 },
        ...Array.from({ length: 6 }, (_, i): Port => ({ id: `out-cb-${i + 1}`, name: `CB${i + 1}`, dir: 'out', signal: 'POWER', connector: '단자대', elec: { ...AC220, amps: 20 }, protect: { kind: 'breaker', ratingA: 20, spec: 'C20' } })),
      ],
    },
  },
  {
    key: 'psu-24v', category: '전기', icon: '⎓',
    defaults: {
      category: '전기', name: tr('AC/DC 전원 공급기'), model: '24V 10A',
      ports: [
        { id: 'in-ac', name: 'AC IN', dir: 'in', signal: 'POWER', connector: 'C14', elec: { kind: 'AC', volts: 100, voltsMax: 240, hz: 60 } },
        { id: 'out-dc', name: '+24V', dir: 'out', signal: 'DC', connector: '단자대', elec: { kind: 'DC', volts: 24, amps: 10 } },
      ],
    },
  },
  {
    key: 'fuse-block', category: '전기', icon: '⧈',
    defaults: {
      category: '전기', name: tr('DC 퓨즈 블록'), model: tr('6회로'),
      ports: [
        { id: 'in-dc', name: tr('DC 입력'), dir: 'in', signal: 'DC', connector: '단자대', elec: { kind: 'DC', volts: 24 } },
        ...Array.from({ length: 6 }, (_, i): Port => ({ id: `out-f-${i + 1}`, name: `F${i + 1}`, dir: 'out', signal: 'DC', connector: '단자대', elec: { kind: 'DC', volts: 24, amps: 5 }, protect: { kind: 'fuse', ratingA: 5, spec: tr('5A 블레이드') } })),
      ],
    },
  },
  {
    key: 'harness-y', category: '전기', icon: '⑂',
    defaults: {
      category: '전기', name: tr('분기 하네스'), model: tr('Y 2갈래'), harness: true,
      ports: [
        { id: 'h-main', name: tr('본선'), dir: 'io', signal: 'HARNESS', side: 'left' },
        { id: 'h-a', name: tr('분기 A'), dir: 'io', signal: 'HARNESS', side: 'right' },
        { id: 'h-b', name: tr('분기 B'), dir: 'io', signal: 'HARNESS', side: 'right' },
      ],
    },
  },
  {
    key: 'terminal-strip', category: '전기', icon: '▥',
    defaults: { category: '전기', name: tr('단자대 X1'), model: tr('12단자'), terminal: { prefix: 'X1', count: 12 }, ports: terminalPorts({ prefix: 'X1', count: 12 }) },
  },
  {
    key: 'ground-bar', category: '전기', icon: '⏚',
    defaults: { category: '전기', name: tr('접지 바'), model: tr('8단자'), ports: Array.from({ length: 8 }, (_, i): Port => ({ id: `gnd-${i + 1}`, name: `GND ${i + 1}`, dir: 'io', signal: 'GND', side: i % 2 ? 'right' : 'left', connector: '링 단자' })) },
  },  ...FIELD_TEMPLATES,
  ...EXTRA_TEMPLATES,
];

export const CATEGORY_ORDER = [USER_CATEGORY, N_('규격'), N_('소스'), N_('PC·주변기기'), N_('변환/분배'), N_('젠더'), N_('전송'), N_('스위칭'), N_('패치'), N_('디스플레이'), N_('카지노'), N_('오디오'), N_('네트워크/전원'), N_('센서'), N_('RFID'), N_('전기')];

/** 템플릿으로 장비 노드 생성 */
export function instantiate(t: DeviceTemplate, id: string, x: number, y: number, patch: Partial<DeviceNode['data']> = {}): DeviceNode {
  return {
    id,
    type: 'device',
    position: { x, y },
    data: { ...structuredClone(t.defaults), location: '', ...(t.icon && !t.defaults.icon ? { icon: t.icon } : {}), ...patch },
  };
}

export function makeNode(templateKey: string, id: string, x: number, y: number, patch: Partial<DeviceNode['data']> = {}): DeviceNode {
  const t = BUILTIN_TEMPLATES.find((t) => t.key === templateKey);
  if (!t) throw new Error(tr('템플릿 없음: {0}', { 0: templateKey }));
  return instantiate(t, id, x, y, patch);
}
