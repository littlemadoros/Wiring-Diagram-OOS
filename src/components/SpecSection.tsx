/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState } from 'react';
import { SPEC_FIELD_LABEL } from '../lib/specs';
import type { DeviceNode, DeviceSpec } from '../types';
import { tr } from '../i18n';

interface Props {
  node: DeviceNode;
  /** 장비가 가리키는 버전 (도면 사본 또는 라이브러리) */
  linked?: DeviceSpec;
  /** 라이브러리의 최신 버전 */
  latest?: DeviceSpec;
  /** 이 PC 규격 라이브러리에 있는지 */
  inLibrary: boolean;
  /** 도면 안에서 같은 규격을 쓰는 장비 수 */
  sameCount: number;
  onRegister: (meta: { title: string; maker: string }) => void;
  onPublish: () => void;
  onApply: () => void;
  onUnlink: () => void;
  onOpenLibrary: () => void;
}

/** 장비 속성 창의 "규격" 칸 */
export default function SpecSection({ node, linked, latest, inLibrary, sameCount, onRegister, onPublish, onApply, onUnlink, onOpenLibrary }: Props) {
  const link = node.data.spec;
  const [form, setForm] = useState<{ title: string; maker: string } | null>(null);

  if (!link) {
    return (
      <div className="spec-box spec-box--none">
        {!form ? (
          <div className="spec-box__row">
            <span className="muted">{tr('규격 없음')}</span>
            <button
              className="btn btn--sm"
              onClick={() => setForm({ title: [node.data.model, node.data.name].filter(Boolean).join(' '), maker: '' })}
              title={tr('이 장비의 기종 공통 항목(모델·포트·핀맵·전원·접지·랙 U·사진)을 규격으로 등록하고 이 장비를 연결')}
            >{tr('◆ 규격으로 등록…')}</button>
          </div>
        ) : (
          <div className="spec-box__form">
            <label className="field"><span>{tr('규격 이름')}</span><input autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label className="field"><span>{tr('제조사')}</span><input value={form.maker} placeholder={tr('선택')} onChange={(e) => setForm({ ...form, maker: e.target.value })} /></label>
            <p className="hint">{tr('장비 이름·위치·자산번호·시리얼·IP·랙 위치는 장비마다 따로 두고, 나머지(모델·부품번호·포트·핀맵·전원·접지·랙 높이·사진)를 규격으로 저장합니다.')}</p>
            <div className="row">
              <button className="btn btn--sm" onClick={() => setForm(null)}>{tr('취소')}</button>
              <button className="btn btn--sm btn--primary" disabled={!form.title.trim()} onClick={() => { onRegister(form); setForm(null); }}>{tr('등록')}</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const outdated = !!latest && latest.ver > link.ver;
  const missing = !inLibrary;
  const over = link.overrides ?? [];
  return (
    <div className={`spec-box ${outdated ? 'spec-box--old' : ''}`}>
      <div className="spec-box__row">
        <b className="spec-box__title" title={linked?.note}>◆ {linked?.title ?? latest?.title ?? tr('(규격 정보 없음)')}</b>
        <span className="spec-box__ver">v{link.ver}</span>
      </div>
      {linked?.maker && <small className="muted">{linked.maker}</small>}
      {outdated && <p className="spec-box__msg">{tr('규격이 v{0}로 갱신되었습니다.', { 0: latest!.ver })}</p>}
      {missing && <p className="spec-box__msg spec-box__msg--muted">{tr('이 PC의 규격 라이브러리에 없습니다 (도면에 사본이 있음). 규격 창에서 라이브러리에 추가할 수 있습니다.')}</p>}
      {over.length > 0 && (
        <p className="spec-box__over">{tr('이 장비에서 고친 항목:')}{' '}{over.map((f) => <span key={f} className="chip">{SPEC_FIELD_LABEL[f]}</span>)}
        </p>
      )}
      <div className="spec-box__btns">
        {(outdated || over.length > 0) && (
          <button className="btn btn--sm btn--primary" onClick={onApply} title={tr('바뀌는 항목과 끊기는 케이블을 미리 보고 적용')}>
            {outdated ? tr('v{0}로 갱신…', { 0: latest!.ver }) : tr('규격대로 되돌리기…')}
          </button>
        )}
        <button
          className="btn btn--sm"
          onClick={onPublish}
          title={tr('이 장비의 지금 내용으로 규격 새 버전(v{0})을 만듭니다. 같은 규격의 다른 장비는 "갱신 가능"으로 표시됩니다.', { 0: (latest?.ver ?? link.ver) + 1 })}
        >{tr('이 장비로 규격 갱신')}</button>
        <button className="btn btn--sm btn--ghost" onClick={onOpenLibrary}>{tr('규격 목록')}</button>
        <button className="btn btn--sm btn--ghost" onClick={onUnlink} title={tr('규격 연결만 끊음 (장비 내용은 그대로)')}>{tr('연결 끊기')}</button>
      </div>
      {sameCount > 1 && <small className="muted">{tr('이 도면에서 같은 규격 장비 {0}대', { 0: sameCount })}</small>}
    </div>
  );
}
