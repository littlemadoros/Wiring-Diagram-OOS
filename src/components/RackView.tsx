/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState, type DragEvent } from 'react';
import { canPlace, devicesIn, heightOf, rackUsage } from '../lib/racks';
import CommitNumber from './CommitNumber';
import type { DeviceNode, Rack } from '../types';
import { tr } from '../i18n';

const UPX = 18; // 1U 높이(px)
const MIME = 'application/x-wiring-device';

interface Props {
  racks: Rack[];
  nodes: DeviceNode[];
  selectedId?: string;
  onAddRack: () => void;
  onUpdateRack: (id: string, patch: Partial<Rack>) => void;
  onDeleteRack: (id: string) => void;
  /** 성공하면 null, 실패하면 이유 */
  onPlace: (nodeId: string, rackId: string, uStart: number) => string | null;
  onUnplace: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
}

interface Drag { id: string; h: number; grab: number }
interface Hover { rackId: string; uStart: number; h: number; ok: boolean }

const readDrag = (e: DragEvent): Drag | null => {
  try {
    return JSON.parse(e.dataTransfer.getData(MIME));
  } catch {
    return null;
  }
};

/** 랙 구성도: 장비를 랙의 U 위치에 끌어다 배치 */
export default function RackView(p: Props) {
  const [hover, setHover] = useState<Hover | null>(null);
  // dragover 중에는 dataTransfer 내용을 읽을 수 없어서 따로 보관
  const [dragging, setDragging] = useState<Drag | null>(null);
  const unplaced = p.nodes.filter((n) => !n.data.rackId || n.data.rackU == null);

  const startDrag = (e: DragEvent, n: DeviceNode, grab = 0) => {
    const d: Drag = { id: n.id, h: heightOf(n), grab };
    e.dataTransfer.setData(MIME, JSON.stringify(d));
    e.dataTransfer.effectAllowed = 'move';
    setDragging(d);
  };

  const slotFor = (e: DragEvent, rack: Rack, d: Drag) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const uAtCursor = rack.heightU - Math.floor((e.clientY - rect.top) / UPX);
    const uTop = uAtCursor + d.grab;
    return uTop - d.h + 1;
  };

  const onOver = (e: DragEvent, rack: Rack) => {
    if (!dragging) return;
    e.preventDefault();
    const uStart = slotFor(e, rack, dragging);
    const ok = canPlace(rack, uStart, dragging.h, p.nodes, dragging.id).ok;
    if (hover?.rackId !== rack.id || hover.uStart !== uStart || hover.ok !== ok) setHover({ rackId: rack.id, uStart, h: dragging.h, ok });
  };

  const onDrop = (e: DragEvent, rack: Rack) => {
    e.preventDefault();
    const d = readDrag(e) ?? dragging;
    setHover(null);
    setDragging(null);
    if (d) p.onPlace(d.id, rack.id, slotFor(e, rack, d));
  };

  const endDrag = () => {
    setHover(null);
    setDragging(null);
  };

  return (
    <div className="rackview">
      <aside
        className="rackview__pool"
        onDragOver={(e) => dragging && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const d = readDrag(e) ?? dragging;
          endDrag();
          if (d) p.onUnplace(d.id);
        }}
      >
        <h3>{tr('랙에 넣지 않은 장비')}{' '}<small>{unplaced.length}</small></h3>
        <p className="hint">{tr('랙으로 끌어 놓으세요. 랙에서 여기로 끌면 빠집니다.')}</p>
        {unplaced.map((n) => (
          <div
            key={n.id}
            className={`pool-item ${n.id === p.selectedId ? 'is-selected' : ''}`}
            draggable
            onDragStart={(e) => startDrag(e, n)}
            onDragEnd={endDrag}
            onClick={() => p.onSelect(n.id)}
          >
            <b>{n.data.name}</b>
            <small>{n.data.model} · {heightOf(n)}U</small>
          </div>
        ))}
      </aside>

      <div className="rackview__racks">
        {p.racks.map((rack) => {
          const usage = rackUsage(rack, p.nodes);
          return (
            <section key={rack.id} className="rack">
              <header className="rack__head">
                <input className="rack__name" value={rack.name} onChange={(e) => p.onUpdateRack(rack.id, { name: e.target.value })} aria-label={tr('랙 이름')} />
                <button className="icon-btn" title={tr('랙 삭제 (장비는 \'랙에 넣지 않은 장비\'로 이동)')} onClick={() => p.onDeleteRack(rack.id)}>×</button>
                <input className="rack__loc" value={rack.location} placeholder={tr('설치 장소')} onChange={(e) => p.onUpdateRack(rack.id, { location: e.target.value })} aria-label={tr('설치 장소')} />
                <label className="rack__h">
                  <CommitNumber value={rack.heightU} min={4} max={60} title={tr('랙 높이 (Enter로 적용)')} onCommit={(v) => p.onUpdateRack(rack.id, { heightU: v })} />U
                </label>
                <div className="rack__usage">{tr('사용 {0}/{1}U · 장비 {2}대{3}', { 0: usage.used, 1: rack.heightU, 2: usage.count, 3: usage.powerW ? ` · ${usage.powerW}W` : '' })}
                </div>
              </header>
              <div className="rack__frame">
                <div className="rack__units">
                  {Array.from({ length: rack.heightU }, (_, i) => rack.heightU - i).map((u) => (
                    <span key={u} style={{ height: UPX }}>{u}</span>
                  ))}
                </div>
                <div
                  className="rack__body"
                  style={{ height: rack.heightU * UPX }}
                  onDragOver={(e) => onOver(e, rack)}
                  onDragLeave={() => setHover(null)}
                  onDrop={(e) => onDrop(e, rack)}
                >
                  {hover?.rackId === rack.id && (
                    <div
                      className={`rack__ghost ${hover.ok ? 'ok' : 'bad'}`}
                      style={{ top: (rack.heightU - (hover.uStart + hover.h - 1)) * UPX, height: hover.h * UPX }}
                    />
                  )}
                  {devicesIn(rack.id, p.nodes).map((n) => {
                    const h = heightOf(n);
                    const uTop = n.data.rackU! + h - 1;
                    return (
                      <div
                        key={n.id}
                        className={`rack__dev ${n.id === p.selectedId ? 'is-selected' : ''}`}
                        style={{ top: (rack.heightU - uTop) * UPX, height: h * UPX - 1 }}
                        draggable
                        onDragStart={(e) => {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          startDrag(e, n, Math.floor((e.clientY - rect.top) / UPX));
                        }}
                        onDragEnd={endDrag}
                        onClick={() => p.onSelect(n.id)}
                        title={`${n.data.name} · ${n.data.model} · U${n.data.rackU}${h > 1 ? `–${uTop}` : ''}`}
                      >
                        <b>{n.data.name}</b>
                        <small>{n.data.model}</small>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
        <button className="rack-add" onClick={p.onAddRack}>
          <span>+</span>{tr('랙 추가')}</button>
      </div>
    </div>
  );
}
