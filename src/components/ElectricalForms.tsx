/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useState } from 'react';
import { applyConnector, connectorFromPort, fmtConnectorInfo } from '../lib/connectors';
import { fmtBridges, parseBridges, TB_A, TB_B, terminalPorts } from '../lib/terminals';
import { autoHarnessWires, autoWires, effElec, isPowerPort } from '../lib/electrical';
import { CONNECTORS } from '../signals';
import type { CableData, CableEdge, ConnectorDef, DeviceData, GroundKind, HarnessWire, PinDef, Port, PortElec, PowerKind, Protection, ProtectKind, TerminalStrip, WireDef } from '../types';
import CommitNumber from './CommitNumber';
import ConnectorLibrary from './ConnectorLibrary';
import PinLayout from './PinLayout';
import { TableDialog, type Col } from './TableEditor';
import { tr } from '../i18n';

type R<T> = T & Record<string, string | undefined>;
const PIN_COLS: Col<R<PinDef>>[] = [
  { key: 'pin', label: tr('핀'), width: '70px', placeholder: '1' },
  { key: 'name', label: tr('신호·기능'), placeholder: '+24V, GND, TX' },
  { key: 'wire', label: tr('선 색'), width: '90px', placeholder: tr('빨강') },
  { key: 'note', label: tr('비고') },
];
/** 빈 값 칸은 저장하지 않음 */
const compact = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null)) as T;

/** 숫자 칸 (비우면 지움) */
function Num({ value, onChange, placeholder, max }: { value?: number | null; onChange: (v: number | null) => void; placeholder?: string; max?: number }) {
  return <CommitNumber value={value ?? null} min={0} max={max} decimal nullable placeholder={placeholder} onCommit={onChange} onClear={() => onChange(null)} />;
}

// ── 포트 상세 ───────────────────────────────────
const PROTECT_KINDS: [ProtectKind, string][] = [['fuse', tr('퓨즈')], ['breaker', tr('차단기')], ['elcb', tr('누전차단기')]];

export function PortDetail({ port, onChange, notify }: { port: Port; onChange: (patch: Partial<Port>) => void; notify?: (msg: string) => void }) {
  const [pinsOpen, setPinsOpen] = useState(false);
  const [lib, setLib] = useState<null | { seed?: ConnectorDef }>(null);
  const power = isPowerPort(port);
  const el = effElec(port);
  const setElec = (patch: Partial<PortElec>) => onChange({ elec: { ...port.elec, ...patch } });
  const setProt = (patch: Partial<Protection> | null) => onChange({ protect: patch === null ? undefined : { kind: 'fuse', ...port.protect, ...patch } });

  return (
    <div className="port-detail">
      <div className="field-grid">
        <label className="field">
          <span>{tr('커넥터')}</span>
          <div className="input-btn">
            <input
              list="connectors-p"
              value={port.connector ?? ''}
              placeholder={tr('예: Molex 12P')}
              onChange={(e) => onChange({ connector: e.target.value, ...(port.connectorInfo?.libId ? { connectorInfo: { ...port.connectorInfo, libId: undefined } } : {}) })}
            />
            <button className="btn btn--sm" title={tr('커넥터 라이브러리에서 고르기 (핀 목록·부품번호 적용)')} onClick={() => setLib({})}>…</button>
          </div>
        </label>
        <label className="field"><span>{tr('신호 형식')}</span><input value={port.format ?? ''} placeholder={power ? '' : tr('예: 1080p60, 9600 8N1')} onChange={(e) => onChange({ format: e.target.value })} /></label>
      </div>
      <datalist id="connectors-p">{CONNECTORS.map((c) => <option key={c} value={c} />)}</datalist>
      {port.connectorInfo && fmtConnectorInfo(port.connectorInfo) && <p className="muted port-detail__info">{fmtConnectorInfo(port.connectorInfo)}</p>}

      {power && (
        <>
          <div className="field-grid field-grid--4">
            <label className="field">
              <span>{tr('전원')}</span>
              <select value={el.kind ?? ''} onChange={(e) => setElec({ kind: (e.target.value || undefined) as PowerKind | undefined })}>
                <option value="AC">AC</option>
                <option value="DC">DC</option>
              </select>
            </label>
            <label className="field"><span>{tr('전압 V')}</span><Num value={port.elec?.volts} placeholder={el.kind === 'AC' ? '220' : '24'} onChange={(v) => setElec({ volts: v })} /></label>
            <label className="field" title={tr('입력 전압이 범위일 때 최대값 (예: 100~240V의 240)')}><span>{tr('~최대 V')}</span><Num value={port.elec?.voltsMax} onChange={(v) => setElec({ voltsMax: v })} /></label>
            <label className="field" title={port.dir === 'out' ? tr('공급 가능 전류') : tr('소비 전류')}><span>{port.dir === 'out' ? tr('정격 A') : tr('소비 A')}</span><Num value={port.elec?.amps} onChange={(v) => setElec({ amps: v })} /></label>
          </div>
          {el.kind === 'AC' && (
            <div className="field-grid field-grid--4">
              <label className="field"><span>{tr('주파수 Hz')}</span><Num value={port.elec?.hz} placeholder="60" onChange={(v) => setElec({ hz: v })} /></label>
            </div>
          )}
          {(
            <div className="field-grid field-grid--4">
              <label className="field" title={port.dir === 'in' ? tr('장비 입력의 주 퓨즈·차단기 (예: AC 모듈 10A 퓨즈)') : tr('이 출력 회로의 퓨즈·차단기')}>
                <span>{port.dir === 'in' ? tr('입력 보호') : tr('보호 장치')}</span>
                <select value={port.protect?.kind ?? ''} onChange={(e) => setProt(e.target.value ? { kind: e.target.value as ProtectKind } : null)}>
                  <option value="">{tr('없음')}</option>
                  {PROTECT_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </label>
              {port.protect && (
                <>
                  <label className="field"><span>{tr('정격 A')}</span><Num value={port.protect.ratingA} onChange={(v) => setProt({ ratingA: v })} /></label>
                  <label className="field" style={{ gridColumn: 'span 2' }}><span>{tr('규격')}</span><input value={port.protect.spec ?? ''} placeholder={port.protect.kind === 'fuse' ? 'T2A 250V' : port.protect.kind === 'elcb' ? '30mA' : 'C16'} onChange={(e) => setProt({ spec: e.target.value })} /></label>
                </>
              )}
            </div>
          )}
        </>
      )}

      <div className="port-detail__pins">
        <span className="muted">{tr('핀맵 {0}', { 0: port.pins?.length ? tr('{0}핀', { 0: port.pins.length }) : tr('없음') })}</span>
        <span>
          {!!port.pins?.length && (
            <button className="btn btn--sm" title={tr('이 포트의 커넥터·핀맵을 커넥터 라이브러리에 저장해 다른 포트에서 다시 씀')} onClick={() => setLib({ seed: connectorFromPort(port) })}>{tr('라이브러리에 저장')}</button>
          )}
          <button className="btn btn--sm" onClick={() => setPinsOpen(true)}>{tr('핀맵 편집…')}</button>
        </span>
      </div>
      {pinsOpen && (
        <TableDialog<R<PinDef>>
          title={tr('핀맵 · {0}{1}', { 0: port.name, 1: port.connector ? ` (${port.connector})` : '' })}
          hint={tr('커넥터 핀 번호와 신호 이름을 적습니다. 결선표를 자동으로 만들 때 이름이 같은 핀끼리 잇습니다. 커넥터 라이브러리(커넥터 칸의 …)에서 고르면 핀 목록이 채워집니다.')}
          cols={PIN_COLS}
          rows={(port.pins ?? []) as R<PinDef>[]}
          blank={() => ({ pin: String((port.pins?.length ?? 0) + 1), name: '', wire: '', note: '' })}
          aside={(list) => <PinLayout pins={list.filter((p) => p.pin)} info={port.connectorInfo} />}
          wide
          keepFirst
          onSave={(rows) => {
            onChange({ pins: rows.length ? rows.map((r) => compact({ pin: r.pin, name: r.name, wire: r.wire, note: r.note }) as PinDef) : undefined });
            setPinsOpen(false);
          }}
          onClose={() => setPinsOpen(false)}
        />
      )}
      {lib && (
        <ConnectorLibrary
          seed={lib.seed ?? null}
          notify={notify}
          pick={lib.seed ? undefined : {
            portName: port.name,
            hasPins: !!port.pins?.length,
            onPick: (def, mode) => {
              onChange(applyConnector(port, def, mode));
              setLib(null);
              notify?.(tr('{0}에 {1} 적용 ({2}핀)', { 0: port.name, 1: def.name, 2: def.pins.length }));
            },
          }}
          onClose={() => setLib(null)}
        />
      )}
    </div>
  );
}

// ── 접지 ────────────────────────────────────────
const GROUND_KINDS: [GroundKind, string][] = [['PE', tr('보호접지 (PE)')], ['FG', tr('기능접지 (프레임)')], ['SG', tr('신호접지')], ['NONE', tr('접지 없음 (이중절연 등)')]];

export function GroundSection({ data, onChange }: { data: DeviceData; onChange: (p: Partial<DeviceData>) => void }) {
  const g = data.ground;
  const set = (patch: Partial<NonNullable<DeviceData['ground']>> | null) => onChange({ ground: patch === null ? undefined : { kind: 'PE', ...g, ...patch } });
  return (
    <>
      <h3 className="sub">{tr('접지')}</h3>
      <div className="field-grid">
        <label className="field">
          <span>{tr('접지 방식')}</span>
          <select value={g?.kind ?? ''} onChange={(e) => set(e.target.value ? { kind: e.target.value as GroundKind } : null)}>
            <option value="">{tr('미입력')}</option>
            {GROUND_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {g && g.kind !== 'NONE' && <label className="field"><span>{tr('접지 저항 Ω')}</span><Num value={g.ohm} onChange={(v) => set({ ohm: v })} /></label>}
      </div>
      {g && g.kind !== 'NONE' && (
        <div className="field-grid">
          <label className="field"><span>{tr('접지 위치·단자')}</span><input value={g.point ?? ''} placeholder={tr('예: 캐비닛 접지 바')} onChange={(e) => set({ point: e.target.value })} /></label>
          <label className="field"><span>{tr('점검일')}</span><input type="date" value={g.checked ?? ''} onChange={(e) => set({ checked: e.target.value })} /></label>
        </div>
      )}
      {g && <label className="field"><span>{tr('접지 비고')}</span><input value={g.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></label>}
    </>
  );
}

// ── 케이블: 전선·결선표 ───────────────────────────
export function CableElecSection({ edge, src, dst, onChange }: { edge: CableEdge; src?: Port; dst?: Port; onChange: (p: Partial<CableData>) => void }) {
  const [open, setOpen] = useState(false);
  const d = edge.data!;
  const power = (src && isPowerPort(src)) || (dst && isPowerPort(dst));
  const canAuto = !!(src?.pins?.length);
  return (
    <>
      <div className="field-grid">
        <label className="field"><span>{tr('전선 굵기')}</span><input value={d.gauge ?? ''} placeholder={power ? '2.5sq, 18AWG' : '24AWG'} onChange={(e) => onChange({ gauge: e.target.value })} /></label>
        {power && <label className="field"><span>{tr('허용 전류 A')}</span><Num value={d.ratedA} onChange={(v) => onChange({ ratedA: v })} /></label>}
      </div>
      <div className="port-detail__pins">
        <span className="muted">{tr('결선표 {0}', { 0: d.wires?.length ? tr('{0}선', { 0: d.wires.length }) : tr('없음') })}</span>
        <button className="btn btn--sm" onClick={() => setOpen(true)}>{tr('결선표 편집…')}</button>
      </div>
      {open && (
        <TableDialog<R<WireDef>>
          title={tr('결선표 · {0}', { 0: d.cableNo })}
          hint={tr('출발 {0} 핀 → 도착 {1} 핀. 양쪽 포트에 핀맵이 있으면 "핀 이름으로 자동 결선"으로 채울 수 있습니다.', { 0: src?.name ?? '', 1: dst?.name ?? '' })}
          cols={[
            { key: 'a', label: tr('출발 핀'), width: '70px', options: src?.pins?.length ? src.pins.map((p) => [p.pin, `${p.pin} ${p.name}`]) : undefined },
            { key: 'b', label: tr('도착 핀'), width: '70px', options: dst?.pins?.length ? dst.pins.map((p) => [p.pin, `${p.pin} ${p.name}`]) : undefined },
            { key: 'color', label: tr('선 색'), width: '80px' },
            { key: 'gauge', label: tr('굵기'), width: '64px', placeholder: d.gauge || '' },
            { key: 'mark', label: tr('선 번호'), width: '70px' },
            { key: 'note', label: tr('신호·비고') },
          ]}
          rows={(d.wires ?? []) as R<WireDef>[]}
          blank={() => ({ a: '', b: '', color: '', gauge: '', mark: '', note: '' })}
          wide
          extra={(set) => (
            <>
              {canAuto && (
                <button className="btn btn--sm" onClick={() => set(autoWires(src, dst) as R<WireDef>[])} title={tr('출발 포트 핀맵의 신호 이름과 같은 도착 핀을 찾아 연결')}>{tr('핀 이름으로 자동 결선')}</button>
              )}
              {!!src?.pins?.length && !!dst?.pins?.length && (
                <button className="btn btn--sm" onClick={() => set(src.pins!.filter((p) => dst.pins!.some((q) => q.pin === p.pin)).map((p) => ({ a: p.pin, b: p.pin, color: p.wire ?? '', note: p.name })) as R<WireDef>[])} title={tr('같은 핀 번호끼리 1:1 (스트레이트)')}>{tr('1:1 스트레이트')}</button>
              )}
            </>
          )}
          onSave={(rows) => {
            onChange({ wires: rows.length ? rows.map((r) => compact({ a: r.a, b: r.b, color: r.color, gauge: r.gauge, mark: r.mark, note: r.note }) as WireDef) : undefined });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

// ── 분기 하네스: 내부 결선 ─────────────────────────
export function HarnessSection({ data, onChange }: { data: DeviceData; onChange: (p: Partial<DeviceData>) => void }) {
  const [open, setOpen] = useState(false);
  const ports = data.ports;
  const pname = (id: string) => ports.find((p) => p.id === id)?.name ?? id;
  const portOpts: [string, string][] = ports.map((p) => [p.id, p.name]);
  const wires = data.harnessWires ?? [];
  const branches = new Set(wires.map((w) => w.bp)).size;
  return (
    <>
      <h3 className="sub">{tr('분기 하네스')}</h3>
      <label className="check">
        <input type="checkbox" checked={!!data.harness} onChange={(e) => onChange({ harness: e.target.checked })} />
        <span>{tr('이 장비는 하네스')}{' '}<small>{tr('(포트 = 하네스 끝 커넥터, 안에서 핀끼리 이어짐)')}</small></span>
      </label>
      {data.harness && (
        <div className="port-detail__pins">
          <span className="muted">{tr('내부 결선 {0}선{1}', { 0: wires.length, 1: branches ? tr(' · {0}갈래', { 0: branches }) : '' })}</span>
          <button className="btn btn--sm" onClick={() => setOpen(true)}>{tr('하네스 결선 편집…')}</button>
        </div>
      )}
      {open && (
        <TableDialog<R<HarnessWire>>
          title={tr('하네스 결선 · {0}', { 0: data.name })}
          hint={tr('한 커넥터의 핀이 다른 커넥터 어느 핀으로 가는지 적습니다. 같은 핀을 여러 줄에 쓰면 분기(스플라이스)입니다. 포트 핀맵이 있으면 핀을 골라 넣을 수 있습니다.')}
          cols={[
            { key: 'ap', label: tr('출발 커넥터'), width: '120px', options: portOpts },
            { key: 'a', label: tr('핀'), width: '60px' },
            { key: 'bp', label: tr('도착 커넥터'), width: '120px', options: portOpts },
            { key: 'b', label: tr('핀'), width: '60px' },
            { key: 'color', label: tr('선 색'), width: '74px' },
            { key: 'gauge', label: tr('굵기'), width: '60px' },
            { key: 'mark', label: tr('선 번호'), width: '64px' },
            { key: 'note', label: tr('신호·비고') },
          ]}
          rows={wires as R<HarnessWire>[]}
          blank={() => ({ ap: ports[0]?.id ?? '', a: '', bp: ports[1]?.id ?? '', b: '', color: '', gauge: '', mark: '', note: '' })}
          wide
          extra={(set) =>
            ports.length >= 2 && (
              <button
                className="btn btn--sm"
                title={tr('첫 포트({0})의 핀 이름과 같은 이름의 핀을 다른 포트에서 찾아 연결', { 0: ports[0].name })}
                onClick={() => set(autoHarnessWires(ports) as R<HarnessWire>[])}
              >{tr('핀 이름으로 자동 결선')}</button>
            )
          }
          onSave={(rows) => {
            const clean = rows.filter((r) => r.ap && r.bp && r.a && r.b).map((r) => compact({ ap: r.ap, a: r.a, bp: r.bp, b: r.b, color: r.color, gauge: r.gauge, mark: r.mark, note: r.note }) as HarnessWire);
            onChange({ harnessWires: clean.length ? clean : undefined });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {data.harness && wires.length > 0 && (
        <ul className="harness-sum">
          {[...new Set(wires.map((w) => w.bp))].map((bp) => (
            <li key={bp}>
              {pname(wires.find((w) => w.bp === bp)!.ap)} → <b>{pname(bp)}</b> <span className="muted">{tr('{0}선', { 0: wires.filter((w) => w.bp === bp).length })}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ── 단자대 ─────────────────────────────────────────
export function TerminalSection({ data, onChange }: { data: DeviceData; onChange: (p: Partial<DeviceData>) => void }) {
  const [open, setOpen] = useState(false);
  const t = data.terminal;
  const [bridgeText, setBridgeText] = useState(fmtBridges(t?.bridges));
  const [prefix, setPrefix] = useState(t?.prefix ?? 'X1');
  useEffect(() => setBridgeText(fmtBridges(t?.bridges)), [t?.bridges]);
  useEffect(() => setPrefix(t?.prefix ?? 'X1'), [t?.prefix]);
  if (!t) return null;
  const update = (patch: Partial<TerminalStrip>) => {
    const next = { ...t, ...patch };
    onChange({ terminal: next, ports: terminalPorts(next, data.ports) });
  };
  const names = data.ports.find((p) => p.id === TB_A)?.pins ?? [];
  return (
    <>
      <h3 className="sub">{tr('단자대')}</h3>
      <div className="field-grid">
        <label className="field">
          <span>{tr('단자대 이름')}</span>
          <input value={prefix} onChange={(e) => setPrefix(e.target.value)} onBlur={() => prefix.trim() && prefix !== t.prefix && update({ prefix: prefix.trim() })} placeholder="X1" />
        </label>
        <label className="field">
          <span>{tr('단자 수')}</span>
          <CommitNumber value={t.count} min={1} max={200} onCommit={(v) => update({ count: v })} />
        </label>
      </div>
      <label className="field" title={tr('예: 1-2; 5,6,7 또는 1-2, 5-7')}>
        <span>{tr('점퍼(브리지)')}</span>
        <input
          value={bridgeText}
          placeholder={tr('예: 1-2; 5-7 (같이 통하는 단자)')}
          onChange={(e) => setBridgeText(e.target.value)}
          onBlur={() => update({ bridges: parseBridges(bridgeText) })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </label>
      <div className="port-detail__pins">
        <span className="muted">{tr('단자 이름 {0}/{1}', { 0: names.filter((p) => p.name).length, 1: t.count })}</span>
        <button className="btn btn--sm" onClick={() => setOpen(true)}>{tr('단자 이름 편집…')}</button>
      </div>
      <p className="hint hint--after">{tr('다심 케이블은 케이블 결선표에서 "장비 핀 → 단자 번호"를 적습니다. 단자대 포트에는 케이블을 여러 개 이을 수 있습니다.')}</p>
      {open && (
        <TableDialog<R<PinDef>>
          title={tr('단자 이름 · {0}', { 0: t.prefix })}
          hint={tr('단자 번호마다 신호 이름(예: L1, N, +24V, DOOR_SW)을 적습니다. 외부측·내부측 모두에 적용됩니다.')}
          cols={[{ key: 'pin', label: tr('단자'), width: '64px' }, { key: 'name', label: tr('신호·기능') }, { key: 'note', label: tr('비고') }]}
          rows={names as R<PinDef>[]}
          blank={() => ({ pin: String(names.length + 1), name: '', note: '' })}
          keepFirst
          onSave={(rows) => {
            const map = new Map(rows.map((r) => [r.pin, r]));
            const pins = (p: Port) => (p.pins ?? []).map((x) => compact({ pin: x.pin, name: map.get(x.pin)?.name ?? '', note: map.get(x.pin)?.note }) as PinDef);
            onChange({ ports: data.ports.map((p) => (p.id === TB_A || p.id === TB_B ? { ...p, pins: pins(p) } : p)) });
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
