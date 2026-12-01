/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useState } from 'react';
import { APP } from '../about';
import {
  applyBundle, BUNDLE_EXT, BUNDLE_PARTS, bundleToFile, contentCounts, parseBundle, PART_LABEL, previewBundle,
  type BundlePart, type LibraryBundle, type LibraryContent, type PartPreview,
} from '../lib/bundle';
import { openTextFile, saveTextFile } from '../lib/fileio';
import { todayISO } from '../lib/revisions';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  /** 지금 PC의 라이브러리 (커넥터는 파일에서 읽으므로 비동기) */
  load: () => Promise<LibraryContent>;
  /** 가져온 결과 저장 (고른 종류만) */
  onApply: (next: LibraryContent, parts: BundlePart[]) => Promise<void>;
  notify: (msg: string) => void;
  onClose: () => void;
}

const FILTERS = [{ name: tr('장비 라이브러리'), extensions: [BUNDLE_EXT] }];
const IMPORT_FILTERS = [{ name: tr('장비 라이브러리·템플릿·규격·커넥터·테이블 종류'), extensions: [BUNDLE_EXT, 'json', 'wdtable'] }];
const UNIT: Record<BundlePart, string> = { templates: tr('개'), specs: tr('종'), connectors: tr('개'), tableTypes: tr('개') };
const partLabel = (p: BundlePart) => `${PART_LABEL[p]}${p === 'tableTypes' && !APP.pro ? tr(' (Pro에서 사용)') : ''}`;

function fmtDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${todayISO(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 장비 라이브러리 묶음 (.wdlib): 내 장비 템플릿·규격·커넥터·3D 테이블 종류를 한 파일로 내보내기·가져오기 */
export default function LibraryBundleDialog({ load, onApply, notify, onClose }: Props) {
  const root = useModalKeys(onClose);
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [cur, setCur] = useState<LibraryContent | null>(null);
  // 내보내기
  const [outParts, setOutParts] = useState<Set<BundlePart>>(new Set());
  const [note, setNote] = useState('');
  const [noPurchase, setNoPurchase] = useState(false);
  // 가져오기
  const [file, setFile] = useState<{ name: string; bundle: LibraryBundle } | null>(null);
  const [inParts, setInParts] = useState<Set<BundlePart>>(new Set());
  const [overwrite, setOverwrite] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load().then((c) => {
      setCur(c);
      const n = contentCounts(c);
      setOutParts(new Set(BUNDLE_PARTS.filter((p) => n[p] > 0)));
    });
    // 창을 열 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = cur ? contentCounts(cur) : null;
  const toggle = (set: Set<BundlePart>, p: BundlePart) => {
    const n = new Set(set);
    if (n.has(p)) n.delete(p);
    else n.add(p);
    return n;
  };

  const doExport = async () => {
    if (!cur || !outParts.size) return;
    const text = bundleToFile(cur, outParts, { app: `${APP.name} ${APP.version}`, note: note.trim(), noPurchase });
    const saved = await saveTextFile(tr('장비라이브러리-{0}.{1}', { 0: todayISO(), 1: BUNDLE_EXT }), text, FILTERS);
    if (saved) {
      notify(tr('장비 라이브러리를 내보냈습니다 ({0})', { 0: [...outParts].map((p) => `${PART_LABEL[p]} ${counts![p]}${UNIT[p]}`).join(', ') }));
      onClose();
    }
  };

  const pick = async () => {
    setErr('');
    const f = await openTextFile(tr('장비 라이브러리 가져오기'), IMPORT_FILTERS, `.${BUNDLE_EXT},.json,.wdtable`);
    if (!f) return;
    try {
      const bundle = parseBundle(f.content);
      setFile({ name: f.name, bundle });
      if (cur) {
        const pv = previewBundle(cur, bundle);
        setInParts(new Set(BUNDLE_PARTS.filter((p) => pv[p].added.length + pv[p].changed.length > 0)));
      }
    } catch (e) {
      setFile(null);
      setErr((e as Error).message);
    }
  };

  const pv = file && cur ? previewBundle(cur, file.bundle) : null;
  const anyChanged = !!pv && [...inParts].some((p) => (p === 'specs' ? (pv.specs.conflicts ?? 0) > 0 : pv[p].changed.length > 0));

  const doImport = async () => {
    if (!file || !cur || !inParts.size) return;
    setBusy(true);
    try {
      const parts = [...inParts];
      const r = applyBundle(cur, file.bundle, parts, overwrite);
      await onApply(r.next, parts);
      const msg = parts
        .map((p) => {
          const c = r.counts[p];
          const bits = [c.added && tr('추가 {0}', { 0: c.added }), c.replaced && (p === 'specs' ? tr('새 버전 {0}', { 0: c.replaced }) : tr('덮어씀 {0}', { 0: c.replaced }))].filter(Boolean);
          return bits.length ? `${PART_LABEL[p]} ${bits.join('·')}` : '';
        })
        .filter(Boolean)
        .join(', ');
      notify(msg ? tr('장비 라이브러리를 가져왔습니다: {0}', { 0: msg }) : tr('가져올 새 내용이 없었습니다'));
      onClose();
    } catch (e) {
      setErr(tr('가져오기 실패: {0}', { 0: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  const row = (p: BundlePart, v: PartPreview) => {
    const total = v.added.length + v.changed.length + v.same;
    if (!total) return null;
    const names = [...v.added.map((n) => `+ ${n}`), ...v.changed.map((n) => `~ ${n}`)];
    return (
      <div key={p} className="bdl__row">
        <label className="check">
          <input type="checkbox" checked={inParts.has(p)} disabled={!v.added.length && !v.changed.length} onChange={() => setInParts((s) => toggle(s, p))} />
          <b>{partLabel(p)}</b>
        </label>
        <span className="bdl__counts">
          {v.added.length > 0 && <span className="chip chip--on">{tr('추가 {0}', { 0: v.added.length })}</span>}
          {v.changed.length > 0 && <span className="chip chip--warn">{p === 'specs' && !v.conflicts ? tr('새 버전') : tr('변경')} {v.changed.length}</span>}
          {v.same > 0 && <span className="chip">{tr('같음 {0}', { 0: v.same })}</span>}
        </span>
        {names.length > 0 && (
          <details className="bdl__names">
            <summary>{tr('목록 보기')}</summary>
            <ul>{names.slice(0, 50).map((n) => <li key={n}>{n}</li>)}{names.length > 50 && <li className="muted">{tr('… 외 {0}개', { 0: names.length - 50 })}</li>}</ul>
          </details>
        )}
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal bdl" role="dialog" aria-modal="true" aria-label={tr('장비 라이브러리 묶음')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('장비 라이브러리 묶음 (.{0})', { 0: BUNDLE_EXT })}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        <nav className="settings__tabs" role="tablist">
          <button role="tab" className={tab === 'export' ? 'is-on' : ''} onClick={() => setTab('export')}>{tr('내보내기')}</button>
          <button role="tab" className={tab === 'import' ? 'is-on' : ''} onClick={() => setTab('import')}>{tr('가져오기')}</button>
        </nav>

        {tab === 'export' && (
          <section className="bdl__body">
            <p className="muted">{tr('이 PC의 장비 라이브러리를 파일 하나로 묶습니다. 다른 PC에서 "가져오기"로 넣으면 같은 장비 목록을 쓸 수 있습니다.')}</p>
            {!counts ? (
              <p className="muted">{tr('불러오는 중…')}</p>
            ) : (
              BUNDLE_PARTS.map((p) => (
                <label key={p} className="check bdl__row">
                  <input type="checkbox" checked={outParts.has(p)} disabled={!counts[p]} onChange={() => setOutParts((s) => toggle(s, p))} />
                  <b>{partLabel(p)}</b>
                  <span className="muted">{counts[p]}{UNIT[p]}{p === 'specs' && cur ? tr(' (버전 {0}개)', { 0: cur.specs.length }) : ''}</span>
                </label>
              ))
            )}
            {outParts.has('specs') && (
              <label className="check bdl__row">
                <input type="checkbox" checked={noPurchase} onChange={(e) => setNoPurchase(e.target.checked)} />{tr('구매 정보(공급사·단가) 빼고 내보내기')}{' '}<span className="muted">{tr('— 외부 업체에 줄 때')}</span>
              </label>
            )}
            <label className="field">
              <span>{tr('메모 (가져오는 쪽에 보임)')}</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('예: 제주 본사 표준 장비 v3 (2026-11 리더 기종 추가)')} />
            </label>
            <div className="bdl__actions">
              <span className="muted">{tr('면 사진·실물 사진도 같이 들어갑니다.')}</span>
              <button className="btn btn--primary" disabled={!outParts.size} onClick={doExport}>{tr('내보내기 (.{0})', { 0: BUNDLE_EXT })}</button>
            </div>
          </section>
        )}

        {tab === 'import' && (
          <section className="bdl__body">
            <p className="muted">{tr('.{0} 파일을 고르면 무엇이 추가·변경되는지 먼저 보여 줍니다. 예전 템플릿·규격·커넥터·테이블 종류 파일도 가져올 수 있습니다.', { 0: BUNDLE_EXT })}</p>
            <div className="bdl__actions">
              <span className="muted">{file ? file.name : tr('아직 고른 파일 없음')}</span>
              <button className="btn" onClick={pick}>{tr('파일 고르기…')}</button>
            </div>
            {err && <p className="warn-text">{err}</p>}
            {file && pv && (
              <>
                {(file.bundle.info.app || file.bundle.info.note) && (
                  <div className="bdl__info">
                    {file.bundle.info.app && <span>{tr('만든 곳: {0}{1}', { 0: file.bundle.info.app, 1: file.bundle.info.createdAt ? ` · ${fmtDate(file.bundle.info.createdAt)}` : '' })}</span>}
                    {file.bundle.info.note && <span>{tr('메모: {0}', { 0: file.bundle.info.note })}</span>}
                  </div>
                )}
                {BUNDLE_PARTS.every((p) => !pv[p].added.length && !pv[p].changed.length && !pv[p].same) && <p className="muted">{tr('파일에 가져올 장비 라이브러리 내용이 없습니다.')}</p>}
                {BUNDLE_PARTS.map((p) => row(p, pv[p]))}
                {anyChanged && (
                  <div className="bdl__mode">
                    <span>{tr('바뀐 항목:')}</span>
                    <label className="check"><input type="radio" name="bdl-mode" checked={overwrite} onChange={() => setOverwrite(true)} />{' '}{tr('가져온 것으로 덮어쓰기')}</label>
                    <label className="check"><input type="radio" name="bdl-mode" checked={!overwrite} onChange={() => setOverwrite(false)} />{' '}{tr('지금 것 유지 (새 항목만 추가)')}</label>
                  </div>
                )}
                {inParts.has('specs') && pv.specs.changed.length > 0 && <p className="muted">{tr('규격은 버전으로 쌓이므로 새 버전이 추가되고 지금 버전도 남습니다. 도면의 장비는 "규격 갱신"으로 따로 적용합니다.')}</p>}
                <div className="bdl__actions">
                  <span className="muted">{inParts.size ? tr('{0} 가져오기', { 0: [...inParts].map((p) => PART_LABEL[p]).join(', ') }) : tr('가져올 종류를 고르세요')}</span>
                  <button className="btn btn--primary" disabled={!inParts.size || busy} onClick={doImport}>{tr('가져오기')}</button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
