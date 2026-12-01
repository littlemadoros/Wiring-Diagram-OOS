/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useMemo, useState } from 'react';
import { csvCell } from '../lib/graph';
import { decodeText } from '../lib/csvImport';
import { openBytes, saveCsv } from '../lib/fileio';
import { todayISO } from '../lib/revisions';
import { importLibraryCsv, libraryToCsv } from '../lib/libraryCsv';
import { bumpSpec, isDiscontinued, latestSpecs, mergeSpecs, patchSpecInfo, specBom, specStatus } from '../lib/specs';
import type { DeviceNode, DeviceSpec, SpecInfo } from '../types';
import { fmtDate } from './LibraryDialog';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  title: string;
  /** 이 PC의 장비 라이브러리 (모든 버전) */
  specs: DeviceSpec[];
  /** 지금 도면에 들어 있는 규격 사본 */
  docSpecs: DeviceSpec[];
  nodes: DeviceNode[];
  pageName: (id?: string) => string;
  /** delay: 이름 입력처럼 이어지는 변경은 잠시 모아서 저장 */
  onChange: (list: DeviceSpec[], delay?: number) => void;
  /** 이 규격(들)을 쓰는 장비 갱신 창 열기 */
  onUpdateDevices: (specIds: string[] | null) => void;
  onSelectDevice: (id: string) => void;
  /** 라이브러리 묶음(.wdlib) 창 */
  onOpenBundle?: () => void;
  notify: (msg: string) => void;
  onClose: () => void;
}

type StatusFilter = 'all' | 'active' | 'discontinued';

/** 장비 라이브러리: 기종 목록·검색·필터, 관리 항목(코드·분류·전기·물리·구매·상태·문서), 일괄 수정, CSV, 버전, 이 도면 사용 장비 */
export default function SpecLibraryDialog({ title, specs, docSpecs, nodes, pageName, onChange, onUpdateDevices, onSelectDevice, onOpenBundle, notify, onClose }: Props) {
  const root = useModalKeys(onClose);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [st, setSt] = useState<StatusFilter>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const latest = useMemo(() => latestSpecs(specs), [specs]);
  const usage = useMemo(() => {
    const m = new Map<string, { count: number; old: number; ids: string[] }>();
    for (const n of nodes) {
      const l = n.data.spec;
      if (!l) continue;
      const u = m.get(l.id) ?? { count: 0, old: 0, ids: [] };
      u.count += 1;
      u.ids.push(n.id);
      if (specStatus(n, latest) === 'outdated') u.old += 1;
      m.set(l.id, u);
    }
    return m;
  }, [nodes, latest]);
  // 도면에만 있거나 라이브러리보다 새 규격
  const fromDoc = useMemo(() => docSpecs.filter((s) => !specs.some((x) => x.id === s.id && x.ver === s.ver) && (latest.get(s.id)?.ver ?? 0) < s.ver), [docSpecs, specs, latest]);
  const missingIds = new Set(fromDoc.map((s) => s.id));
  const outdatedTotal = [...usage.values()].reduce((s, u) => s + u.old, 0);
  const all = [...latest.values()];
  const categories = [...new Set(all.map((s) => s.data.category || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  const discCount = all.filter(isDiscontinued).length;

  const ql = q.trim().toLowerCase();
  const list = all
    .filter((s) => !cat || (s.data.category || '') === cat)
    .filter((s) => st === 'all' || (st === 'discontinued') === isDiscontinued(s))
    .filter((s) => !ql || [s.title, s.maker, s.data.model, s.data.partNo, s.info?.code, s.info?.erpCode, s.info?.supplier, s.info?.sub].some((v) => v?.toLowerCase().includes(ql)))
    .sort((a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true }));
  const cur = sel ? latest.get(sel) : undefined;
  const versions = sel ? specs.filter((s) => s.id === sel).sort((a, b) => b.ver - a.ver) : [];
  useEffect(() => setChecked((c) => new Set([...c].filter((id) => latest.has(id)))), [latest]);

  /** 이름·제조사·메모·기본 장비 이름은 장비에 영향이 없어 버전을 올리지 않고 모든 버전에 반영 */
  const editMeta = (id: string, patch: Partial<Pick<DeviceSpec, 'title' | 'maker' | 'note' | 'name'>>) => onChange(specs.map((s) => (s.id === id ? { ...s, ...patch } : s)), 400);
  const editInfo = (id: string, patch: Partial<SpecInfo>, delay = 400) => onChange(patchSpecInfo(specs, id, patch), delay);
  const remove = (id: string) => {
    const s = latest.get(id);
    const u = usage.get(id);
    if (!s || !confirm(tr('\'{0}\'을(를) 이 PC의 장비 라이브러리에서 지울까요?{1}\n더 쓰지 않는 기종이면 지우지 말고 "단종"으로 바꾸는 편이 낫습니다.', { 0: s.title, 1: u ? tr('\n이 도면의 장비 {0}대는 도면에 든 규격 사본으로 계속 연결됩니다.', { 0: u.count }) : '' }))) return;
    onChange(specs.filter((x) => x.id !== id));
    setSel(null);
  };
  const takeFromDoc = () => {
    const r = mergeSpecs(specs, fromDoc);
    onChange(r.list);
    notify(tr('도면의 규격 {0}개를 라이브러리에 추가했습니다', { 0: r.added }));
  };
  const exportBom = () => {
    const rows = specBom(nodes, [...specs, ...docSpecs], pageName);
    const line = (c: (string | number)[]) => c.map((x) => csvCell(String(x))).join(',');
    const csv = '\uFEFF' + [line([tr('규격'), tr('제조사'), tr('모델'), tr('부품번호'), tr('수량'), tr('규격 버전'), tr('페이지')]), ...rows.map((r) => line([r.title, r.maker, r.model, r.partNo, r.count, r.vers, r.pages]))].join('\r\n');
    saveCsv(title, csv, tr('기종별수량'));
  };
  const exportCsv = async () => {
    if (!latest.size) return notify(tr('내보낼 기종이 없습니다'));
    const withPurchase = confirm(tr('공급사·단가(구매 정보)도 넣을까요?\n외부 업체에 줄 파일이면 "취소"를 눌러 빼고 내보내세요.'));
    const saved = await saveCsv(tr('장비라이브러리'), libraryToCsv(specs, withPurchase), todayISO());
    if (saved) notify(tr('장비 라이브러리 {0}종을 CSV로 내보냈습니다{1}', { 0: latest.size, 1: withPurchase ? '' : tr(' (구매 정보 뺌)') }));
  };
  const importCsv = async () => {
    const f = await openBytes(tr('장비 라이브러리 CSV 가져오기'), '.csv,.txt', [{ name: tr('CSV (엑셀)'), extensions: ['csv', 'txt'] }]);
    if (!f) return;
    try {
      const r = importLibraryCsv(decodeText(f.bytes), specs);
      const summary = [r.added.length && tr('새 기종 {0}', { 0: r.added.length }), r.versioned.length && tr('새 버전 {0}', { 0: r.versioned.length }), r.updated.length && tr('정보 수정 {0}', { 0: r.updated.length })].filter(Boolean).join(' · ') || tr('바뀐 것 없음');
      if (!confirm(tr('CSV 가져오기: {0}{1}{2}\n\n반영할까요?', { 0: summary, 1: r.errors.length ? tr('\n\n확인할 점 {0}개:\n{1}{2}', { 0: r.errors.length, 1: r.errors.slice(0, 8).join('\n'), 2: r.errors.length > 8 ? '\n…' : '' }) : '', 2: r.versioned.length ? tr('\n\n새 버전: {0}{1}\n(이미 놓은 장비는 "규격 갱신"으로 미리 보고 반영)', { 0: r.versioned.slice(0, 6).join(', '), 1: r.versioned.length > 6 ? ' …' : '' }) : '' }))) return;
      onChange(r.list);
      notify(tr('장비 라이브러리 CSV를 가져왔습니다: {0}{1}', { 0: summary, 1: r.errors.length ? tr(' · 확인할 점 {0}', { 0: r.errors.length }) : '' }));
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    }
  };

  // ── 여러 개 골라 한꺼번에 ──
  const visibleIds = list.map((s) => s.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checked.has(id));
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(visibleIds));
  const bulkInfo = (patch: Partial<SpecInfo>, label: string) => {
    let next = specs;
    for (const id of checked) next = patchSpecInfo(next, id, patch);
    onChange(next);
    notify(tr('{0}종: {1}', { 0: checked.size, 1: label }));
  };
  const bulkCategory = () => {
    const v = prompt(tr('고른 {0}종의 대분류 (팔레트 묶음 이름). 장비에 들어가는 항목이라 새 버전이 됩니다.', { 0: checked.size }), cat || '');
    if (v == null || !v.trim()) return;
    let next = specs;
    for (const id of checked) next = bumpSpec(next, id, { category: v.trim() });
    onChange(next);
    notify(tr('{0}종의 대분류를 \'{1}\'(으)로 바꿨습니다 (새 버전)', { 0: checked.size, 1: v.trim() }));
  };
  const bulkText = (key: 'sub' | 'supplier', label: string) => {
    const v = prompt(tr('고른 {0}종의 {1} (비우면 지움)', { 0: checked.size, 1: label }), '');
    if (v == null) return;
    bulkInfo({ [key]: v.trim() || undefined }, `${label} ${v.trim() ? `'${v.trim()}'` : tr('지움')}`);
  };

  // ── 장비에 들어가는 항목: 고쳐서 "새 버전으로 저장" ──
  const [draft, setDraft] = useState<{ category: string; w: string; h: string; d: string }>({ category: '', w: '', h: '', d: '' });
  useEffect(() => {
    if (!cur) return;
    const z = cur.data.size3d;
    setDraft({ category: cur.data.category ?? '', w: z ? String(z.w) : '', h: z ? String(z.h) : '', d: z ? String(z.d) : '' });
  }, [cur?.id, cur?.ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const sizeOk = (['w', 'h', 'd'] as const).every((k) => !draft[k] || Number(draft[k]) > 0) && (['w', 'h', 'd'] as const).every((k) => !!draft[k]) === (['w', 'h', 'd'] as const).some((k) => !!draft[k]);
  const draftSize = draft.w && draft.h && draft.d ? { w: Number(draft.w), h: Number(draft.h), d: Number(draft.d) } : undefined;
  const dataDirty = !!cur && ((draft.category || '') !== (cur.data.category || '') || JSON.stringify(draftSize ?? null) !== JSON.stringify(cur.data.size3d ?? null));
  const saveData = () => {
    if (!cur || !sizeOk) return;
    onChange(bumpSpec(specs, cur.id, { category: draft.category.trim() || undefined, size3d: draftSize }));
    notify(tr('\'{0}\'을(를) v{1}로 저장했습니다{2}', { 0: cur.title, 1: cur.ver + 1, 2: usage.get(cur.id) ? tr(' · 이 도면의 장비는 "갱신"으로 반영') : '' }));
  };

  const numIn = (v: number | undefined) => (v == null ? '' : String(v));
  const toNum = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Number(v)));
  const others = all.filter((s) => s.id !== cur?.id && !isDiscontinued(s)).sort((a, b) => a.title.localeCompare(b.title, 'ko'));

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal lib spec-lib" role="dialog" aria-modal="true" aria-label={tr('장비 라이브러리')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('장비 라이브러리')}</h2>
          <input className="lib__search" placeholder={tr('이름·코드·제조사·모델·부품번호·ERP·공급사 검색')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        {fromDoc.length > 0 && (
          <div className="spec-lib__banner">{tr('이 도면에 이 PC 라이브러리에 없는(또는 더 새) 규격 {0}개가 있습니다: {1}', { 0: fromDoc.length, 1: fromDoc.map((s) => `${s.title} v${s.ver}`).join(', ') })}
            <button className="btn btn--sm btn--primary" onClick={takeFromDoc}>{tr('라이브러리에 추가')}</button>
          </div>
        )}
        {outdatedTotal > 0 && (
          <div className="spec-lib__banner spec-lib__banner--old">{tr('규격이 갱신된 장비 {0}대가 있습니다.', { 0: outdatedTotal })}<button className="btn btn--sm btn--primary" onClick={() => onUpdateDevices(null)}>{tr('모두 미리 보고 갱신…')}</button>
          </div>
        )}
        <div className="spec-lib__filters">
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={tr('대분류')}>
            <option value="">{tr('대분류 전체')}</option>
            {categories.map((c) => <option key={c} value={c}>{tr(c)}</option>)}
          </select>
          <select value={st} onChange={(e) => setSt(e.target.value as StatusFilter)} aria-label={tr('상태')}>
            <option value="all">{tr('상태 전체')}</option>
            <option value="active">{tr('사용 중')}</option>
            <option value="discontinued">{tr('단종{0}', { 0: discCount ? ` (${discCount})` : '' })}</option>
          </select>
          <span className="muted">{tr('{0}종{1}', { 0: list.length, 1: list.length !== all.length ? tr(' / 전체 {0}종', { 0: all.length }) : '' })}</span>
          {checked.size > 0 && (
            <span className="spec-lib__bulk">
              <b>{tr('{0}종 고름:', { 0: checked.size })}</b>
              <button className="btn btn--sm" onClick={() => bulkInfo({ status: 'discontinued' }, tr('단종으로'))}>{tr('단종으로')}</button>
              <button className="btn btn--sm" onClick={() => bulkInfo({ status: undefined, discontinuedAt: undefined }, tr('사용 중으로'))}>{tr('사용 중으로')}</button>
              <button className="btn btn--sm" onClick={bulkCategory}>{tr('대분류…')}</button>
              <button className="btn btn--sm" onClick={() => bulkText('sub', tr('중분류'))}>{tr('중분류…')}</button>
              <button className="btn btn--sm" onClick={() => bulkText('supplier', tr('공급사'))}>{tr('공급사…')}</button>
              <button className="btn btn--sm btn--ghost" onClick={() => setChecked(new Set())}>{tr('고르기 풀기')}</button>
            </span>
          )}
        </div>
        <div className="spec-lib__body">
          <div className="spec-lib__list">
            <table className="lib__table">
              <thead>
                <tr>
                  <th style={{ width: 26 }}><input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label={tr('모두 고르기')} /></th>
                  <th>{tr('기종')}</th><th>{tr('코드')}</th><th>{tr('모델')}</th><th>{tr('분류')}</th><th>{tr('버전')}</th><th>{tr('포트')}</th><th>{tr('이 도면')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => {
                  const u = usage.get(s.id);
                  const disc = isDiscontinued(s);
                  return (
                    <tr key={s.id} className={`${sel === s.id ? 'is-sel' : ''} ${disc ? 'is-disc' : ''}`} onClick={() => setSel(s.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={checked.has(s.id)} onChange={() => setChecked((c) => { const n = new Set(c); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })} aria-label={tr('{0} 고르기', { 0: s.title })} />
                      </td>
                      <td>
                        <b>{s.title}</b>{disc && <span className="chip chip--warn spec-lib__disc">{tr('단종')}</span>}
                        {s.maker && <><br /><small className="muted">{s.maker}</small></>}
                        {missingIds.has(s.id) && <small className="spec-lib__new">{' '}{tr('도면에 새 버전')}</small>}
                      </td>
                      <td className="mono nowrap"><small>{s.info?.code ?? ''}</small></td>
                      <td>{s.data.model}{s.data.partNo && <><br /><small className="muted">{s.data.partNo}</small></>}</td>
                      <td><small>{s.data.category ? tr(s.data.category) : '-'}{s.info?.sub ? ` / ${s.info.sub}` : ''}</small></td>
                      <td className="nowrap">v{s.ver}</td>
                      <td>{s.data.ports?.length ?? 0}</td>
                      <td className="nowrap">{u ? tr('{0}대', { 0: u.count }) : '-'}{u?.old ? <small className="spec-lib__old">{' '}{tr('갱신 {0}', { 0: u.old })}</small> : null}</td>
                    </tr>
                  );
                })}
                {list.length === 0 && (
                  <tr><td colSpan={8} className="muted">
                    {specs.length ? tr('조건에 맞는 기종이 없습니다.') : tr('등록한 장비가 없습니다. 팔레트의 "+ 등록"이나, 도면의 장비를 선택하고 "★ 라이브러리에 저장"을 누르세요.')}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="spec-lib__detail">
            {!cur ? (
              <p className="muted">{tr('왼쪽에서 기종을 고르세요.')}<br /><br />{tr('장비 라이브러리 = 기종마다 한 번 등록하는 장비 정보. 포트·핀맵·전원·사진은 도면에 놓인 장비로 들어가고, 기종 코드·구매·단종 같은 관리 항목은 라이브러리에만 있습니다. 포트·핀맵은 장비에서 고친 뒤 "★ 라이브러리에 저장"으로 새 버전을 만듭니다.')}</p>
            ) : (
              <>
                <h4>{tr('식별')}</h4>
                <div className="field-grid">
                  <label className="field"><span>{tr('기종 코드')}</span><input className="mono" value={cur.info?.code ?? ''} onChange={(e) => editInfo(cur.id, { code: e.target.value.toUpperCase() })} aria-label={tr('기종 코드')} /></label>
                  <label className="field"><span>{tr('제조사')}</span><input value={cur.maker ?? ''} onChange={(e) => editMeta(cur.id, { maker: e.target.value })} /></label>
                </div>
                <label className="field"><span>{tr('이름')}</span><input value={cur.title} onChange={(e) => editMeta(cur.id, { title: e.target.value })} aria-label={tr('규격 이름')} /></label>
                <label className="field"><span>{tr('새 장비 기본 이름')}</span><input value={cur.name} onChange={(e) => editMeta(cur.id, { name: e.target.value })} /></label>

                <h4>{tr('분류 · 크기')}{' '}<small className="muted">{tr('(장비에 들어가는 항목 → 새 버전)')}</small></h4>
                <div className="field-grid">
                  <label className="field"><span>{tr('대분류 (팔레트 묶음)')}</span><input value={draft.category} list="spec-lib-cats" onChange={(e) => setDraft({ ...draft, category: e.target.value })} aria-label={tr('대분류')} /></label>
                  <label className="field"><span>{tr('중분류')}</span><input value={cur.info?.sub ?? ''} onChange={(e) => editInfo(cur.id, { sub: e.target.value })} aria-label={tr('중분류')} /></label>
                </div>
                <datalist id="spec-lib-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                <div className="spec-lib__size">
                  <span>{tr('크기 mm')}</span>
                  <input type="number" min={1} placeholder={tr('가로')} value={draft.w} onChange={(e) => setDraft({ ...draft, w: e.target.value })} aria-label={tr('가로')} />×
                  <input type="number" min={1} placeholder={tr('높이')} value={draft.h} onChange={(e) => setDraft({ ...draft, h: e.target.value })} aria-label={tr('높이')} />×
                  <input type="number" min={1} placeholder={tr('깊이')} value={draft.d} onChange={(e) => setDraft({ ...draft, d: e.target.value })} aria-label={tr('깊이')} />
                </div>
                {dataDirty && (
                  <div className="row">
                    <button className="btn btn--sm btn--primary" disabled={!sizeOk} onClick={saveData}>{tr('v{0}로 저장', { 0: cur.ver + 1 })}</button>
                    <button className="btn btn--sm btn--ghost" onClick={() => setDraft({ category: cur.data.category ?? '', w: String(cur.data.size3d?.w ?? ''), h: String(cur.data.size3d?.h ?? ''), d: String(cur.data.size3d?.d ?? '') })}>{tr('되돌리기')}</button>
                    {!sizeOk && <small className="warn-text">{tr('크기는 세 칸 모두 양수로 (또는 모두 비움)')}</small>}
                  </div>
                )}

                <h4>{tr('전기 · 무게')}</h4>
                <div className="field-grid">
                  <label className="field"><span>{tr('정격 전압')}</span><input value={cur.info?.voltage ?? ''} placeholder="220V AC" onChange={(e) => editInfo(cur.id, { voltage: e.target.value })} /></label>
                  <label className="field"><span>{tr('전원 커넥터')}</span><input value={cur.info?.powerConnector ?? ''} placeholder="C13" onChange={(e) => editInfo(cur.id, { powerConnector: e.target.value })} /></label>
                  <label className="field"><span>{tr('무게 kg')}</span><input type="number" min={0} step="0.1" value={numIn(cur.info?.weightKg)} onChange={(e) => editInfo(cur.id, { weightKg: toNum(e.target.value) })} /></label>
                  <label className="field"><span>{tr('소비전력 (장비 값)')}</span><input readOnly value={cur.data.powerW != null ? `${cur.data.powerW} W` : '-'} /></label>
                </div>

                <h4>{tr('구매')}</h4>
                <div className="field-grid">
                  <label className="field"><span>{tr('공급사')}</span><input value={cur.info?.supplier ?? ''} onChange={(e) => editInfo(cur.id, { supplier: e.target.value })} aria-label={tr('공급사')} /></label>
                  <label className="field"><span>{tr('단가 (원)')}</span><input type="number" min={0} value={numIn(cur.info?.price)} onChange={(e) => editInfo(cur.id, { price: toNum(e.target.value) })} aria-label={tr('단가')} /></label>
                  <label className="field"><span>{tr('ERP 품목코드')}</span><input className="mono" value={cur.info?.erpCode ?? ''} onChange={(e) => editInfo(cur.id, { erpCode: e.target.value })} aria-label={tr('ERP 품목코드')} /></label>
                  <label className="field"><span>{tr('보증기간 (개월)')}</span><input type="number" min={0} value={numIn(cur.info?.warrantyM)} onChange={(e) => editInfo(cur.id, { warrantyM: toNum(e.target.value) })} /></label>
                </div>

                <h4>{tr('상태')}</h4>
                <div className="spec-lib__status">
                  <label className="check"><input type="radio" name="spec-st" checked={!isDiscontinued(cur)} onChange={() => editInfo(cur.id, { status: undefined, discontinuedAt: undefined }, 0)} />{' '}{tr('사용 중')}</label>
                  <label className="check"><input type="radio" name="spec-st" checked={isDiscontinued(cur)} onChange={() => editInfo(cur.id, { status: 'discontinued' }, 0)} aria-label={tr('단종')} />{' '}{tr('단종')}</label>
                </div>
                {isDiscontinued(cur) && (
                  <div className="field-grid">
                    <label className="field"><span>{tr('단종일')}</span><input type="date" value={cur.info?.discontinuedAt ?? ''} onChange={(e) => editInfo(cur.id, { discontinuedAt: e.target.value || undefined }, 0)} /></label>
                    <label className="field">
                      <span>{tr('대체 기종')}</span>
                      <select value={cur.info?.replacedBy ?? ''} onChange={(e) => editInfo(cur.id, { replacedBy: e.target.value || undefined }, 0)} aria-label={tr('대체 기종')}>
                        <option value="">{tr('(없음)')}</option>
                        {others.map((o) => <option key={o.id} value={o.id}>{o.title}{o.info?.code ? ` · ${o.info.code}` : ''}</option>)}
                      </select>
                    </label>
                  </div>
                )}
                {isDiscontinued(cur) && <p className="muted">{tr('단종 기종은 팔레트에 안 보이고, 이 기종 장비가 있는 도면을 열면 알려 줍니다{0}.', { 0: cur.info?.replacedBy ? tr(' (대체 기종으로 한 번에 바꿀 수 있음)') : '' })}</p>}

                <h4>{tr('문서')}</h4>
                <label className="field"><span>{tr('매뉴얼 위치')}</span><input value={cur.info?.manual ?? ''} placeholder={tr('\\\\NAS\\매뉴얼\\모델.pdf 또는 주소')} onChange={(e) => editInfo(cur.id, { manual: e.target.value })} /></label>
                <label className="field"><span>{tr('메모')}</span><textarea rows={2} value={cur.note ?? ''} onChange={(e) => editMeta(cur.id, { note: e.target.value })} /></label>

                <h4>{tr('장비 항목 (v{0})', { 0: cur.ver })}</h4>
                <dl className="spec-lib__facts">
                  <dt>{tr('펌웨어')}</dt><dd>{cur.data.firmware || '-'}</dd>
                  <dt>{tr('랙 높이')}</dt><dd>{cur.data.heightU ? `${cur.data.heightU}U` : '-'}</dd>
                  <dt>{tr('접지')}</dt><dd>{cur.data.ground ? tr('있음') : '-'}</dd>
                  <dt>{tr('사진')}</dt><dd>{[cur.data.panel && tr('실물'), cur.data.faces && tr('3D 면')].filter(Boolean).join(' · ') || '-'}</dd>
                  <dt>{tr('포트')}</dt><dd>{(cur.data.ports ?? []).map((p) => p.name).join(', ') || '-'}</dd>
                </dl>
                <h4>{tr('버전 기록')}</h4>
                <ul className="spec-lib__vers">
                  {versions.map((v) => <li key={v.ver}><b>v{v.ver}</b> <small className="muted">{tr('{0} · 포트 {1}', { 0: fmtDate(v.updatedAt), 1: v.data.ports?.length ?? 0 })}</small></li>)}
                </ul>
                {usage.get(cur.id) && (
                  <>
                    <h4>{tr('이 도면에서 쓰는 장비')}</h4>
                    <ul className="spec-lib__vers">
                      {usage.get(cur.id)!.ids.map((id) => {
                        const n = nodes.find((x) => x.id === id)!;
                        const old = specStatus(n, latest) === 'outdated';
                        return (
                          <li key={id}>
                            <button className="linkish" onClick={() => onSelectDevice(id)}>{n.data.name}</button> <small className="muted">{pageName(n.data.pageId)} · v{n.data.spec!.ver}</small>
                            {old && <small className="spec-lib__old">{' '}{tr('갱신 가능')}</small>}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                <div className="row">
                  {!!usage.get(cur.id) && <button className="btn btn--sm" onClick={() => onUpdateDevices([cur.id])}>{tr('이 기종 장비 갱신…')}</button>}
                  <button className="btn btn--sm btn--danger-ghost" onClick={() => remove(cur.id)}>{tr('라이브러리에서 지우기')}</button>
                </div>
              </>
            )}
          </div>
        </div>
        <footer className="pe__foot">
          <button className="btn" onClick={importCsv} title={tr('엑셀에서 고친 장비 라이브러리 CSV를 기종 코드로 맞춰 반영')}>{tr('CSV 가져오기…')}</button>
          <button className="btn" onClick={exportCsv} title={tr('기종마다 한 줄 (엑셀로 열림)')}>{tr('CSV 내보내기…')}</button>
          {onOpenBundle && <button className="btn" onClick={onOpenBundle} title={tr('다른 PC로 옮길 묶음 파일(.wdlib)')}>{tr('묶음(.wdlib)…')}</button>}
          <button className="btn" onClick={exportBom} title={tr('이 도면의 장비를 기종별로 세어 CSV로')}>{tr('기종별 수량 CSV…')}</button>
          <span style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>{tr('닫기')}</button>
        </footer>
      </div>
    </div>
  );
}
