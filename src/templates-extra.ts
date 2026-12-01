/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * PC·주변기기, 영상 변환·분배, 젠더, 카지노 장비 템플릿 (v1.13)
 * - 값(해상도·전원·통신 방식)은 흔히 쓰는 기본값. 현장 기종과 다르면 장비 등록 창(✎)이나 속성 창에서 고쳐 씀
 * - 젠더(패시브 어댑터)는 통과형(passthrough): 신호 경로·패치 경로가 젠더를 지나 이어짐
 */
import type { Port, PortDir, PortElec, Signal } from './types';
import type { DeviceTemplate } from './templates';
import { tr } from './i18n';

const dc = (volts: number | null, amps: number | null): PortElec => ({ kind: 'DC', volts, amps });
const ac = (amps: number | null): PortElec => ({ kind: 'AC', volts: 220, voltsMax: 240, amps, hz: 60 });

const p = (id: string, name: string, dir: PortDir, signal: Signal, connector?: string, extra: Partial<Port> = {}): Port => ({
  id,
  name,
  dir,
  signal,
  ...(connector ? { connector } : {}),
  ...extra,
});
const many = (n: number, idBase: string, name: string, dir: PortDir, signal: Signal, connector?: string, extra: Partial<Port> = {}) =>
  Array.from({ length: n }, (_, i) => p(`${idBase}-${i + 1}`, `${name} ${i + 1}`, dir, signal, connector, extra));
const dcIn = (volts: number | null, amps: number | null, connector = tr('DC 잭 5.5/2.1'), id = 'in-dc') =>
  p(id, volts ? `DC ${volts}V IN` : 'DC IN', 'in', 'DC', connector, { elec: dc(volts, amps) });
const acIn = (amps: number | null, id = 'in-ac') => p(id, 'AC IN', 'in', 'POWER', 'C14', { elec: ac(amps) });

export const PERIPHERAL_CATEGORY = tr('PC·주변기기');
export const GENDER_CATEGORY = tr('젠더');
export const CASINO_CATEGORY = tr('카지노');

/** KVM 스위치: PC마다 HDMI 입력 + USB(PC 쪽 USB-B), 콘솔 쪽 HDMI 출력 + 키보드·마우스 USB */
const kvm = (n: number): DeviceTemplate => ({
  key: `kvm-${n}`,
  category: PERIPHERAL_CATEGORY,
  icon: '⌨',
  defaults: {
    category: PERIPHERAL_CATEGORY,
    name: tr('KVM 스위치 {0}포트', { 0: n }),
    model: `HDMI KVM ${n}:1`,
    powerW: 3,
    ports: [
      ...many(n, 'in-pc-hdmi', 'PC HDMI', 'in', 'HDMI', 'HDMI-A'),
      ...many(n, 'io-pc-usb', 'PC USB', 'io', 'USB', 'USB-B', { format: tr('USB 2.0 (PC 연결)') }),
      p('out-hdmi', tr('콘솔 HDMI OUT'), 'out', 'HDMI', 'HDMI-A', { format: '4K30 / 1080p60' }),
      p('io-kb', tr('키보드'), 'io', 'USB', 'USB-A'),
      p('io-mouse', tr('마우스'), 'io', 'USB', 'USB-A'),
      dcIn(5, 0.6),
    ],
  },
});

/** 1×n HDMI 분배기 (전원 어댑터 DC 5V) */
const splitter = (n: number): DeviceTemplate => ({
  key: `splitter-1x${n}`,
  category: '변환/분배',
  icon: '⑂',
  defaults: {
    category: '변환/분배',
    name: tr('HDMI 분배기 1×{0}', { 0: n }),
    model: `SP-1${n} 4K`,
    powerW: n <= 4 ? 5 : 10,
    ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), ...many(n, 'out-hdmi', 'HDMI OUT', 'out', 'HDMI', 'HDMI-A', { format: '4K30 HDCP 1.4' }), dcIn(5, n <= 4 ? 1 : 2)],
  },
});

/** 패시브 젠더 (통과형): 입력 하나 → 출력 하나 */
const gender = (key: string, name: string, model: string, inSig: Signal, inConn: string, outSig: Signal, outConn: string, format?: string): DeviceTemplate => ({
  key,
  category: GENDER_CATEGORY,
  icon: '⊸',
  defaults: {
    category: GENDER_CATEGORY,
    name,
    model,
    passthrough: true,
    ports: [p('in-1', `IN (${inConn})`, 'in', inSig, inConn, format ? { format } : {}), p('out-1', `OUT (${outConn})`, 'out', outSig, outConn, format ? { format } : {})],
  },
});

export const EXTRA_TEMPLATES: DeviceTemplate[] = [
  // ── PC·주변기기 ──
  kvm(2),
  kvm(4),
  {
    key: 'displaylink-hdmi', category: PERIPHERAL_CATEGORY, icon: '⇄',
    defaults: {
      category: PERIPHERAL_CATEGORY, name: tr('USB 3.0 → HDMI 어댑터'), model: 'DisplayLink 1080p', powerW: 2.5,
      ports: [
        p('in-usb', 'USB 3.0 IN', 'in', 'USB', 'USB-A', { format: tr('USB 3.0 5Gbps · DisplayLink 드라이버 필요 · 버스 전원') }),
        p('out-hdmi', 'HDMI OUT', 'out', 'HDMI', 'HDMI-A', { format: tr('최대 1920×1080 60Hz') }),
      ],
    },
  },
  {
    key: 'displaylink-dual', category: PERIPHERAL_CATEGORY, icon: '⇉',
    defaults: {
      category: PERIPHERAL_CATEGORY, name: tr('USB 3.0 → 듀얼 HDMI 어댑터'), model: tr('DisplayLink 듀얼 4K'), powerW: 4.5,
      ports: [
        p('in-usb', 'USB 3.0 IN', 'in', 'USB', 'USB-A', { format: tr('USB 3.0 5Gbps · DisplayLink 드라이버 필요') }),
        ...many(2, 'out-hdmi', 'HDMI OUT', 'out', 'HDMI', 'HDMI-A', { format: tr('최대 4K 60Hz') }),
      ],
    },
  },
  {
    key: 'usb-hub', category: PERIPHERAL_CATEGORY, icon: '⑃',
    defaults: { category: PERIPHERAL_CATEGORY, name: tr('USB 허브 4포트'), model: tr('USB 3.0 유전원'), powerW: 10, ports: [p('in-usb', tr('USB 업링크'), 'in', 'USB', 'USB-B'), ...many(4, 'out-usb', 'USB', 'out', 'USB', 'USB-A'), dcIn(5, 2)] },
  },
  {
    key: 'kb-mouse', category: PERIPHERAL_CATEGORY, icon: '⌨',
    defaults: { category: PERIPHERAL_CATEGORY, name: tr('키보드·마우스'), model: 'USB', ports: [p('io-kb', tr('키보드 USB'), 'io', 'USB', 'USB-A'), p('io-mouse', tr('마우스 USB'), 'io', 'USB', 'USB-A')] },
  },
  {
    key: 'touch-monitor', category: PERIPHERAL_CATEGORY, icon: '▢',
    defaults: { category: PERIPHERAL_CATEGORY, name: tr('터치 모니터'), model: tr('15.6" 정전식'), powerW: 12, ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), p('io-touch', tr('터치 USB'), 'io', 'USB', 'USB-B'), dcIn(12, 1.5)] },
  },

  // ── 변환/분배 ──
  splitter(4),
  splitter(8),
  {
    key: 'hdmi-dp', category: '변환/분배', icon: '⇄',
    defaults: {
      category: '변환/분배', name: tr('HDMI → DP 컨버터'), model: tr('액티브 4K30'), powerW: 1,
      ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), p('out-dp', 'DP OUT', 'out', 'DP', 'DP', { format: '4K30 / 1080p60' }), p('in-pwr', tr('USB 전원'), 'in', 'DC', 'USB Micro-B', { elec: dc(5, 0.5) })],
    },
  },
  {
    key: 'dp-hdmi', category: '변환/분배', icon: '⇄',
    defaults: {
      category: '변환/분배', name: tr('DP → HDMI 컨버터'), model: tr('액티브 4K60'),
      ports: [p('in-dp', 'DP IN', 'in', 'DP', 'DP', { format: tr('DP 1.2 · 액티브 (DP++ 아닌 출력도 가능)') }), p('out-hdmi', 'HDMI OUT', 'out', 'HDMI', 'HDMI-A', { format: '4K60' })],
    },
  },
  {
    key: 'hdmi-vga', category: '변환/분배', icon: '⇄',
    defaults: { category: '변환/분배', name: tr('HDMI → VGA 컨버터'), model: tr('1080p + 오디오'), ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), p('out-vga', 'VGA OUT', 'out', 'VGA', 'D-sub 15'), p('out-audio', 'AUDIO OUT', 'out', 'AUDIO', '3.5mm')] },
  },

  // ── 젠더 (패시브, 통과형) ──
  gender('gender-hdmi-ff', tr('HDMI 연장 젠더'), tr('F-F 커플러'), 'HDMI', 'HDMI-A', 'HDMI', 'HDMI-A'),
  gender('gender-hdmi-90', tr('HDMI 꺾임 젠더'), 'M-F 90°', 'HDMI', 'HDMI-A', 'HDMI', 'HDMI-A'),
  gender('gender-hdmi-dvi', tr('HDMI → DVI 젠더'), 'HDMI(F) - DVI-D(M)', 'HDMI', 'HDMI-A', 'DVI', 'DVI-D', tr('싱글 링크, 오디오 없음')),
  gender('gender-dvi-hdmi', tr('DVI → HDMI 젠더'), 'DVI-D(F) - HDMI(M)', 'DVI', 'DVI-D', 'HDMI', 'HDMI-A', tr('싱글 링크, 오디오 없음')),
  gender('gender-dp-hdmi', tr('DP → HDMI 젠더'), tr('패시브 (DP++ 필요)'), 'DP', 'DP', 'HDMI', 'HDMI-A', tr('출력 쪽 그래픽 카드가 DP++ 지원해야 함')),
  gender('gender-mdp-hdmi', tr('Mini DP → HDMI 젠더'), tr('패시브 (DP++ 필요)'), 'DP', 'Mini DP', 'HDMI', 'HDMI-A', tr('출력 쪽 그래픽 카드가 DP++ 지원해야 함')),
  gender('gender-usbc-hdmi', tr('USB-C → HDMI 젠더'), 'Alt Mode', 'USB', 'USB-C', 'HDMI', 'HDMI-A', tr('PC의 USB-C가 DP Alt Mode 지원해야 함')),
  gender('gender-usb-ext', tr('USB 연장 젠더'), 'A(F) - A(M)', 'USB', 'USB-A', 'USB', 'USB-A'),
  gender('gender-rj45', tr('RJ45 커플러'), 'F-F CAT6', 'LAN', 'RJ45', 'LAN', 'RJ45'),
  gender('gender-db9', tr('D-sub 9 젠더'), tr('M-F 스트레이트'), 'RS232', 'D-sub 9', 'RS232', 'D-sub 9'),
  gender('gender-null-modem', tr('널 모뎀 젠더'), 'D-sub 9 F-F', 'RS232', 'D-sub 9', 'RS232', 'D-sub 9', tr('TX↔RX, RTS↔CTS 교차')),

  // ── 카지노 장비 ──
  {
    key: 'casino-angel-eye', category: CASINO_CATEGORY, icon: '🂠',
    defaults: {
      category: CASINO_CATEGORY, name: tr('엔젤아이 슈'), model: tr('Angel Eye 전자 카드 슈'),
      ports: [
        p('io-data', tr('데이터'), 'io', 'USB', 'USB-B', { format: tr('테이블 컨트롤러·게임 PC와 통신 (기종별 USB·RS-232·LAN 확인)') }),
        dcIn(null, null, tr('전용 커넥터')),
      ],
    },
  },
  {
    key: 'casino-table-pc', category: CASINO_CATEGORY, icon: '🖥',
    defaults: {
      category: CASINO_CATEGORY, name: tr('테이블 게임 PC'), model: tr('바카라 결과 수집'), powerW: 60,
      ports: [
        ...many(2, 'io-usb', 'USB', 'io', 'USB', 'USB-A'),
        p('io-com', 'COM', 'io', 'RS232', 'D-sub 9'),
        ...many(2, 'out-hdmi', 'HDMI OUT', 'out', 'HDMI', 'HDMI-A'),
        p('io-lan', 'LAN', 'io', 'LAN', 'RJ45'),
        acIn(0.5),
      ],
    },
  },
  {
    key: 'casino-roadmap', category: CASINO_CATEGORY, icon: '▤',
    defaults: { category: CASINO_CATEGORY, name: tr('바카라 결과 표시기'), model: tr('로드맵 디스플레이 32"'), powerW: 60, ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), p('io-lan', 'LAN', 'io', 'LAN', 'RJ45'), acIn(0.4)] },
  },
  {
    key: 'casino-dealer-display', category: CASINO_CATEGORY, icon: '▢',
    defaults: { category: CASINO_CATEGORY, name: tr('딜러 모니터'), model: tr('10" 터치'), powerW: 10, ports: [p('in-hdmi', 'HDMI IN', 'in', 'HDMI', 'HDMI-A'), p('io-touch', tr('터치 USB'), 'io', 'USB', 'USB-B'), dcIn(12, 1)] },
  },
  {
    key: 'casino-limit-sign', category: CASINO_CATEGORY, icon: '▭',
    defaults: { category: CASINO_CATEGORY, name: tr('테이블 리밋 표시기'), model: 'LCD 7"', powerW: 6, ports: [p('io-lan', 'LAN', 'io', 'LAN', 'RJ45'), dcIn(12, 0.5)] },
  },
  {
    key: 'casino-shuffler', category: CASINO_CATEGORY, icon: '⟲',
    defaults: { category: CASINO_CATEGORY, name: tr('자동 카드 셔플러'), model: tr('연속·배치 셔플'), powerW: 100, ports: [p('io-svc', tr('서비스 포트'), 'io', 'USB', 'USB-B', { format: tr('점검·업데이트용') }), acIn(1)] },
  },
  {
    key: 'casino-roulette', category: CASINO_CATEGORY, icon: '◎',
    defaults: {
      category: CASINO_CATEGORY, name: tr('룰렛 휠 (번호 인식)'), model: tr('볼 센서 휠'), powerW: 15,
      ports: [p('out-result', tr('결과 출력'), 'out', 'RS232', 'D-sub 9', { format: tr('당첨 번호 직렬 출력') }), p('io-lan', 'LAN', 'io', 'LAN', 'RJ45'), dcIn(12, 1.2)],
    },
  },
  {
    key: 'casino-chip-sorter', category: CASINO_CATEGORY, icon: '◍',
    defaults: { category: CASINO_CATEGORY, name: tr('칩 정렬기'), model: tr('칩 소터'), powerW: 150, ports: [acIn(1.2)] },
  },
  {
    key: 'casino-slot', category: CASINO_CATEGORY, icon: '🎰',
    defaults: {
      category: CASINO_CATEGORY, name: tr('슬롯머신'), model: tr('비디오 슬롯'), powerW: 350,
      ports: [
        p('io-sas', 'SAS', 'io', 'RS232', 'D-sub 9', { format: tr('SAS 19200bps 8N1 + 웨이크업 비트') }),
        p('io-lan', tr('네트워크 (SMIB)'), 'io', 'LAN', 'RJ45'),
        p('out-door', tr('도어 접점'), 'out', 'DIO', tr('단자'), { format: tr('무전압 접점') }),
        acIn(1.6),
      ],
    },
  },
  {
    key: 'casino-smib', category: CASINO_CATEGORY, icon: '▣',
    defaults: {
      category: CASINO_CATEGORY, name: tr('SMIB (슬롯 인터페이스 보드)'), model: 'SAS ↔ LAN', powerW: 5,
      ports: [p('io-sas', 'SAS', 'io', 'RS232', 'D-sub 9', { format: 'SAS 19200bps' }), p('io-lan', 'LAN', 'io', 'LAN', 'RJ45'), p('io-card', tr('플레이어 카드 리더'), 'io', 'USB', 'USB-A'), dcIn(12, 0.4)],
    },
  },
];
