/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { Handle, Position, useConnection, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { memo, useEffect, useState } from 'react';
import { DEFAULT_PANEL_WIDTH, labelMode, pinPosition, shortLabel, showsPanel, splitPorts } from '../lib/panel';
import { signalColor } from '../signals';
import { effElec, fmtVolts, isPowerPort } from '../lib/electrical';
import { portSide, type DeviceNode as DeviceNodeType, type DevicePanel, type Port } from '../types';
import { tr } from '../i18n';

/**
 * 장비 노드: 포트는 정해진 쪽(왼쪽/오른쪽)에 줄지어 표시.
 * 포트 하나 = React Flow Handle 하나 (handle id = port id).
 * 양방향(io) 포트는 source 핸들로 두고 연결 모드 Loose로 어느 쪽에서든 연결.
 */
function PortHandle({ p, side, collapsed }: { p: Port; side: 'left' | 'right'; collapsed?: boolean }) {
  return (
    <Handle
      id={p.id}
      isConnectable={!collapsed}
      type={p.dir === 'in' ? 'target' : 'source'}
      position={side === 'left' ? Position.Left : Position.Right}
      className={`port__handle ${p.dir === 'io' ? 'port__handle--io' : ''} ${collapsed ? 'port__handle--collapsed' : ''}`}
      style={{ background: signalColor(p.signal) }}
      title={portTitle(p)}
    />
  );
}

const portTitle = (p: Port) => `${p.name} · ${p.dir === 'io' ? tr('양방향') : p.dir === 'in' ? tr('입력') : tr('출력')}`;

/** 사진 위 포트: 점 + 이름표. 연결선은 가까운 사진 가장자리 쪽으로 나감 */
function PanelPhoto({ panel, ports }: { panel: DevicePanel; ports: Port[] }) {
  const mode = labelMode(panel);
  return (
    <div className="panel-photo" style={{ aspectRatio: `${panel.w} / ${panel.h}` }}>
      <img src={panel.image} alt="" draggable={false} />
      {ports.map((p) => {
        const pin = panel.pins[p.id];
        const pos = pinPosition(pin);
        const style = { left: `${pin.x * 100}%`, top: `${pin.y * 100}%` };
        return (
          <div key={p.id}>
            <Handle
              id={p.id}
              type={p.dir === 'in' ? 'target' : 'source'}
              position={pos}
              className={`pin ${p.dir === 'io' ? 'port__handle--io' : ''}`}
              style={{ ...style, background: signalColor(p.signal) }}
              title={portTitle(p)}
            />
            {mode !== 'none' && (
              <span className={`pin__label pin__label--${pos}`} style={{ ...style, borderColor: signalColor(p.signal) }}>
                {mode === 'short' ? shortLabel(p.name) : p.name}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 전원 포트 옆 작은 전압 표시 (예: AC 220V) */
function ElecTag({ p }: { p: Port }) {
  if (!isPowerPort(p) || p.elec?.volts == null) return null;
  const e = effElec(p);
  return <small className="device__elec">{e.kind} {fmtVolts(e)}</small>;
}

function PortRows({ ports }: { ports: Port[] }) {
  const left = ports.filter((p) => portSide(p) === 'left');
  const right = ports.filter((p) => portSide(p) === 'right');
  const rows = Math.max(left.length, right.length);
  return (
    <div className="device__ports">
      {Array.from({ length: rows }, (_, i) => {
        const pl = left[i];
        const pr = right[i];
        return (
          <div className="port-row" key={i}>
            <div className="port port--in">
              {pl && (
                <>
                  <PortHandle p={pl} side="left" />
                  <span>{pl.name}<ElecTag p={pl} /></span>
                </>
              )}
            </div>
            <div className="port port--out">
              {pr && (
                <>
                  <span><ElecTag p={pr} />{pr.name}</span>
                  <PortHandle p={pr} side="right" />
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** 카테고리별 기본 아이콘 (예전 도면처럼 장비에 아이콘이 없을 때) */
const CATEGORY_ICON: Record<string, string> = {
  소스: '▶', '변환/분배': '⇄', 전송: '⇥', 스위칭: '▦', 패치: '▤', 디스플레이: '▭', 오디오: '♪', '네트워크/전원': '⇵',
  센서: '◔', RFID: '⌬', 전기: '⏻', 'PC·주변기기': '⌨', 젠더: '⊸', 카지노: '🂠',
};
export const deviceIcon = (d: { icon?: string; category: string }) => d.icon || CATEGORY_ICON[d.category] || '■';

/** 아이콘 보기: 칩 하나. 포트 연결점은 왼쪽·오른쪽 가운데에 모아 둠 (케이블은 칩으로 이어짐) */
function IconChip({ data }: { data: DeviceNodeType['data'] }) {
  const left = data.ports.filter((p) => portSide(p) === 'left');
  const right = data.ports.filter((p) => portSide(p) === 'right');
  return (
    <div className="device-chip__body" title={tr('{0}{1}{2}\n선택하면 포트가 펼쳐집니다', { 0: data.name, 1: data.model ? ` · ${data.model}` : '', 2: data.location ? `\n${data.location}` : '' })}>
      <span className="device-chip__icon">{deviceIcon(data)}</span>
      <span className="device-chip__name">{data.name}</span>
      {left.map((p) => <PortHandle key={p.id} p={p} side="left" collapsed />)}
      {right.map((p) => <PortHandle key={p.id} p={p} side="right" collapsed />)}
    </div>
  );
}

function DeviceNodeView({ id, data, selected }: NodeProps<DeviceNodeType>) {
  // 표시 크기: 선택했거나, 케이블을 끄는 중에 마우스가 올라가면 잠시 모든 포트 펼침
  const connection = useConnection();
  const [hover, setHover] = useState(false);
  const mode = data.view ?? 'full';
  const expanded = mode === 'full' || selected || (connection.inProgress && hover);
  const used = Array.isArray(data._used) ? new Set(data._used as string[]) : null;
  const ports = !expanded && mode === 'compact' && used ? data.ports.filter((p) => used.has(p.id)) : data.ports;
  const hidden = data.ports.length - ports.length;
  const photo = showsPanel(data) && expanded ? data.panel! : null;
  const split = photo ? splitPorts(data.ports, photo) : null;
  // 사진 보기 전환·포트 위치 변경·표시 크기 변경 시 연결점 위치 다시 계산
  const updateInternals = useUpdateNodeInternals();
  const pinKey = photo ? `${photo.width ?? ''}|${photo.labels}|${JSON.stringify(photo.pins)}` : '';
  const viewKey = `${mode}|${expanded}|${ports.length}`;
  useEffect(() => updateInternals(id), [id, pinKey, viewKey, updateInternals]);

  if (!expanded && mode === 'icon') {
    return (
      <div className="device-chip" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <IconChip data={data} />
        {data._specOld === true && <span className="device__spec device__spec--old">◆</span>}
      </div>
    );
  }

  return (
    <div
      className={`device ${selected ? 'is-selected' : ''} ${data.passthrough ? 'device--patch' : ''} ${photo ? 'device--photo' : ''} ${mode !== 'full' && !expanded ? 'device--compact' : ''} ${mode !== 'full' && expanded ? 'device--expanded' : ''}`}
      style={photo ? { width: photo.width ?? DEFAULT_PANEL_WIDTH } : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <header className="device__head">
        <span className="device__name">{data.name}</span>
        <span className="device__model">{data.model}</span>
        {data._specOld === true && <span className="device__spec device__spec--old" title={tr('규격이 갱신되었습니다. 속성 창에서 미리 보고 적용하세요')}>{tr('◆ 갱신')}</span>}
      </header>
      {mode === 'full' && (data.location || data.partNo) && (
        <div className="device__loc">
          {data.location}
          {data.partNo && <span className="device__part">{data.partNo}</span>}
        </div>
      )}
      {typeof data._rack === 'string' && data._rack && <div className="device__rack">▤ {data._rack}</div>}
      {photo && split ? (
        <>
          <PanelPhoto panel={photo} ports={split.placed} />
          {split.rest.length > 0 && (
            <>
              <div className="device__unplaced">{tr('사진에 배치 안 된 포트 {0}', { 0: split.rest.length })}</div>
              <PortRows ports={split.rest} />
            </>
          )}
        </>
      ) : (
        <PortRows ports={ports} />
      )}
      {hidden > 0 && <div className="device__more" title={tr('선택하면 모든 포트가 보입니다')}>{tr('+ 안 쓰는 포트 {0}', { 0: hidden })}</div>}
    </div>
  );
}

export default memo(DeviceNodeView);
