/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useMemo, useState } from 'react';
import { desktop } from '../lib/fileio';
import { orderedCategories, type AppSettings } from '../lib/settings';
import { USER_CATEGORY, type DeviceTemplate } from '../templates';
import type { DeviceView, Paper } from '../types';
import { useModalKeys } from './useModalKeys';
import BackupPanel from './BackupPanel';
import { LANGS, tr, type Lang } from '../i18n';

export type SettingsTab = 'devices' | 'general' | 'tables' | 'backup' | 'info';
type Tab = SettingsTab;

interface Props {
  settings: AppSettings;
  /** 기본 장비 + 내 장비 + 규격 (숨긴 것 포함 전부) */
  templates: DeviceTemplate[];
  initialTab?: Tab;
  onChange: (s: AppSettings) => void;
  /** 언어 바꾸기 (저장 확인 후 화면을 다시 불러옴) */
  onLanguage?: (lang: Lang) => void;
  /** 백업에서 되살리기 (v1.31) */
  onRestoreBackup?: () => void;
  onRegister: () => void;
  onEditUser: (key: string) => void;
  onDeleteUser: (key: string) => void;
  /** 기본 장비·규격을 내 장비로 복사 (고쳐 쓰기용) */
  onCopyToUser: (t: DeviceTemplate) => void;
  onOpenSpecs: () => void;
  /** 장비 라이브러리 묶음(.wdlib) 창 */
  onOpenBundle?: () => void;
  onClose: () => void;
}

const isLib = (t: DeviceTemplate) => t.key.startsWith('spec:');
const kindOf = (t: DeviceTemplate) => (isLib(t) ? tr('라이브러리') : t.user ? tr('내 장비') : tr('기본'));

/** 환경설정: 장비 목록(보이기·빼기·순서·추가), 일반(새 도면·새 장비 기본값, 화면), 정보 */
export default function SettingsDialog({ settings: s, templates, initialTab = 'devices', onChange, onRegister, onEditUser, onDeleteUser, onCopyToUser, onOpenSpecs, onOpenBundle, onClose, onLanguage, onRestoreBackup }: Props) {
  const root = useModalKeys(onClose);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [info, setInfo] = useState<{ userData: string; version: string; platform: string } | null>(null);
  useEffect(() => {
    if (tab === 'info' && desktop && !info) desktop.appInfo().then(setInfo).catch(() => {});
  }, [tab, info]);

  const set = (patch: Partial<AppSettings>) => onChange({ ...s, ...patch });
  const cats = useMemo(() => orderedCategories(s, templates).filter((c) => templates.some((t) => t.category === c) || c === USER_CATEGORY), [s, templates]);
  const hidT = new Set(s.hiddenTemplates);
  const hidC = new Set(s.hiddenCategories);
  const isShown = (t: DeviceTemplate) => t.user || (!hidT.has(t.key) && !hidC.has(t.category));
  const toggleT = (key: string, show: boolean) => set({ hiddenTemplates: show ? s.hiddenTemplates.filter((k) => k !== key) : [...new Set([...s.hiddenTemplates, key])] });
  const toggleC = (c: string, show: boolean) => set({ hiddenCategories: show ? s.hiddenCategories.filter((k) => k !== c) : [...new Set([...s.hiddenCategories, c])] });
  const move = (c: string, d: -1 | 1) => {
    const order = [...cats];
    const i = order.indexOf(c);
    const j = i + d;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    set({ categoryOrder: order });
  };
  const ql = q.trim().toLowerCase();
  const rows = templates.filter(
    (t) =>
      (ql ? `${t.label ?? ''} ${t.defaults.name} ${t.defaults.model} ${t.category} ${t.defaults.partNo ?? ''}`.toLowerCase().includes(ql) : !cat || t.category === cat) &&
      (!onlyHidden || !isShown(t)),
  );
  const hiddenCount = templates.filter((t) => !isShown(t)).length;
  const setHiddenInList = (show: boolean) => {
    const keys = rows.filter((t) => !t.user).map((t) => t.key);
    set({ hiddenTemplates: show ? s.hiddenTemplates.filter((k) => !keys.includes(k)) : [...new Set([...s.hiddenTemplates, ...keys])] });
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal lib settings" role="dialog" aria-modal="true" aria-label={tr('환경설정')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('환경설정')}</h2>
          <nav className="settings__tabs" role="tablist">
            {([['devices', tr('장비 목록')], ['general', tr('일반')], ...(desktop?.backup ? [['backup', tr('백업')]] : []), ['info', tr('정보')]] as [Tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </nav>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>

        {tab === 'devices' && (
          <div className="settings__devices">
            <aside className="settings__cats">
              <div className="settings__cats-head">
                <span>{tr('묶음')}</span>
                <small className="muted">{tr('순서 · 보이기')}</small>
              </div>
              <button className={`settings__cat ${cat === null && !ql ? 'is-sel' : ''}`} onClick={() => { setCat(null); setQ(''); }}>
                <span>{tr('전체')}</span><small>{templates.length - hiddenCount}/{templates.length}</small>
              </button>
              {cats.map((c, i) => {
                const list = templates.filter((t) => t.category === c);
                const shown = list.filter(isShown).length;
                const fixed = c === USER_CATEGORY;
                return (
                  <div key={c} className={`settings__cat ${cat === c && !ql ? 'is-sel' : ''} ${hidC.has(c) ? 'is-off' : ''}`}>
                    {fixed ? <span className="settings__lock" title={tr('내 장비는 늘 보입니다 (지우기만 가능)')}>●</span> : (
                      <input type="checkbox" checked={!hidC.has(c)} onChange={(e) => toggleC(c, e.target.checked)} aria-label={tr('{0} 묶음 보이기', { 0: c })} title={tr('묶음 통째로 팔레트에 보이기/빼기')} />
                    )}
                    <button className="settings__cat-name" onClick={() => { setCat(c); setQ(''); }}>{tr(c)}</button>
                    <small>{shown}/{list.length}</small>
                    <span className="settings__order">
                      <button className="icon-btn" disabled={i === 0} onClick={() => move(c, -1)} title={tr('위로')} aria-label={tr('{0} 위로', { 0: c })}>↑</button>
                      <button className="icon-btn" disabled={i === cats.length - 1} onClick={() => move(c, 1)} title={tr('아래로')} aria-label={tr('{0} 아래로', { 0: c })}>↓</button>
                    </span>
                  </div>
                );
              })}
              <button className="btn btn--sm btn--ghost settings__reset" onClick={() => set({ hiddenTemplates: [], hiddenCategories: [], categoryOrder: [] })} title={tr('숨긴 장비·묶음을 모두 보이고 순서를 처음대로')}>{tr('기본 목록으로 되돌리기')}</button>
            </aside>
            <section className="settings__list">
              <div className="settings__bar">
                <input className="lib__search" placeholder={tr('장비 이름·모델·부품번호 검색')} value={q} onChange={(e) => setQ(e.target.value)} />
                <label className="check"><input type="checkbox" checked={onlyHidden} onChange={(e) => setOnlyHidden(e.target.checked)} />{' '}{tr('뺀 것만 ({0})', { 0: hiddenCount })}</label>
                <span style={{ flex: 1 }} />
                <button className="btn btn--sm" onClick={() => setHiddenInList(true)} title={tr('아래 목록을 모두 팔레트에 넣기')}>{tr('모두 넣기')}</button>
                <button className="btn btn--sm" onClick={() => setHiddenInList(false)} title={tr('아래 목록을 모두 팔레트에서 빼기 (내 장비 제외)')}>{tr('모두 빼기')}</button>
                {onOpenBundle && <button className="btn btn--sm" onClick={onOpenBundle} title={tr('내 장비·규격·커넥터·3D 테이블 종류를 파일 하나(.wdlib)로 내보내기·가져오기')}>{tr('라이브러리 묶음…')}</button>}
                <button className="btn btn--sm btn--primary" onClick={onRegister}>{tr('+ 새 장비 등록')}</button>
              </div>
              <table className="lib__table settings__table">
                <thead><tr><th style={{ width: 52 }}>{tr('팔레트')}</th><th>{tr('장비')}</th><th>{tr('모델')}</th><th>{tr('포트')}</th><th>{tr('묶음')}</th><th>{tr('종류')}</th><th /></tr></thead>
                <tbody>
                  {rows.map((t) => {
                    const shown = isShown(t);
                    const byCat = hidC.has(t.category);
                    return (
                      <tr key={t.key} className={shown ? '' : 'is-off'} data-key={t.key}>
                        <td>
                          {t.user ? <span className="settings__lock" title={tr('내 장비는 늘 보입니다 (지우기만 가능)')}>●</span> : (
                            <input type="checkbox" checked={!hidT.has(t.key)} disabled={byCat} onChange={(e) => toggleT(t.key, e.target.checked)} aria-label={tr('{0} 팔레트에 넣기', { 0: t.label ?? t.defaults.name })} title={byCat ? tr('묶음을 뺀 상태입니다. 왼쪽에서 묶음을 켜세요') : tr('팔레트에 넣기/빼기')} />
                          )}
                        </td>
                        <td><span className="settings__icon">{t.icon}</span><b>{t.label ?? t.defaults.name}</b></td>
                        <td className="muted">{t.defaults.model}</td>
                        <td>{t.defaults.ports.length}</td>
                        <td className="nowrap">{tr(t.category)}</td>
                        <td><span className={`settings__kind settings__kind--${isLib(t) ? 'spec' : t.user ? 'user' : 'base'}`}>{kindOf(t)}</span></td>
                        <td className="nowrap settings__acts">
                          {t.user ? (
                            <>
                              <button className="btn btn--sm" onClick={() => onEditUser(t.key)}>{tr('고치기')}</button>
                              <button className="btn btn--sm btn--danger-ghost" onClick={() => onDeleteUser(t.key)}>{tr('지우기')}</button>
                              {isLib(t) && <button className="btn btn--sm btn--ghost" onClick={onOpenSpecs}>{tr('라이브러리 창')}</button>}
                            </>
                          ) : (
                            <>
                              <button className="btn btn--sm" onClick={() => onCopyToUser(t)} title={tr('복사해서 장비 라이브러리에 새 기종으로 (이름·포트를 고쳐 쓸 때)')}>{tr('라이브러리로 복사')}</button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && <tr><td colSpan={7} className="muted">{tr('해당 장비가 없습니다.')}</td></tr>}
                </tbody>
              </table>
              <p className="hint">{tr('빼도 지워지지 않습니다. 팔레트와 장비 빠른 추가(Ctrl+K)에서만 안 보이고, 이미 도면에 놓은 장비는 그대로입니다. 내 장비는 늘 보이며 "지우기"로만 뺍니다.')}</p>
            </section>
          </div>
        )}

        {tab === 'general' && (
          <div className="settings__general">
            <section>
              <h3>{tr('새 도면 기본값')}</h3>
              <div className="field-grid">
                <label className="field"><span>{tr('작성자')}</span><input value={s.defaultAuthor} onChange={(e) => set({ defaultAuthor: e.target.value })} placeholder={tr('PDF 표제란 작성자')} /></label>
                <label className="field"><span>{tr('현장')}</span><input value={s.defaultSite} onChange={(e) => set({ defaultSite: e.target.value })} placeholder={tr('예: 제주 ○○ 카지노')} /></label>
                <label className="field">
                  <span>{tr('PDF 용지')}</span>
                  <select value={s.defaultPaper} onChange={(e) => set({ defaultPaper: e.target.value as Paper })}>
                    <option value="A3">{tr('A3 가로')}</option>
                    <option value="A4">{tr('A4 가로')}</option>
                  </select>
                </label>
              </div>
              <p className="hint">{tr('"새 도면"을 만들 때 도면 정보에 들어갑니다. 열려 있는 도면은 바뀌지 않습니다.')}</p>
            </section>
            <section>
              <h3>{tr('새 장비')}</h3>
              <label className="field">
                <span>{tr('놓을 때 표시 크기')}</span>
                <select value={s.newDeviceView} onChange={(e) => set({ newDeviceView: e.target.value as DeviceView })}>
                  <option value="full">{tr('전체 (모든 포트)')}</option>
                  <option value="compact">{tr('간단 (쓰는 포트만)')}</option>
                  <option value="icon">{tr('아이콘 (평면도 배치용)')}</option>
                </select>
              </label>
            </section>
            <section>
              <h3>{tr('화면')}</h3>
              <label className="field">
                <span>{tr('언어')} · Language</span>
                <select aria-label="Language" value={s.language} onChange={(e) => onLanguage?.(e.target.value as Lang)}>
                  {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                </select>
              </label>
              <label className="check"><input type="checkbox" checked={s.snapToGrid} onChange={(e) => set({ snapToGrid: e.target.checked })} />{' '}{tr('격자에 맞추기 (10 단위로 옮김)')}</label>
              <label className="check"><input type="checkbox" checked={s.showMinimap} onChange={(e) => set({ showMinimap: e.target.checked })} />{' '}{tr('미니맵 보이기')}</label>
              <label className="field">
                <span>{tr('테마')}</span>
                <select value={s.theme} onChange={(e) => set({ theme: e.target.value as AppSettings['theme'] })}>
                  <option value="system">{tr('시스템 설정 따름')}</option>
                  <option value="light">{tr('밝게')}</option>
                  <option value="dark">{tr('어둡게')}</option>
                </select>
              </label>
            </section>
          </div>
        )}

        {tab === 'backup' && <BackupPanel config={s.autoBackup} onChange={(autoBackup) => set({ autoBackup })} onRestore={() => onRestoreBackup?.()} />}

        {tab === 'info' && (
          <div className="settings__general">
            <section>
              <h3>{tr('저장 위치')}</h3>
              {desktop ? (
                <>
                  <p className="muted">{tr('설정·내 장비·규격·커넥터·도면 보관함은 이 PC에만 저장됩니다.')}</p>
                  <code className="settings__path">{info?.userData ?? '…'}</code>
                  <ul className="settings__files">
                    <li><code>settings.json</code>{' '}{tr('환경설정')}</li>
                    <li><code>templates.json</code>{' '}{tr('내 장비')}</li>
                    <li><code>specs.json</code>{' '}{tr('장비 규격')}</li>
                    <li><code>connectors.json</code>{' '}{tr('커넥터 라이브러리')}</li>
                    <li><code>library.db</code>{' '}{tr('도면 보관함 (SQLite)')}</li>
                  </ul>
                  <button className="btn btn--sm" onClick={() => desktop!.openDataFolder()}>{tr('폴더 열기')}</button>
                </>
              ) : (
                <p className="muted">{tr('브라우저 미리보기에서는 이 브라우저에만 저장됩니다.')}</p>
              )}
            </section>
            <section>
              <h3>{tr('다른 PC로 옮기기')}</h3>
              <p className="muted">{tr('내 장비는 팔레트 "내보내기", 규격·커넥터는 각 창의 "내보내기", 도면은 "파일로 내보내기"로 옮깁니다.')}</p>
            </section>
            <section>
              <h3>{tr('설정 초기화')}</h3>
              <button className="btn btn--sm btn--danger-ghost" onClick={() => confirm(tr('환경설정을 처음 상태로 되돌릴까요? (내 장비·규격·도면은 그대로)')) && onChange({ ...s, hiddenTemplates: [], hiddenCategories: [], categoryOrder: [], newDeviceView: 'full', defaultAuthor: '', defaultSite: '', defaultPaper: 'A3', snapToGrid: true, showMinimap: true, theme: 'system', low3d: false, hiddenTables: [] })}>{tr('환경설정 초기화')}</button>
            </section>
          </div>
        )}
        <footer className="pe__foot">
          <span className="muted">{tr('바꾼 내용은 바로 저장됩니다.')}</span>
          <span style={{ flex: 1 }} />
          <button className="btn btn--primary" onClick={onClose}>{tr('닫기')}</button>
        </footer>
      </div>
    </div>
  );
}
