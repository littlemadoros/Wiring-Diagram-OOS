/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { CATEGORY_ORDER, USER_CATEGORY, type DeviceTemplate } from '../templates';
import { tr } from '../i18n';

export const DND_MIME = 'application/x-wiring-template';

interface Props {
  templates: DeviceTemplate[];
  /** 라이브러리 묶음(.wdlib) 내보내기·가져오기 */
  onLibrary: () => void;
  /** 장비 라이브러리 관리 창 */
  onManage: () => void;
  onDeleteUser: (key: string) => void;
  /** 장비 등록 창 열기 */
  onRegister: () => void;
  /** 내 장비 고치기 */
  onEditUser: (key: string) => void;
  /** 묶음 순서 (환경설정) */
  categories?: string[];
  /** 환경설정 → 장비 목록 열기 */
  onSettings?: () => void;
}

export default function Palette({ templates, onLibrary, onManage, onDeleteUser, onRegister, onEditUser, categories, onSettings }: Props) {
  return (
    <aside className="palette">
      <div className="palette__head">
        <h2 className="panel-title">{tr('장비')}</h2>
        <div className="palette__actions">
          <button className="btn btn--sm btn--primary" onClick={onRegister} title={tr('새 장비 등록: 이름·분류·포트를 적어 장비 라이브러리에 추가')}>{tr('+ 등록')}</button>
          <button className="btn btn--sm" onClick={onManage} title={tr('장비 라이브러리: 기종 코드·분류·구매·단종 관리, CSV')}>{tr('라이브러리')}</button>
          <button className="btn btn--sm" onClick={onLibrary} title={tr('장비 라이브러리 묶음(.wdlib) 내보내기·가져오기')}>{tr('묶음')}</button>
          {onSettings && <button className="btn btn--sm btn--ghost" onClick={onSettings} title={tr('환경설정 → 장비 목록: 팔레트에 장비 넣기·빼기, 묶음 순서')}>{tr('목록 편집')}</button>}
        </div>
      </div>
      <p className="hint">{tr('캔버스로 끌어다 놓으세요')}</p>
      {(categories ?? CATEGORY_ORDER).map((cat) => {
        const items = templates.filter((t) => t.category === cat);
        if (cat === USER_CATEGORY && items.length === 0) {
          return (
            <section key={cat} className="palette__group">
              <h3>{tr(cat)}</h3>
              <p className="palette__empty">{tr('"+ 등록"으로 새 장비를 만들거나, 도면의 장비를 선택하고 "라이브러리에 저장"을 누르면 그 분류 묶음에 추가됩니다.')}</p>
            </section>
          );
        }
        if (items.length === 0) return null;
        return (
          <section key={cat} className="palette__group">
            <h3>{tr(cat)}</h3>
            {items.map((t) => (
              <div
                key={t.key}
                className="palette__item"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DND_MIME, t.key);
                  e.dataTransfer.effectAllowed = 'move';
                }}
              >
                <span className={`palette__icon ${t.user ? 'is-user' : ''}`}>{t.icon}</span>
                <span className="palette__text">
                  <b>{t.label ?? t.defaults.name}</b>
                  <small>{tr('{0}포트 · {1}{2}{3}', { 0: t.defaults.ports.length, 1: t.defaults.model, 2: t.user && t.defaults.category && t.defaults.category !== USER_CATEGORY ? ` · ${t.defaults.category}` : '', 3: t.badge ? ` · ${t.badge}` : '' })}</small>
                </span>
                {t.user && (
                  <>
                    <button className="icon-btn palette__edit" title={tr('고치기 (이름·분류·포트) — 포트가 바뀌면 새 버전')} onClick={() => onEditUser(t.key)}>✎</button>
                    <button className="icon-btn palette__del" title={tr('장비 라이브러리에서 지우기')} onClick={() => onDeleteUser(t.key)}>×</button>
                  </>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </aside>
  );
}
