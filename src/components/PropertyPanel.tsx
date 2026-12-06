/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { disciplinesOf, statusLabel, type Project } from '../lib/project';
import { useState, type ReactNode } from 'react';
import { APP } from '../about';
import { desktop } from '../lib/fileio';
import logoLight from '../assets/logo.png';
import logoDark from '../assets/logo-dark.png';
import { cableMismatch, formatLength } from '../lib/graph';
import { heightOf } from '../lib/racks';
import { pickPanelImage } from '../lib/panel';
import CommitNumber from './CommitNumber';
import PanelEditor from './PanelEditor';
import { CableElecSection, GroundSection, HarnessSection, PortDetail, TerminalSection } from './ElectricalForms';
import { CONNECTORS, SIGNAL_DEFS, signalColor, signalDef } from '../signals';
import type { CableData, CableEdge, DeviceData, DeviceNode, DiagramMeta, Page, Paper, Port, Rack, Zone } from '../types';
import { tr } from '../i18n';

interface Props {
  /** 어두운 화면 (로고 색) */
  dark?: boolean;
  /** 장비 속성 창의 규격 칸 (App에서 만듦) */
  specSlot?: ReactNode;
  node?: DeviceNode;
  edge?: CableEdge;
  selection: { nodes: number; edges: number };
  nodes: DeviceNode[];
  meta: DiagramMeta;
  racks: Rack[];
  pages: Page[];
  allowMismatch: boolean;
  /** 선택한 장비를 다른 페이지로 */
  onMovePage: (pageId: string) => void;
  onRenumberPatch: () => void;
  /** 랙 배치 변경 (rackId null = 빼기, uStart null = 빈 자리 자동) */
  onPlace: (nodeId: string, rackId: string | null, uStart: number | null, heightU: number) => void;
  onSwap: () => void;
  onMetaChange: (patch: Partial<DiagramMeta>) => void;
  /** 리비전 기록·발행 창 */
  onRevisions?: () => void;
  /** 프로젝트 (데스크톱, v1.27) */
  projectSlot?: ProjectSlot;
  zone?: Zone;
  onZoneChange: (id: string, patch: Partial<Zone>) => void;
  onZoneDelete: (id: string) => void;
  onNodeChange: (id: string, patch: Partial<DeviceData>) => void;
  onEdgeChange: (id: string, patch: Partial<CableData>) => void;
  onSaveTemplate: (node: DeviceNode) => void;
  /** 이 장비 내용으로 장비 등록 창 열기 */
  onRegisterFrom?: (node: DeviceNode) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const ZONE_COLORS = [
  { c: '#0f766e', n: tr('청록') }, { c: '#2563eb', n: tr('파랑') }, { c: '#7c3aed', n: tr('보라') }, { c: '#b45309', n: tr('주황') },
  { c: '#b91c1c', n: tr('빨강') }, { c: '#4d7c0f', n: tr('초록') }, { c: '#475569', n: tr('회색') },
];

export default function PropertyPanel(p: Props) {
  const { node, edge, selection } = p;
  if (p.zone && selection.nodes + selection.edges === 0) {
    const z = p.zone;
    return (
      <aside className="props">
        <h2 className="panel-title">{tr('구역')}</h2>
        <label className="field"><span>{tr('이름')}</span><input value={z.label} onChange={(e) => p.onZoneChange(z.id, { label: e.target.value })} /></label>
        <div className="field">
          <span>{tr('색')}</span>
          <div className="swatches">
            {ZONE_COLORS.map((x) => (
              <button key={x.c} className={`swatch ${z.color === x.c ? 'is-on' : ''}`} style={{ background: x.c }} title={x.n} onClick={() => p.onZoneChange(z.id, { color: x.c })} />
            ))}
          </div>
        </div>
        <p className="hint">{tr('상자를 끌어 옮기고, 선택한 상태에서 모서리를 끌어 크기를 바꿉니다. 구역을 옮겨도 안의 장비는 따라 움직이지 않습니다.')}</p>
        <button className="btn btn--danger" onClick={() => p.onZoneDelete(z.id)}>{tr('구역 삭제')}</button>
      </aside>
    );
  }
  if (selection.nodes + selection.edges > 1) {
    return (
      <aside className="props">
        <h2 className="panel-title">{tr('여러 항목 선택')}</h2>
        <p className="multi">{tr('장비')}{' '}<b>{selection.nodes}</b>{tr('개, 케이블')}{' '}<b>{selection.edges}</b>{tr('개')}</p>
        {p.pages.length > 1 && selection.nodes > 0 && (
          <label className="field">
            <span>{tr('선택한 장비를 페이지로 이동')}</span>
            <select value="" onChange={(e) => e.target.value && p.onMovePage(e.target.value)}>
              <option value="">{tr('페이지 선택…')}</option>
              {p.pages.map((pg) => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
            </select>
          </label>
        )}
        <div className="btn-row">
          <button className="btn" onClick={p.onDuplicate} disabled={selection.nodes === 0}>{tr('복제 (Ctrl+D)')}</button>
          <button className="btn btn--danger-outline" onClick={p.onDelete}>{tr('삭제')}</button>
        </div>
        <ul className="tips">
          <li>{tr('Ctrl+C / Ctrl+V: 선택한 장비와 그 사이 케이블을 복사·붙여넣기')}</li>
          <li>{tr('드래그하면 선택한 장비가 함께 이동')}</li>
        </ul>
      </aside>
    );
  }
  if (node)
    return (
      <NodeForm
        node={node}
        racks={p.racks}
        pages={p.pages}
        onMovePage={p.onMovePage}
        onRenumberPatch={p.onRenumberPatch}
        onChange={(patch) => p.onNodeChange(node.id, patch)}
        onPlace={(rackId, uStart, h) => p.onPlace(node.id, rackId, uStart, h)}
        onSwap={p.onSwap}
        onSaveTemplate={() => p.onSaveTemplate(node)}
        onRegisterFrom={p.onRegisterFrom ? () => p.onRegisterFrom!(node) : undefined}
        onDelete={p.onDelete}
        specSlot={p.specSlot}
      />
    );
  if (edge) return <EdgeForm edge={edge} nodes={p.nodes} onChange={(patch) => p.onEdgeChange(edge.id, patch)} onDelete={p.onDelete} />;
  return <MetaForm meta={p.meta} onChange={p.onMetaChange} dark={p.dark} onRevisions={p.onRevisions} projectSlot={p.projectSlot} />;
}

export interface ProjectSlot {
  projects: Project[];
  project: Project | null;
  conflicts: { edgeId: string; cableNo: string; other: string }[];
  onAssign: (projectId: string | null, disc?: string, opts?: { force?: boolean }) => void;
  onFix: () => void;
  onManage: () => void;
}

/** 소속 프로젝트·분야·도면번호 자동, 프로젝트 안 케이블 번호 겹침 */
function ProjectFields({ meta, slot }: { meta: DiagramMeta; slot: ProjectSlot }) {
  const ref = meta.project;
  const { project, projects, conflicts } = slot;
  return (
    <div className="meta-proj">
      <label className="field">
          <span>{tr('프로젝트')}</span>
          <select aria-label={tr('프로젝트')} value={ref?.id ?? ''} onChange={(e) => slot.onAssign(e.target.value || null)}>
            <option value="">{tr('미분류')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
            ))}
            {ref && !projects.some((p) => p.id === ref.id) && <option value={ref.id}>{tr('{0} · {1} (보관함에 없음)', { 0: ref.code, 1: ref.name })}</option>}
          </select>
        </label>
      {ref && (
        <div className="meta-proj__row">
          <label className="field meta-proj__disc">
            <span>{tr('분야')}</span>
            <select aria-label={tr('분야')} value={ref.discipline ?? ''} onChange={(e) => slot.onAssign(ref.id, e.target.value)}>
              <option value="">{tr('없음')}</option>
              {disciplinesOf(project).map((d) => (
                <option key={d.key} value={d.key}>{d.key} {d.label}</option>
              ))}
            </select>
          </label>
          <button className="btn btn--sm" disabled={!project} onClick={() => slot.onAssign(ref.id, ref.discipline ?? '', { force: true })} title={tr('프로젝트 규칙으로 도면번호를 다시 매김 (분야 안 다음 일련번호)')}>{tr('도면번호 새로')}</button>
        </div>
      )}
      {ref && (ref.client || project) && <span className="muted meta-proj__info">{[ref.client && tr('발주 {0}', { 0: ref.client }), project && statusLabel(project.status)].filter(Boolean).join(' · ')}</span>}
      {conflicts.length > 0 && (
        <div className="meta-proj__warn" role="alert">
          <span>{tr('케이블 번호 {0}개가 다른 도면과 겹칩니다: {1} {2}', { 0: conflicts.length, 1: conflicts.slice(0, 3).map((c) => `${c.cableNo}(${c.other})`).join(', '), 2: conflicts.length > 3 ? ' …' : '' })}
          </span>
          <button className="btn btn--sm btn--primary" onClick={slot.onFix}>{tr('겹친 것만 새 번호로')}</button>
        </div>
      )}
      {!projects.length && !ref && (
        <p className="hint">{tr('도면을 공사 건별로 묶으려면')}{' '}<button className="linklike" onClick={slot.onManage}>{tr('도면 보관함')}</button>{tr('에서 프로젝트를 만드세요.')}</p>
      )}
    </div>
  );
}

function MetaForm({ meta, onChange, dark, onRevisions, projectSlot }: { meta: DiagramMeta; onChange: (p: Partial<DiagramMeta>) => void; dark?: boolean; onRevisions?: () => void; projectSlot?: ProjectSlot }) {
  const revs = meta.revisions ?? [];
  const lastRev = revs[revs.length - 1];
  return (
    <aside className="props">
      <h2 className="panel-title">{tr('도면 정보')}</h2>
      <p className="hint">{tr('PDF 표제란에 들어갑니다.')}</p>
      {projectSlot && <ProjectFields meta={meta} slot={projectSlot} />}
      <div className="field-grid">
        <label className="field"><span>{tr('도면번호')}</span><input value={meta.drawingNo} placeholder={tr('예: AV-001')} onChange={(e) => onChange({ drawingNo: e.target.value })} /></label>
        <label className="field"><span>{tr('리비전')}</span><input value={meta.revision} onChange={(e) => onChange({ revision: e.target.value })} /></label>
      </div>
      {onRevisions && (
        <div className="meta-rev">
          <span className="muted">{lastRev ? tr('발행 기록 {0}개 · 최근 Rev {1} ({2})', { 0: revs.length, 1: lastRev.rev, 2: lastRev.date || tr('날짜 없음') }) : tr('아직 발행 기록 없음')}</span>
          <button className="btn btn--sm" onClick={onRevisions} title={tr('새 리비전 발행, 작성·검토·승인, 기록 고치기 (PDF 표제란 리비전 표)')}>{tr('리비전 기록·발행')}</button>
        </div>
      )}
      <label className="field"><span>{tr('현장')}</span><input value={meta.site} placeholder={tr('예: 메인홀')} onChange={(e) => onChange({ site: e.target.value })} /></label>
      <label className="field"><span>{tr('작성자')}</span><input value={meta.author} onChange={(e) => onChange({ author: e.target.value })} /></label>
      <label className="field">
        <span>{tr('PDF 용지')}</span>
        <select value={meta.paper} onChange={(e) => onChange({ paper: e.target.value as Paper })}>
          <option value="A3">{tr('A3 가로')}</option>
          <option value="A4">{tr('A4 가로')}</option>
        </select>
      </label>

      <h3 className="sub">{tr('사용법')}</h3>
      <ul className="tips">
        <li>{tr('출력 포트(오른쪽)에서 입력 포트(왼쪽)로 끌어 연결')}</li>
        <li>{tr('입력 포트당 케이블 1개. 다른 신호끼리 잇기는 범례의 "다른 신호 연결 허용"을 켜면 가능(변환기 필요로 표시)')}</li>
        <li>{tr('캔버스 빈 곳 더블클릭 또는')}{' '}<kbd>Ctrl+K</kbd>{tr(': 장비 검색해서 추가')}</li>
        <li>{tr('장비를 선택하면 신호 경로가 강조됩니다')}</li>
        <li>{tr('Shift+클릭 / Shift+드래그: 여러 개 선택')}</li>
        <li><kbd>Ctrl+Z</kbd>{' '}{tr('실행 취소 ·')}{' '}<kbd>Ctrl+Y</kbd>{' '}{tr('다시 실행')}</li>
        <li><kbd>Ctrl+C</kbd>/<kbd>V</kbd>{' '}{tr('복사·붙여넣기 ·')}{' '}<kbd>Ctrl+D</kbd>{' '}{tr('복제 ·')}{' '}<kbd>Delete</kbd>{' '}{tr('삭제')}</li>
      </ul>
      {desktop?.openManual && (
        <button className="btn btn--sm btn--ghost manual-link" onClick={() => desktop?.openManual?.()}>
          {tr('사용 설명서 열기')} <kbd>F1</kbd>
        </button>
      )}

      <footer className="credit">
        <picture className="credit__logo" title={tr('제작 {0}', { 0: APP.company })}>
          <img src={dark ? logoDark : logoLight} alt={APP.company} />
        </picture>
        <div><b>{APP.name}</b> v{APP.version}</div>
        <span>{tr('제작 {0} · 기획 {1}', { 0: APP.company, 1: APP.planner })}</span>
        <span>{tr('문의')}{' '}<a href={`mailto:${APP.contact}`} title={tr('메일 프로그램으로 문의 메일 쓰기')}>{APP.contact}</a></span>
      </footer>
    </aside>
  );
}

interface NodeFormProps {
  node: DeviceNode;
  racks: Rack[];
  pages: Page[];
  onMovePage: (pageId: string) => void;
  onRenumberPatch: () => void;
  onChange: (p: Partial<DeviceData>) => void;
  onPlace: (rackId: string | null, uStart: number | null, heightU: number) => void;
  onSwap: () => void;
  onSaveTemplate: () => void;
  onRegisterFrom?: () => void;
  onDelete: () => void;
  specSlot?: ReactNode;
}

const numOrNull = (v: string) => (v === '' ? null : Math.max(0, Number(v)));

function NodeForm({ node, racks, pages, onMovePage, onRenumberPatch, onChange, onPlace, onSwap, onSaveTemplate, onRegisterFrom, onDelete, specSlot }: NodeFormProps) {
  const d = node.data;
  const h = heightOf(node);
  const setPorts = (ports: Port[]) => onChange({ ports });
  const updatePort = (id: string, patch: Partial<Port>) => setPorts(d.ports.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const [openPort, setOpenPort] = useState<string | null>(null);
  const hasDetail = (x: Port) => !!(x.connector || x.format || x.elec || x.protect || x.pins?.length);
  const addPort = (dir: 'in' | 'out') => {
    const signal = 'HDMI';
    const count = d.ports.filter((x) => x.dir === dir).length + 1;
    setPorts([...d.ports, { id: `${dir}-${Date.now().toString(36)}`, name: `${signal} ${dir.toUpperCase()} ${count}`, dir, signal }]);
  };

  return (
    <aside className="props">
      <h2 className="panel-title">{tr('장비 속성')}</h2>
      <label className="field"><span>{tr('장비명')}</span><input value={d.name} onChange={(e) => onChange({ name: e.target.value })} /></label>
      <label className="field">
        <span>{tr('모델')}</span>
        <div className="input-with-btn">
          <input value={d.model} onChange={(e) => onChange({ model: e.target.value })} />
          <button className="btn btn--sm" onClick={onSwap} title={tr('다른 템플릿의 포트 구성으로 바꾸고, 같은 이름의 포트 연결은 유지')}>{tr('교체…')}</button>
        </div>
      </label>
      {specSlot}
      <div className="field-grid">
        <label className="field"><span>{tr('설치 위치')}</span><input value={d.location} placeholder={tr('예: 장비실')} onChange={(e) => onChange({ location: e.target.value })} /></label>
        <label className="field">
          <span>{tr('페이지')}</span>
          <select value={d.pageId ?? ''} onChange={(e) => onMovePage(e.target.value)} disabled={pages.length < 2}>
            {pages.map((pg) => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={!!d.passthrough} onChange={(e) => onChange({ passthrough: e.target.checked })} />
        <span>{tr('패치 패널')}{' '}<small>{tr('(같은 번호의 입력·출력 포트끼리 신호 통과)')}</small></span>
      </label>
      {d.passthrough && (
        <button className="btn btn--sm btn--ghost" onClick={onRenumberPatch} title={tr('이 패널을 거치는 케이블 번호를 C-005-A, C-005-B …로 정리')}>{tr('패치 케이블 번호 A/B 정리')}</button>
      )}

      <div className="ports-head">
        <h3>{tr('포트 ({0})', { 0: d.ports.length })}</h3>
        <div>
          <button className="btn btn--sm" onClick={() => addPort('in')}>{tr('+ 입력')}</button>
          <button className="btn btn--sm" onClick={() => addPort('out')}>{tr('+ 출력')}</button>
        </div>
      </div>
      <div className="port-list">
        {d.ports.map((x) => (
          <div key={x.id} className={openPort === x.id ? 'port-block is-open' : 'port-block'}>
          <div className="port-edit">
            <select
              className={`dir dir--${x.dir}`}
              value={x.dir === 'io' ? `io-${x.side ?? 'left'}` : x.dir}
              title={tr('입력 / 출력 / 양방향(왼쪽·오른쪽)')}
              onChange={(e) => {
                const v = e.target.value;
                updatePort(x.id, v.startsWith('io-') ? { dir: 'io', side: v.slice(3) as 'left' | 'right' } : { dir: v as 'in' | 'out', side: undefined });
              }}
            >
              <option value="in">IN</option>
              <option value="out">OUT</option>
              <option value="io-left">IO◀</option>
              <option value="io-right">IO▶</option>
            </select>
            <input value={x.name} onChange={(e) => updatePort(x.id, { name: e.target.value })} />
            <select value={x.signal} style={{ color: signalColor(x.signal) }} onChange={(e) => updatePort(x.id, { signal: e.target.value })}>
              {SIGNAL_DEFS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              {!SIGNAL_DEFS.some((s) => s.id === x.signal) && <option value={x.signal}>{x.signal}</option>}
            </select>
            <button
              className={`icon-btn port-more ${hasDetail(x) ? 'has' : ''}`}
              title={tr('상세: 커넥터·신호 형식·전압/전류·보호 장치·핀맵')}
              aria-expanded={openPort === x.id}
              onClick={() => setOpenPort((o) => (o === x.id ? null : x.id))}
            >
              {openPort === x.id ? '▴' : '⋯'}
            </button>
            <button className="icon-btn" title={tr('포트 삭제 (연결된 케이블도 삭제)')} onClick={() => setPorts(d.ports.filter((y) => y.id !== x.id))}>×</button>
          </div>
          {openPort === x.id && <PortDetail port={x} onChange={(patch) => updatePort(x.id, patch)} />}
          </div>
        ))}
      </div>

      <PanelSection data={d} onChange={onChange} />

      <GroundSection data={d} onChange={onChange} />

      <TerminalSection data={d} onChange={onChange} />

      {!d.terminal && <HarnessSection data={d} onChange={onChange} />}

      <h3 className="sub">{tr('자산 정보')}</h3>
      <div className="field-grid">
        <label className="field"><span>{tr('부품번호')}</span><input value={d.partNo ?? ''} placeholder={tr('제조사 P/N')} onChange={(e) => onChange({ partNo: e.target.value })} /></label>
        <label className="field"><span>{tr('펌웨어·EPROM')}</span><input value={d.firmware ?? ''} onChange={(e) => onChange({ firmware: e.target.value })} /></label>
        <label className="field"><span>{tr('자산번호')}</span><input value={d.assetNo ?? ''} onChange={(e) => onChange({ assetNo: e.target.value })} /></label>
        <label className="field"><span>{tr('시리얼')}</span><input value={d.serial ?? ''} onChange={(e) => onChange({ serial: e.target.value })} /></label>
        <label className="field"><span>{tr('IP 주소')}</span><input value={d.ip ?? ''} placeholder="192.168.0.10" onChange={(e) => onChange({ ip: e.target.value })} /></label>
        <label className="field"><span>{tr('소비전력 (W)')}</span><input type="number" min={0} value={d.powerW ?? ''} placeholder={tr('미입력')} onChange={(e) => onChange({ powerW: numOrNull(e.target.value) })} /></label>
      </div>

      <h3 className="sub">{tr('랙 위치')}</h3>
      <div className="field-grid field-grid--3">
        <label className="field">
          <span>{tr('랙')}</span>
          <select value={d.rackId ?? ''} onChange={(e) => onPlace(e.target.value || null, null, h)}>
            <option value="">{tr('없음')}</option>
            {racks.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{tr('시작 U')}</span>
          <CommitNumber min={1} disabled={!d.rackId} value={d.rackU} onCommit={(v) => onPlace(d.rackId ?? null, v, h)} />
        </label>
        <label className="field">
          <span>{tr('높이 U')}</span>
          <CommitNumber min={1} max={20} value={h} onCommit={(v) => onPlace(d.rackId ?? null, d.rackU ?? null, v)} />
        </label>
      </div>
      {racks.length === 0 && <p className="hint">{tr('랙은 상단의 "랙 구성도"에서 추가합니다.')}</p>}

      <button className="btn btn--block" onClick={onSaveTemplate} title={tr('이 장비의 모델·포트·전원·접지·랙 높이·사진을 장비 라이브러리에 저장 (규격이 연결된 장비면 그 기종의 새 버전)')}>{tr('★ 라이브러리에 저장')}</button>
      {onRegisterFrom && (
        <button className="btn btn--block btn--ghost" onClick={onRegisterFrom} title={tr('이 장비를 바탕으로 장비 등록 창을 열어 이름·분류·포트를 고친 뒤 내 장비에 저장')}>{tr('이 장비로 새 장비 등록…')}</button>
      )}
      <button className="btn btn--danger" onClick={onDelete}>{tr('장비 삭제')}</button>
    </aside>
  );
}

function EdgeForm({ edge, nodes, onChange, onDelete }: { edge: CableEdge; nodes: DeviceNode[]; onChange: (p: Partial<CableData>) => void; onDelete: () => void }) {
  const d = edge.data!;
  const def = signalDef(d.signal);
  const src = nodes.find((n) => n.id === edge.source);
  const tgt = nodes.find((n) => n.id === edge.target);
  const pname = (n: DeviceNode | undefined, h?: string | null) => n?.data.ports.find((x) => x.id === h)?.name ?? h;
  const mismatch = cableMismatch(edge, nodes);

  return (
    <aside className="props">
      <h2 className="panel-title">{tr('케이블 속성')}</h2>
      {mismatch && (
        <div className="warn-box">{tr('⚠ 출발')}{' '}<b>{def.label}</b>{' '}{tr('/ 도착')}{' '}<b>{signalDef(mismatch).label}</b>{' '}{tr('— 신호가 달라 변환기가 필요합니다.')}</div>
      )}
      <div className="route">
        <div><small>{tr('출발')}</small><b>{src?.data.name}</b><span>{pname(src, edge.sourceHandle)}</span></div>
        <div className="route__arrow" style={{ color: def.color }}>→ {def.label}{d.lengthM != null ? ` · ${formatLength(d.lengthM)}` : ''} →</div>
        <div><small>{tr('도착')}</small><b>{tgt?.data.name}</b><span>{pname(tgt, edge.targetHandle)}</span></div>
      </div>
      <div className="field-grid">
        <label className="field"><span>{tr('케이블 번호')}</span><input value={d.cableNo} onChange={(e) => onChange({ cableNo: e.target.value })} /></label>
        <label className="field">
          <span>{tr('길이 (m)')}</span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={d.lengthM ?? ''}
            placeholder={tr('미입력')}
            onChange={(e) => onChange({ lengthM: e.target.value === '' ? null : Math.max(0, Number(e.target.value)), lengthEst: undefined })}
          />
        </label>
      </div>
      <label className="field">
        <span>{tr('케이블 종류')}</span>
        <input list={`ct-${def.id}`} value={d.cableType} placeholder={def.cableTypes[0] ?? ''} onChange={(e) => onChange({ cableType: e.target.value })} />
        <datalist id={`ct-${def.id}`}>{def.cableTypes.map((c) => <option key={c} value={c} />)}</datalist>
      </label>
      <div className="field-grid">
        <label className="field"><span>{tr('출발 커넥터')}</span><input list="connectors" value={d.connectorA} onChange={(e) => onChange({ connectorA: e.target.value })} /></label>
        <label className="field"><span>{tr('도착 커넥터')}</span><input list="connectors" value={d.connectorB} onChange={(e) => onChange({ connectorB: e.target.value })} /></label>
      </div>
      <datalist id="connectors">{CONNECTORS.map((c) => <option key={c} value={c} />)}</datalist>
      <CableElecSection
        edge={edge}
        src={src?.data.ports.find((x) => x.id === edge.sourceHandle)}
        dst={tgt?.data.ports.find((x) => x.id === edge.targetHandle)}
        onChange={onChange}
      />
      <label className="field">
        <span>{tr('비고')}</span>
        <textarea rows={3} value={d.note} placeholder={tr('포설 경로, 라벨 위치 등')} onChange={(e) => onChange({ note: e.target.value })} />
      </label>
      <label className="check">
        <input type="checkbox" checked={!!d.verify} onChange={(e) => onChange({ verify: e.target.checked })} />
        <span>{tr('현장 확인 필요')}{' '}<small>{tr('(자료에 없는 연결 · 점선과 ?로 표시)')}</small></span>
      </label>
      <button className="btn btn--danger" onClick={onDelete}>{tr('케이블 삭제')}</button>
    </aside>
  );
}

/** 실물 사진 + 포트 위치 */
function PanelSection({ data, onChange }: { data: DeviceData; onChange: (p: Partial<DeviceData>) => void }) {
  const [editing, setEditing] = useState(false);
  const panel = data.panel;
  const placed = panel ? data.ports.filter((x) => panel.pins[x.id]).length : 0;

  const addPhoto = async () => {
    try {
      const img = await pickPanelImage();
      if (!img) return;
      onChange({ panel: { ...img, pins: panel?.pins ?? {}, width: panel?.width, labels: panel?.labels }, panelView: true });
      setEditing(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <h3 className="sub">{tr('실물 포트 배치')}</h3>
      {panel ? (
        <div className="panel-card">
          <button className="panel-card__thumb" onClick={() => setEditing(true)} title={tr('포트 위치 편집')}>
            <img src={panel.image} alt="" />
          </button>
          <div className="panel-card__info">
            <span>{tr('포트 {0}/{1} 배치', { 0: placed, 1: data.ports.length })}</span>
            <label className="check">
              <input type="checkbox" checked={!!data.panelView} onChange={(e) => onChange({ panelView: e.target.checked })} />
              <span>{tr('캔버스에 사진으로 표시')}</span>
            </label>
            <button className="btn btn--sm" onClick={() => setEditing(true)}>{tr('포트 위치 편집…')}</button>
          </div>
        </div>
      ) : (
        <>
          <button className="btn btn--sm btn--wide" onClick={addPhoto}>{tr('장비 사진 넣기…')}</button>
          <p className="hint hint--after">{tr('후면·전면 사진 위에 포트를 실제 위치대로 찍고, 사진 위에서 바로 케이블을 연결합니다.')}</p>
        </>
      )}
      {editing && panel && (
        <PanelEditor
          name={data.name}
          ports={data.ports}
          panel={panel}
          onClose={() => setEditing(false)}
          onSave={(next) => {
            onChange({ panel: next });
            setEditing(false);
          }}
          onRemove={() => {
            onChange({ panel: undefined, panelView: false });
            setEditing(false);
          }}
        />
      )}
    </>
  );
}
