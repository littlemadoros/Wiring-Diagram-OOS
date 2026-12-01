/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useMemo, useState } from 'react';
import {
  BUILTIN_CONNECTORS, connectorsToFile, fmtConnectorInfo, loadUserConnectors, mergeConnectors, newConnectorId, parseConnectorFile, saveUserConnectors, type ApplyMode,
} from '../lib/connectors';
import { openJsonFile, saveJson } from '../lib/fileio';
import type { ConnectorDef, PinDef } from '../types';
import CommitNumber from './CommitNumber';
import PinLayout from './PinLayout';
import { cleanRows, TableEditor, type Col } from './TableEditor';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

type PinRow = PinDef & Record<string, string | undefined>;
const PIN_COLS: Col<PinRow>[] = [
  { key: 'pin', label: tr('핀'), width: '64px' },
  { key: 'name', label: tr('신호·기능') },
  { key: 'wire', label: tr('선 색'), width: '90px' },
  { key: 'note', label: tr('비고') },
];

interface Props {
  /** 포트에 고르기 (없으면 관리만) */
  pick?: { portName: string; hasPins: boolean; onPick: (def: ConnectorDef, mode: ApplyMode) => void };
  /** 지금 포트의 핀맵을 새 커넥터로 저장할 때 미리 채울 값 */
  seed?: ConnectorDef | null;
  onClose: () => void;
  notify?: (msg: string) => void;
}

/** 커넥터 라이브러리: 기본 커넥터 + 내 커넥터 (이름·부품번호·핀 배치·핀 목록) */
export default function ConnectorLibrary({ pick, seed, onClose, notify }: Props) {
  const [user, setUser] = useState<ConnectorDef[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<ConnectorDef | null>(null);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<ApplyMode>('keep');
  const close = () => (!draft || confirm(tr('편집 중인 커넥터를 저장하지 않고 닫을까요?'))) && onClose();
  const root = useModalKeys(close);

  useEffect(() => {
    loadUserConnectors().then((l) => {
      setUser(l);
      setLoaded(true);
      if (seed) {
        setDraft({ ...seed });
        setSel(null);
      }
    });
  }, [seed]);

  const all = useMemo(() => [...user, ...BUILTIN_CONNECTORS], [user]);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return k ? all.filter((c) => `${c.name} ${c.maker ?? ''} ${c.housingPN ?? ''}`.toLowerCase().includes(k)) : all;
  }, [all, q]);
  const current = draft ?? all.find((c) => c.id === sel) ?? null;

  const persist = async (list: ConnectorDef[], msg?: string) => {
    setUser(list);
    try {
      await saveUserConnectors(list);
      if (msg) notify?.(msg);
    } catch (err) {
      alert(tr('저장 실패: {0}', { 0: (err as Error).message }));
    }
  };

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim()) return alert(tr('커넥터 이름을 적으세요.'));
    const clean = { ...draft, name: draft.name.trim(), builtin: false, pins: cleanRows(draft.pins as PinRow[], PIN_COLS, true) };
    const exists = user.some((c) => c.id === clean.id);
    persist(exists ? user.map((c) => (c.id === clean.id ? clean : c)) : [clean, ...user], tr('커넥터 \'{0}\'을(를) 저장했습니다', { 0: clean.name }));
    setDraft(null);
    setSel(clean.id);
  };

  const startNew = () => {
    setDraft({ id: newConnectorId(), name: '', rows: 1, cols: 4, pins: Array.from({ length: 4 }, (_, i) => ({ pin: String(i + 1), name: '' })) });
    setSel(null);
  };
  const duplicate = (c: ConnectorDef) => {
    setDraft({ ...structuredClone(c), id: newConnectorId(), name: c.builtin ? tr('{0} (내 커넥터)', { 0: c.name }) : tr('{0} 복사', { 0: c.name }), builtin: false });
    setSel(null);
  };
  const remove = (c: ConnectorDef) => {
    if (c.builtin || !confirm(tr('\'{0}\'을(를) 라이브러리에서 지울까요? (이미 포트에 적용한 핀맵은 그대로 남습니다)', { 0: c.name }))) return;
    persist(user.filter((x) => x.id !== c.id), tr('지웠습니다'));
    setSel(null);
  };

  const importFile = async () => {
    const f = await openJsonFile(tr('커넥터 라이브러리 가져오기'));
    if (!f) return;
    try {
      const incoming = parseConnectorFile(f.content);
      persist(mergeConnectors(user, incoming), tr('커넥터 {0}개를 가져왔습니다', { 0: incoming.length }));
    } catch (err) {
      alert(tr('가져오기 실패: {0}', { 0: (err as Error).message }));
    }
  };
  const exportFile = async () => {
    if (!user.length) return notify?.(tr('내보낼 내 커넥터가 없습니다'));
    const saved = await saveJson(tr('커넥터라이브러리.json'), connectorsToFile(user));
    if (saved) notify?.(tr('내 커넥터 {0}개를 내보냈습니다', { 0: user.length }));
  };

  const setD = (patch: Partial<ConnectorDef>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const editable = !!draft;

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal conn" role="dialog" aria-modal="true" aria-label={tr('커넥터 라이브러리')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('커넥터 라이브러리{0}', { 0: pick ? tr(' · {0}에 적용', { 0: pick.portName }) : '' })}</h2>
          <input className="lib__search" placeholder={tr('이름·제조사·부품번호 검색')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn--sm" onClick={startNew}>{tr('+ 새 커넥터')}</button>
          <button className="icon-btn" onClick={close} aria-label={tr('닫기')}>×</button>
        </header>

        <div className="conn__body">
          <div className="conn__list">
            {!loaded && <p className="muted">{tr('불러오는 중…')}</p>}
            {shown.map((c) => (
              <button
                key={c.id}
                className={`conn__item ${(draft ? draft.id : sel) === c.id ? 'is-sel' : ''}`}
                onClick={() => (!draft || confirm(tr('편집 중인 내용을 버릴까요?'))) && (setDraft(null), setSel(c.id))}
                onDoubleClick={() => pick && pick.onPick(c, mode)}
              >
                <b>{c.name}</b>
                <small className="muted">{[c.builtin ? tr('기본') : tr('내 커넥터'), tr('{0}핀', { 0: c.pins.length }), c.maker, c.housingPN].filter(Boolean).join(' · ')}</small>
              </button>
            ))}
          </div>

          <div className="conn__detail">
            {!current && <p className="muted">{tr('왼쪽에서 커넥터를 고르세요. 기본 커넥터는 "복사해서 편집"으로 내 커넥터를 만들 수 있습니다.')}</p>}
            {current && (
              <>
                <div className="field-grid">
                  <label className="field"><span>{tr('이름')}</span><input value={current.name} disabled={!editable} onChange={(e) => setD({ name: e.target.value })} placeholder={tr('예: Molex Mini-Fit Jr 12P (백플레인 J6)')} /></label>
                  <label className="field"><span>{tr('제조사')}</span><input value={current.maker ?? ''} disabled={!editable} onChange={(e) => setD({ maker: e.target.value })} /></label>
                </div>
                <div className="field-grid field-grid--4">
                  <label className="field" style={{ gridColumn: 'span 2' }}><span>{tr('하우징 P/N')}</span><input value={current.housingPN ?? ''} disabled={!editable} onChange={(e) => setD({ housingPN: e.target.value })} /></label>
                  <label className="field" style={{ gridColumn: 'span 2' }}><span>{tr('터미널 P/N')}</span><input value={current.terminalPN ?? ''} disabled={!editable} onChange={(e) => setD({ terminalPN: e.target.value })} /></label>
                </div>
                <div className="field-grid field-grid--4">
                  <label className="field">
                    <span>{tr('수/암')}</span>
                    <select value={current.gender ?? ''} disabled={!editable} onChange={(e) => setD({ gender: e.target.value as ConnectorDef['gender'] })}>
                      <option value="">-</option>
                      <option value="M">{tr('수 (핀)')}</option>
                      <option value="F">{tr('암 (소켓)')}</option>
                    </select>
                  </label>
                  <label className="field"><span>{tr('행')}</span><CommitNumber value={current.rows ?? 1} min={1} max={8} disabled={!editable} onCommit={(v) => setD({ rows: v })} /></label>
                  <label className="field"><span>{tr('열')}</span><CommitNumber value={current.cols ?? current.pins.length} min={1} max={60} disabled={!editable} onCommit={(v) => setD({ cols: v })} /></label>
                  <label className="field"><span>{tr('핀 수')}</span><input value={current.pins.length} disabled /></label>
                </div>
                <label className="field"><span>{tr('비고')}</span><input value={current.note ?? ''} disabled={!editable} onChange={(e) => setD({ note: e.target.value })} /></label>

                <div className="conn__pins">
                  <div>
                    {editable ? (
                      <TableEditor
                        cols={PIN_COLS}
                        list={draft!.pins as PinRow[]}
                        setList={(fn) => setDraft((d) => (d ? { ...d, pins: fn(d.pins as PinRow[]) } : d))}
                        blank={() => ({ pin: String((draft!.pins.length ?? 0) + 1), name: '' })}
                        extra={
                          <button
                            className="btn btn--sm"
                            title={tr('행×열 수만큼 핀 번호를 1부터 다시 매김 (적어 둔 이름은 순서대로 유지)')}
                            onClick={() => {
                              const n = (draft!.rows ?? 1) * (draft!.cols ?? 1);
                              setD({ pins: Array.from({ length: n }, (_, i) => ({ ...(draft!.pins[i] ?? { name: '' }), pin: String(i + 1) })) });
                            }}
                          >{tr('행×열로 핀 번호 매기기')}</button>
                        }
                      />
                    ) : (
                      <table className="lib__table">
                        <thead><tr><th>{tr('핀')}</th><th>{tr('신호·기능')}</th><th>{tr('선 색')}</th><th>{tr('비고')}</th></tr></thead>
                        <tbody>{current.pins.map((p, i) => <tr key={i}><td className="mono">{p.pin}</td><td>{p.name}</td><td>{p.wire}</td><td className="muted">{p.note}</td></tr>)}</tbody>
                      </table>
                    )}
                  </div>
                  <PinLayout pins={current.pins} info={current} />
                </div>
                <p className="muted conn__info">{fmtConnectorInfo(current)}</p>
              </>
            )}
          </div>
        </div>

        <footer className="lib__foot">
          {draft ? (
            <>
              <button className="btn btn--sm" onClick={() => setDraft(null)}>{tr('편집 취소')}</button>
              <button className="btn btn--sm btn--primary" onClick={saveDraft}>{tr('내 커넥터로 저장')}</button>
            </>
          ) : (
            current && (
              <>
                <button className="btn btn--sm" onClick={() => duplicate(current)}>{current.builtin ? tr('복사해서 편집') : tr('복사')}</button>
                {!current.builtin && <button className="btn btn--sm" onClick={() => setDraft(structuredClone(current))}>{tr('편집')}</button>}
                {!current.builtin && <button className="btn btn--sm btn--danger-outline" onClick={() => remove(current)}>{tr('삭제')}</button>}
              </>
            )
          )}
          <span className="lib__stats" />
          <button className="btn btn--sm" onClick={importFile}>{tr('가져오기…')}</button>
          <button className="btn btn--sm" onClick={exportFile}>{tr('내보내기…')}</button>
          {pick && (
            <>
              {pick.hasPins && (
                <select value={mode} onChange={(e) => setMode(e.target.value as ApplyMode)} title={tr('포트에 이미 적어 둔 핀 이름을 어떻게 할지')}>
                  <option value="keep">{tr('적어 둔 핀 이름 유지')}</option>
                  <option value="replace">{tr('라이브러리 내용으로 덮어쓰기')}</option>
                </select>
              )}
              <button className="btn btn--sm btn--primary" disabled={!current || !!draft} onClick={() => current && pick.onPick(current, mode)}>{tr('이 커넥터 적용')}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
