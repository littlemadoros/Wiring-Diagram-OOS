/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 맨 위 줄: 도면 제목·파일 상태, 보기 탭(배선도·랙·3D), 도구 단추
 */
import { APP } from '../about';
import BackgroundMenu from '../background/BackgroundMenu';
import { isDesktop } from '../lib/fileio';
import NoteMenu from '../notes/NoteMenu';
import type { NoteKind, PageBackground } from '../types';
import type { ViewMode } from './editorState';
import { tr } from '../i18n';

export interface ToolbarProps {
  title: string;
  onTitle: (t: string) => void;
  fileName: string | null;
  filePath: string | null;
  libVer: number | null;
  dirty: boolean;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  rackCount: number;
  sceneCount: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNew: () => void;
  onLibrary: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onVersions: () => void;
  onAutoLayout: () => void;
  onAddZone: () => void;
  onAddNote: (kind: NoteKind, symbol?: string) => void;
  bg: PageBackground | undefined;
  pageName: string;
  onPickBg: () => void;
  onBgChange: (patch: Partial<PageBackground>) => void;
  onFitBg: () => void;
  onActualBg: () => void;
  onRemoveBg: () => void;
  onScaleBg: () => void;
  onClearScaleBg: () => void;
  onEstimate: (slackM: number, overwrite: boolean) => void;
  onConnectors: () => void;
  onSpecs: () => void;
  specOutdated: number;
  onSettings: () => void;
  onSample: () => void;
  onPng: () => void;
  onSvg: () => void;
  onDxf: () => void;
  onPdf: () => void;
  paper: string;
}

export default function Toolbar(p: ToolbarProps) {
  const { view } = p;
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand__mark" title={tr('{0} v{1} · 제작 {2} · 기획 {3} · 문의 {4}', { 0: APP.name, 1: APP.version, 2: APP.company, 3: APP.planner, 4: APP.contact })}>⌁</span>
        <input className="title-input" value={p.title} onChange={(e) => p.onTitle(e.target.value)} aria-label={tr('도면 제목')} />
        <span className="file-chip" title={p.filePath ?? (p.libVer ? tr('도면 보관함에 저장됨') : tr('아직 저장하지 않았습니다'))}>
          {p.fileName ?? (p.libVer ? tr('보관함 v{0}', { 0: p.libVer }) : tr('저장 안 됨'))}
          {p.dirty && <i className="dirty-dot" aria-label={tr('변경됨')} />}
        </span>
      </div>
      <div className="viewtabs" role="tablist">
        <button role="tab" aria-selected={view === 'diagram'} className={view === 'diagram' ? 'is-on' : ''} onClick={() => p.onView('diagram')} title="Ctrl+1">{tr('배선도')}</button>
        <button role="tab" aria-selected={view === 'rack'} className={view === 'rack' ? 'is-on' : ''} onClick={() => p.onView('rack')} title="Ctrl+2">{tr('랙 구성도{0}', { 0: p.rackCount ? ` ${p.rackCount}` : '' })}
        </button>
        {p.sceneCount > 0 && (
          <span className="viewtabs__pro" title={tr('이 도면에는 3D 설치도가 들어 있습니다. 장비 배선도 Pro에서 볼 수 있고, 일반판에서 저장해도 그대로 남습니다.')}>{tr('3D 설치도 {0} · Pro', { 0: p.sceneCount })}</span>
        )}
      </div>
      <nav className="toolbar">
        <button className="btn" onClick={p.onNew} title="Ctrl+N">{tr('새 도면')}</button>
        {isDesktop ? (
          <button className="btn" onClick={p.onLibrary} title={tr('저장한 도면 목록 (Ctrl+O)')}>{tr('보관함')}</button>
        ) : (
          <button className="btn" onClick={p.onOpen} title="Ctrl+O">{tr('열기')}</button>
        )}
        <button className="btn" onClick={p.onSave} title={isDesktop ? tr('보관함에 새 버전으로 저장 (Ctrl+S)') : 'Ctrl+S'}>{tr('저장')}</button>
        {isDesktop && (
          <button className="btn" onClick={p.onVersions} title={tr('버전 기록·비교·되돌리기 (Ctrl+H)')}>{tr('버전{0}', { 0: p.libVer ? ` v${p.libVer}` : '' })}
          </button>
        )}
        {isDesktop && <button className="btn" onClick={p.onSaveAs} title={tr('다른 PC로 보낼 .wdg 파일로 내보내기 (Ctrl+Shift+S)')}>{tr('파일로')}</button>}
        <span className="sep" />
        <button className="btn btn--icon" onClick={p.onUndo} disabled={!p.canUndo} title={tr('실행 취소 (Ctrl+Z)')} aria-label={tr('실행 취소')}>↶</button>
        <button className="btn btn--icon" onClick={p.onRedo} disabled={!p.canRedo} title={tr('다시 실행 (Ctrl+Y)')} aria-label={tr('다시 실행')}>↷</button>
        <button className="btn" onClick={p.onAutoLayout} disabled={view !== 'diagram'} title={tr('신호 흐름대로 장비 자동 배치 (Ctrl+Shift+L)')}>{tr('자동 정렬')}</button>
        <button className="btn" onClick={p.onAddZone} disabled={view !== 'diagram'} title={tr('장비를 묶는 구역 상자 추가 (예: 메인 캐비닛, 로직 박스)')}>{tr('구역')}</button>
        <NoteMenu disabled={view !== 'diagram'} onAdd={p.onAddNote} />
        <BackgroundMenu
          disabled={view !== 'diagram'}
          bg={p.bg}
          pageName={p.pageName}
          onPick={p.onPickBg}
          onChange={p.onBgChange}
          onFit={p.onFitBg}
          onActual={p.onActualBg}
          onRemove={p.onRemoveBg}
          onScale={p.onScaleBg}
          onClearScale={p.onClearScaleBg}
          onEstimate={p.onEstimate}
        />
        <button className="btn" onClick={p.onConnectors} title={tr('커넥터 라이브러리: 커넥터 종류·부품번호·핀 배치를 등록해 포트에 적용')}>{tr('커넥터')}</button>
        <button className="btn" onClick={p.onSpecs} title={tr('장비 라이브러리: 기종 코드·분류·포트·구매·단종 관리, 갱신을 미리 보고 적용, CSV')}>{tr('라이브러리')}{p.specOutdated ? <span className="badge-dot" title={tr('규격이 갱신된 장비 {0}대', { 0: p.specOutdated })}>{p.specOutdated}</span> : null}
        </button>
        <button className="btn" onClick={p.onSettings} title={tr('환경설정 (Ctrl+,): 장비 목록 넣기·빼기, 새 도면·새 장비 기본값, 화면')} aria-label={tr('환경설정')}>⚙</button>
        <span className="sep" />
        {!isDesktop && <button className="btn" onClick={p.onSample}>{tr('샘플')}</button>}
        <button className="btn" onClick={p.onPng} title={tr('현재 페이지를 PNG 이미지로 저장')}>PNG</button>
        <button className="btn" onClick={p.onSvg} title={tr('현재 페이지를 벡터 SVG로 저장 (확대해도 선명, 글자 편집 가능)')}>SVG</button>
        <button className="btn" onClick={p.onDxf} title={tr('현재 페이지를 DXF로 저장 (AutoCAD·BricsCAD 등 CAD에서 열기, 레이어별)')}>DXF</button>
        <button className="btn btn--primary" onClick={p.onPdf} title={tr('PDF 출력 ({0} 가로, Ctrl+P)', { 0: p.paper })}>{tr('PDF 출력')}</button>
      </nav>
    </header>
  );
}
