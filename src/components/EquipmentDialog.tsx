/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useMemo, useState } from 'react';
import { CONNECTORS, isPowerSignal, POWER_SIGNALS, SIGNAL_DEFS, signalDef } from '../signals';
import { BUILTIN_TEMPLATES, CATEGORY_ORDER, USER_CATEGORY, type DeviceTemplate } from '../templates';
import type { Port, PortDir } from '../types';
import CommitNumber from './CommitNumber';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

/** 포트 한 줄 (수량 > 1이면 저장할 때 "이름 1 … 이름 n"으로 펼침) */
export interface PortRow {
  key: string;
  /** 고치는 중인 원래 포트 (핀맵·형식·보호 장치 등 이 창에 없는 정보 유지) */
  port?: Port;
  dir: PortDir;
  name: string;
  signal: string;
  connector: string;
  count: number;
  volts: number | null;
  amps: number | null;
}

export interface EquipmentDraft {
  name: string;
  model: string;
  category: string;
  partNo: string;
  powerW: number | null;
  heightU: number | null;
  icon: string;
  rows: PortRow[];
}

let seq = 0;
const rowKey = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`;

export function rowFromPort(p: Port): PortRow {
  return { key: rowKey(), port: p, dir: p.dir, name: p.name, signal: p.signal, connector: p.connector ?? '', count: 1, volts: p.elec?.volts ?? null, amps: p.elec?.amps ?? null };
}

export function newRow(patch: Partial<PortRow> = {}): PortRow {
  const signal = patch.signal ?? 'LAN';
  return { key: rowKey(), dir: 'in', name: '', signal, connector: signalDef(signal).connector, count: 1, volts: null, amps: null, ...patch };
}

export function draftFromTemplate(t?: DeviceTemplate): EquipmentDraft {
  const d = t?.defaults;
  return {
    name: d?.name ?? '',
    model: d?.model ?? '',
    category: d && d.category !== USER_CATEGORY ? d.category : '',
    partNo: d?.partNo ?? '',
    powerW: d?.powerW ?? null,
    heightU: d?.heightU ?? null,
    icon: t?.icon ?? '■',
    rows: (d?.ports ?? []).map(rowFromPort),
  };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-|-$/g, '') || 'p';

/** 저장할 포트 목록: 수량 펼치기, id 겹치지 않게, 전원 포트는 전압·전류 */
export function buildPorts(rows: PortRow[]): Port[] {
  const used = new Set<string>();
  const uid = (base: string) => {
    let id = base;
    let i = 2;
    while (used.has(id)) id = `${base}-${i++}`;
    used.add(id);
    return id;
  };
  // 원래 포트 id를 먼저 예약 (고친 템플릿으로 놓은 장비와 케이블 짝이 맞게)
  for (const r of rows) if (r.port && r.count <= 1) used.add(r.port.id);
  const out: Port[] = [];
  for (const r of rows) {
    const n = Math.max(1, Math.min(64, Math.round(r.count || 1)));
    const base = r.name.trim() || signalDef(r.signal).label;
    for (let i = 1; i <= n; i++) {
      const name = n === 1 ? base : `${base} ${i}`;
      const id = r.port && n === 1 ? r.port.id : uid(`${r.dir}-${slug(r.signal)}-${slug(name)}`);
      const p: Port = { ...(r.port && n === 1 ? r.port : {}), id, name, dir: r.dir, signal: r.signal };
      if (r.connector.trim()) p.connector = r.connector.trim();
      else delete p.connector;
      if (isPowerSignal(r.signal)) {
        const kind = POWER_SIGNALS[r.signal];
        p.elec = { ...(p.elec ?? {}), kind, volts: r.volts, amps: r.amps };
        if (kind === 'AC' && p.elec.hz == null) p.elec.hz = 60;
      } else {
        delete p.elec;
        delete p.protect;
      }
      out.push(p);
    }
  }
  return out;
}

export function draftProblems(d: EquipmentDraft) {
  const errors: string[] = [];
  const warns: string[] = [];
  if (!d.name.trim()) errors.push(tr('장비 이름을 적으세요.'));
  const ports = buildPorts(d.rows);
  if (!ports.length) errors.push(tr('포트를 하나 이상 추가하세요.'));
  const seen = new Map<string, number>();
  for (const p of ports) seen.set(`${p.dir}|${p.name}`, (seen.get(`${p.dir}|${p.name}`) ?? 0) + 1);
  const dup = [...seen].filter(([, c]) => c > 1).map(([k]) => k.split('|')[1]);
  if (dup.length) errors.push(tr('같은 방향에 이름이 같은 포트가 있습니다: {0}', { 0: dup.join(', ') }));
  const noVolt = d.rows.filter((r) => isPowerSignal(r.signal) && r.volts == null).map((r) => r.name || signalDef(r.signal).label);
  if (noVolt.length) warns.push(tr('전원 포트 전압이 비어 있습니다 ({0}). 전기 점검에 쓰려면 적으세요.', { 0: noVolt.join(', ') }));
  return { errors, warns, ports };
}

const ICONS = ['■', '▣', '◆', '◇', '◉', '⌬', '⊡', '▦', '▤', '▭', '⇄', '⑂', '⚙', '⏻', '⎓', '◔', '≋', '🌡', '📡', '💧'];

/** 자주 쓰는 포트 한 번에 추가 */
const PRESETS: { label: string; rows: () => PortRow[] }[] = [
  { label: tr('DC 12V 입력'), rows: () => [newRow({ dir: 'in', name: 'DC 12V IN', signal: 'DC', connector: '단자', volts: 12 })] },
  { label: tr('DC 24V 입력'), rows: () => [newRow({ dir: 'in', name: 'DC 24V IN', signal: 'DC', connector: '단자', volts: 24 })] },
  { label: tr('AC 220V 입력'), rows: () => [newRow({ dir: 'in', name: 'AC IN', signal: 'POWER', connector: 'C14', volts: 220 })] },
  { label: 'LAN', rows: () => [newRow({ dir: 'io', name: 'LAN', signal: 'LAN', connector: 'RJ45' })] },
  { label: 'RS-485', rows: () => [newRow({ dir: 'io', name: 'RS-485', signal: 'RS485', connector: '단자' })] },
  { label: 'RS-232', rows: () => [newRow({ dir: 'io', name: 'RS-232', signal: 'RS232', connector: 'D-sub 9' })] },
  { label: tr('접점 입력 ×4'), rows: () => [newRow({ dir: 'in', name: 'DI', signal: 'DIO', connector: '단자', count: 4 })] },
  { label: tr('접점 출력 ×2'), rows: () => [newRow({ dir: 'out', name: 'DO', signal: 'DIO', connector: '단자', count: 2 })] },
  { label: tr('RFID 안테나 ×4'), rows: () => [newRow({ dir: 'out', name: 'ANT', signal: 'RF', connector: 'RP-TNC', count: 4 })] },
  { label: tr('HDMI 입력'), rows: () => [newRow({ dir: 'in', name: 'HDMI IN', signal: 'HDMI', connector: 'HDMI-A' })] },
];

export interface SaveOptions {
  maker: string;
  /** 저장 후 도면 가운데에 하나 놓기 */
  place: boolean;
}

interface Props {
  /** 고칠 장비 라이브러리 항목 (없으면 새로 등록) */
  editing?: DeviceTemplate;
  /** 고칠 때 지금 제조사 */
  maker?: string;
  /** 처음 채울 템플릿 (선택한 장비에서 시작 등) */
  initial?: DeviceTemplate;
  /** 이미 쓰는 분류 (자동 완성) */
  categories: string[];
  /** 같은 이름·모델의 내 장비가 있는지 (새 등록 때 덮어쓰기 확인) */
  exists: (name: string, model: string) => boolean;
  onSave: (t: DeviceTemplate, o: SaveOptions) => void;
  onClose: () => void;
}

/** 추가 장비 등록: 기본 정보 + 포트 표 → 내 장비 템플릿(필요하면 규격도) */
export default function EquipmentDialog({ editing, maker, initial, categories, exists, onSave, onClose }: Props) {
  const root = useModalKeys(onClose);
  const [d, setD] = useState<EquipmentDraft>(() => draftFromTemplate(editing ?? initial));
  const [opt, setOpt] = useState<SaveOptions>({ maker: maker ?? '', place: !editing });
  const [start, setStart] = useState('');
  const set = (patch: Partial<EquipmentDraft>) => setD((x) => ({ ...x, ...patch }));
  const setRow = (key: string, patch: Partial<PortRow>) => setD((x) => ({ ...x, rows: x.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const moveRow = (key: string, dir: -1 | 1) =>
    setD((x) => {
      const i = x.rows.findIndex((r) => r.key === key);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= x.rows.length) return x;
      const rows = [...x.rows];
      [rows[i], rows[j]] = [rows[j], rows[i]];
      return { ...x, rows };
    });
  const { errors, warns, ports } = useMemo(() => draftProblems(d), [d]);
  const cats = useMemo(
    () => [...new Set([...CATEGORY_ORDER.filter((c) => c !== USER_CATEGORY && c !== '규격'), ...categories].filter(Boolean))],
    [categories],
  );
  const groups = useMemo(() => CATEGORY_ORDER.map((c) => ({ c, items: BUILTIN_TEMPLATES.filter((t) => t.category === c) })).filter((g) => g.items.length), []);

  const pickStart = (key: string) => {
    setStart(key);
    const t = BUILTIN_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    if (d.rows.length && !confirm(tr('지금 적은 포트를 이 장비의 포트로 바꿀까요?'))) return;
    setD(draftFromTemplate(t));
  };

  const save = () => {
    if (errors.length) return;
    if (!editing && exists(d.name.trim(), d.model.trim()) && !confirm(tr('장비 라이브러리에 \'{0} {1}\'이(가) 이미 있습니다. 그 기종을 이 내용으로 고칠까요? (포트가 바뀌면 새 버전)', { 0: d.name, 1: d.model }))) return;
    const base = editing?.defaults ?? (start ? BUILTIN_TEMPLATES.find((x) => x.key === start)?.defaults : undefined);
    const defaults: DeviceTemplate['defaults'] = {
      ...(base ? structuredClone(base) : {}),
      category: d.category.trim() || USER_CATEGORY,
      name: d.name.trim(),
      model: d.model.trim(),
      ports,
    };
    for (const [k, v] of [['partNo', d.partNo.trim()], ['powerW', d.powerW], ['heightU', d.heightU]] as const) {
      if (v === '' || v == null) delete (defaults as Record<string, unknown>)[k];
      else (defaults as Record<string, unknown>)[k] = v;
    }
    delete (defaults as Record<string, unknown>).spec;
    onSave(
      {
        key: editing?.key ?? `user-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        category: USER_CATEGORY,
        icon: d.icon.trim() || '■',
        user: true,
        defaults,
      },
      opt,
    );
  };

  const left = ports.filter((p) => (p.side ?? (p.dir === 'out' ? 'right' : 'left')) === 'left');
  const right = ports.filter((p) => (p.side ?? (p.dir === 'out' ? 'right' : 'left')) === 'right');

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal lib eq" role="dialog" aria-modal="true" aria-label={tr('장비 등록')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{editing ? tr('장비 고치기') : tr('장비 등록')}</h2>
          {!editing && (
            <select className="eq__start" value={start} onChange={(e) => pickStart(e.target.value)} title={tr('비슷한 기본 장비에서 시작하면 포트를 덜 적어도 됩니다')}>
              <option value="">{tr('빈 장비에서 시작')}</option>
              {groups.map((g) => (
                <optgroup key={g.c} label={tr(g.c)}>
                  {g.items.map((t) => <option key={t.key} value={t.key}>{t.defaults.name} · {t.defaults.model}</option>)}
                </optgroup>
              ))}
            </select>
          )}
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        <div className="eq__body">
          <div className="eq__form">
            <div className="eq__grid">
              <label className="field"><span>{tr('장비 이름 *')}</span><input autoFocus value={d.name} placeholder={tr('예: 슬롯 카드 리더')} onChange={(e) => set({ name: e.target.value })} /></label>
              <label className="field"><span>{tr('모델')}</span><input value={d.model} placeholder={tr('예: CR-200')} onChange={(e) => set({ model: e.target.value })} /></label>
              <label className="field">
                <span>{tr('분류')}</span>
                <input list="eq-cats" value={d.category} placeholder={tr('예: 센서, RFID (직접 입력 가능)')} onChange={(e) => set({ category: e.target.value })} />
                <datalist id="eq-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
              </label>
              <label className="field"><span>{tr('부품번호')}</span><input value={d.partNo} onChange={(e) => set({ partNo: e.target.value })} /></label>
              <label className="field"><span>{tr('소비전력 (W)')}</span><CommitNumber value={d.powerW} min={0} decimal nullable onCommit={(v) => set({ powerW: v })} onClear={() => set({ powerW: null })} /></label>
              <label className="field"><span>{tr('랙 높이 (U)')}</span><CommitNumber value={d.heightU} min={1} max={48} nullable onCommit={(v) => set({ heightU: v })} onClear={() => set({ heightU: null })} /></label>
            </div>
            <div className="field">
              <span>{tr('아이콘')}</span>
              <div className="eq__icons">
                {ICONS.map((i) => <button key={i} type="button" className={`eq__icon ${d.icon === i ? 'is-on' : ''}`} onClick={() => set({ icon: i })}>{i}</button>)}
                <input className="eq__icon-in" maxLength={2} value={d.icon} onChange={(e) => set({ icon: e.target.value })} title={tr('글자 하나를 직접 넣어도 됩니다')} />
              </div>
            </div>

            <h3 className="eq__h">{tr('포트')}{' '}<small className="muted">{tr('{0}개', { 0: ports.length })}</small></h3>
            <div className="eq__presets">
              {PRESETS.map((p) => <button key={p.label} type="button" className="btn btn--sm" onClick={() => set({ rows: [...d.rows, ...p.rows()] })}>+ {p.label}</button>)}
              <button type="button" className="btn btn--sm btn--primary" onClick={() => set({ rows: [...d.rows, newRow()] })}>{tr('+ 빈 줄')}</button>
            </div>
            <table className="lib__table eq__ports">
              <thead>
                <tr><th>{tr('방향')}</th><th>{tr('이름')}</th><th>{tr('신호')}</th><th>{tr('커넥터')}</th><th title={tr('같은 포트 여러 개: 이름 뒤에 1, 2 … 번호가 붙음')}>{tr('수량')}</th><th title={tr('전원 포트만')}>{tr('전압 V')}</th><th title={tr('입력=소비, 출력=공급')}>{tr('전류 A')}</th><th /></tr>
              </thead>
              <tbody>
                {d.rows.map((r, i) => {
                  const power = isPowerSignal(r.signal);
                  return (
                    <tr key={r.key}>
                      <td>
                        <select value={r.dir} onChange={(e) => setRow(r.key, { dir: e.target.value as PortDir })} aria-label={tr('방향')}>
                          <option value="in">{tr('입력')}</option><option value="out">{tr('출력')}</option><option value="io">{tr('양방향')}</option>
                        </select>
                      </td>
                      <td><input value={r.name} placeholder={signalDef(r.signal).label} onChange={(e) => setRow(r.key, { name: e.target.value })} aria-label={tr('포트 이름')} /></td>
                      <td>
                        <select
                          value={r.signal}
                          onChange={(e) => {
                            const s = e.target.value;
                            setRow(r.key, { signal: s, connector: !r.connector || r.connector === signalDef(r.signal).connector ? signalDef(s).connector : r.connector });
                          }}
                          aria-label={tr('신호')}
                        >
                          {SIGNAL_DEFS.filter((s) => s.id !== 'TERM').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                          {!SIGNAL_DEFS.some((s) => s.id === r.signal) && <option value={r.signal}>{r.signal}</option>}
                        </select>
                        <i className="eq__sig" style={{ background: signalDef(r.signal).color }} />
                      </td>
                      <td><input list="eq-conn" value={r.connector} onChange={(e) => setRow(r.key, { connector: e.target.value })} aria-label={tr('커넥터')} /></td>
                      <td>
                        {r.port ? <span className="muted">1</span> : <CommitNumber value={r.count} min={1} max={64} onCommit={(v) => setRow(r.key, { count: v })} />}
                      </td>
                      <td>{power ? <CommitNumber value={r.volts} min={0} decimal nullable onCommit={(v) => setRow(r.key, { volts: v })} onClear={() => setRow(r.key, { volts: null })} /> : <span className="muted">-</span>}</td>
                      <td>{power ? <CommitNumber value={r.amps} min={0} decimal nullable onCommit={(v) => setRow(r.key, { amps: v })} onClear={() => setRow(r.key, { amps: null })} /> : <span className="muted">-</span>}</td>
                      <td className="nowrap">
                        <button type="button" className="icon-btn" disabled={i === 0} onClick={() => moveRow(r.key, -1)} title={tr('위로')}>↑</button>
                        <button type="button" className="icon-btn" disabled={i === d.rows.length - 1} onClick={() => moveRow(r.key, 1)} title={tr('아래로')}>↓</button>
                        <button type="button" className="icon-btn" onClick={() => set({ rows: d.rows.filter((x) => x.key !== r.key) })} title={tr('삭제')}>×</button>
                      </td>
                    </tr>
                  );
                })}
                {d.rows.length === 0 && <tr><td colSpan={8} className="muted">{tr('위 버튼으로 포트를 추가하세요.')}</td></tr>}
              </tbody>
            </table>
            <datalist id="eq-conn">{CONNECTORS.map((c) => <option key={c} value={c} />)}</datalist>
            <p className="hint">{tr('핀맵·신호 형식·퓨즈 같은 자세한 정보는 도면에 놓은 뒤 포트의 ⋯ 버튼에서 적고 "라이브러리에 저장"하면 됩니다. 이 창에서 고쳐도 이미 적은 핀맵은 그대로 남습니다.')}</p>
          </div>

          <aside className="eq__side">
            <h3 className="eq__h">{tr('미리 보기')}</h3>
            <div className="eq__preview">
              <div className="eq__pv-head"><span>{d.icon || '■'}</span><b>{d.name || tr('장비 이름')}</b><small>{d.model}</small></div>
              <div className="eq__pv-body">
                <ul>{left.map((p) => <li key={p.id}><i style={{ background: signalDef(p.signal).color }} />{p.name}</li>)}</ul>
                <ul className="eq__pv-r">{right.map((p) => <li key={p.id}>{p.name}<i style={{ background: signalDef(p.signal).color }} /></li>)}</ul>
              </div>
            </div>
            {errors.map((e) => <p key={e} className="eq__err">⛔ {e}</p>)}
            {warns.map((w) => <p key={w} className="eq__warn">⚠ {w}</p>)}
            <h3 className="eq__h">{tr('저장')}</h3>
            <label className="check"><input type="checkbox" checked={opt.place} onChange={(e) => setOpt({ ...opt, place: e.target.checked })} />{' '}{tr('저장 후 도면에 하나 놓기')}</label>
            <label className="field"><span>{tr('제조사')}</span><input value={opt.maker} onChange={(e) => setOpt({ ...opt, maker: e.target.value })} aria-label={tr('제조사')} /></label>
            <p className="hint">{tr('장비 라이브러리에 저장되고 팔레트의 분류 묶음에 들어갑니다. 기종 코드는 제조사-모델로 자동으로 붙고, 구매·단종 정보는 "라이브러리" 창에서 적습니다. 포트를 고치면 새 버전이 되고, 이미 놓은 장비는 "규격 갱신"으로 미리 보고 반영합니다.')}</p>
          </aside>
        </div>
        <footer className="pe__foot">
          <span style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>{tr('취소')}</button>
          <button className="btn btn--primary" disabled={errors.length > 0} onClick={save}>{editing ? tr('수정 저장') : tr('라이브러리에 저장')}</button>
        </footer>
      </div>
    </div>
  );
}
