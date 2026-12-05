/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  useUpdateNodeInternals,
  type Connection,
  type IsValidConnection,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { pruneScenes } from './lib/scenes';

import PageTabs from './components/PageTabs';
import { APP } from './about';
import Palette, { DND_MIME } from './components/Palette';
import PropertyPanel from './components/PropertyPanel';
import QuickAdd from './components/QuickAdd';
import RackView from './components/RackView';
import ReportPanel, { type ReportTab } from './components/ReportPanel';
import { buildPaste, copySelection } from './lib/clipboard';
import { decodeText, importCableCsv } from './lib/csvImport';
import { parseLean, serializeDoc, serializeLean, serializeLeanDoc } from './lib/doc';
import LibraryDialog from './components/LibraryDialog';
import VersionsDialog from './components/VersionsDialog';
import RevisionDialog from './components/RevisionDialog';
import LibraryBundleDialog from './components/LibraryBundleDialog';
import { loadUserConnectors, saveUserConnectors } from './lib/connectors';
import type { BundlePart, LibraryContent } from './lib/bundle';
import ConnectorLibrary from './components/ConnectorLibrary';
import WireNumberDialog from './components/WireNumberDialog';
import { baseName, desktop, isDesktop, openBytes,
  type EditCommand, type MenuCommand,
} from './lib/fileio';
import { cableRows, deviceRows } from './lib/graph';
import { terminalRows } from './lib/terminals';
import { electricalReport, pinmapRows } from './lib/electrical';
import { patchRows, renumberPatchChains, traceSignalPath } from './lib/patch';
import { fixRackConflicts } from './lib/racks';
import { swapDevice } from './lib/swap';
import { useHistory } from './lib/history';
import { backupUserTemplates, loadUserTemplates, saveUserTemplates, templateFromNode } from './lib/library';
import { templatesToSpecs } from './lib/migrate';
import DeviceNode from './nodes/DeviceNode';
import OffPageNode, { type OffPageNodeT } from './nodes/OffPageNode';
import ZoneNode from './nodes/ZoneNode';
import NoteNode from './notes/NoteNode';
import NoteForm from './notes/NoteForm';
import BgNode from './background/BgNode';
import SpecSection from './components/SpecSection';
import EquipmentDialog from './components/EquipmentDialog';
import ArrangeBar from './components/ArrangeBar';
import SettingsDialog from './components/SettingsDialog';
import { DEFAULT_SETTINGS, loadSettings, orderedCategories, saveSettings, saveSettingsNow, visibleTemplates, type AppSettings } from './lib/settings';
import { align as alignBoxes, arrange as arrangeBoxes, distribute as distributeBoxes, type Box, type Moves } from './lib/arrange';
import SpecApplyDialog from './components/SpecApplyDialog';
import SpecLibraryDialog from './components/SpecLibraryDialog';
import { applySpec, discontinuedDevices, embedSpecs, fillCodes, findSpec, isDiscontinued, latestSpecs, loadSpecs, mergeSpecs, saveSpecs, specIdOfKey, specStatus, specToTemplate, trackOverrides } from './lib/specs';
import { BUILTIN_TEMPLATES, instantiate, type DeviceTemplate } from './templates';
import type { CableData, CableEdge, DeviceData, DeviceNode as DeviceNodeT, DiagramDoc, DeviceSpec, DeviceView, DiagramMeta, Note, Page, Rack, Scene, Zone } from './types';

import { buildOffPage, bgViewNodes, cableViewEdges, deviceViewNodes, noteViewNodes, stubViewNodes, usedPortsOf, usedSignalsOf, zoneViewNodes, type Size } from './app/canvasView';
import { canConnect, newCable, normalizeConnection, reconcileCables } from './app/connections';
import type { DialogState, EditorState, ViewMode } from './app/editorState';
import { makeNodesChangeHandler } from './app/nodesChange';
import { loadInitial, writeRecovery, type Recovery } from './app/recovery';
import Toolbar from './app/Toolbar';
import { useDocFile } from './app/useDocFile';
import { useExports } from './app/useExports';
import { useLayers } from './app/useLayers';
import { useLibraryOps } from './app/useLibraryOps';
import { useRackOps } from './app/useRackOps';
import { useRevisions } from './app/useRevisions';
import { useProjects } from './app/useProjects';
import { ScaleBar, ScaleTool } from './background/ScaleTool';
import { estimateLengths, fmtMm } from './lib/scale';
import { isTyping, PREF_MISMATCH, readPanels, readPref, writePanels, writePref } from './app/util';
import { getLang, rememberLang, tr, type Lang } from './i18n';
/** 언어를 바꿔 다시 불러온 뒤 열던 도면 (보관함 id) */
const REOPEN_KEY = 'wiring-diagram:reopen';
/** 백업에서 되살린 뒤 다시 불러왔을 때 알림·보관함 열기 (v1.31) */
const RESTORED_KEY = 'wiring-diagram:restored';
/** 화면 다시 불러오기 (데스크톱은 메인 프로세스가) */
const reloadUi = () => (desktop?.reloadWindow ? desktop.reloadWindow() : window.location.reload());

const nodeTypes = { device: DeviceNode, offpage: OffPageNode, zone: ZoneNode, note: NoteNode, bgimage: BgNode };

function Editor() { const initial = useMemo(loadInitial, []);
  const [title, setTitle] = useState(initial.doc.title);
  const [meta, setMeta] = useState<DiagramMeta>(initial.doc.meta);
  const [racks, setRacks] = useState<Rack[]>(initial.doc.racks);
  const [scenes, setScenes] = useState<Scene[]>(initial.doc.scenes ?? []);
  const [pages, setPages] = useState<Page[]>(initial.doc.pages);
  const [zones, setZones] = useState<Zone[]>(initial.doc.zones);
  const [zoneSel, setZoneSel] = useState<string | null>(null);
  const [bgSel, setBgSel] = useState(false);
  const [notes, setNotes] = useState<Note[]>(initial.doc.notes ?? []);
  const [noteSel, setNoteSel] = useState<string | null>(null);
  // 규격: 이 PC 라이브러리(모든 버전) + 열린 도면에 들어 있던 사본
  const [libSpecs, setLibSpecs] = useState<DeviceSpec[]>([]);
  const [docSpecs, setDocSpecs] = useState<DeviceSpec[]>(initial.doc.specs ?? []);
  const [currentPage, setCurrentPage] = useState<string>(initial.doc.pages[0].id);
  const [view, setView] = useState<ViewMode>('diagram');
  const [reportTab, setReportTab] = useState<ReportTab>('cables');
  const [quick, setQuick] = useState<{ mode: 'add' | 'swap'; x: number; y: number; flow?: { x: number; y: number } } | null>(null);
  const [allowMismatch, setAllowMismatch] = useState(() => readPref(PREF_MISMATCH));
  const canvasRef = useRef<HTMLDivElement>(null);
  /** 같은 프로젝트 다른 도면의 가장 큰 케이블 번호 (v1.27) */
  const cableFloorRef = useRef(0);
  const [nodes, setNodes, onNodesChange] = useNodesState<DeviceNodeT>(initial.doc.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CableEdge>(initial.doc.edges);
  // 좌(장비)·우(속성)·하단(목록) 접기: 이 PC에 기억
  const [panels, setPanels] = useState(() => { const p = readPanels(); return { left: p.left, right: p.right }; });
  const [showCables, setShowCables] = useState(() => !readPanels().bottom);
  /** 축척 맞추기 중 (v1.30) */
  const [scaleMode, setScaleMode] = useState(false);
  useEffect(() => setScaleMode(false), [currentPage, view]);
  useEffect(() => writePanels({ ...panels, bottom: !showCables }), [panels, showCables]);
  const togglePanel = (k: 'left' | 'right') => setPanels((p) => ({ ...p, [k]: !p[k] }));
  /** 모두 접기 ↔ 모두 펴기 (하나라도 펴져 있으면 모두 접음) */
  const toggleAllPanels = () => {
    const anyOpen = !panels.left || !panels.right || showCables;
    setPanels({ left: anyOpen, right: anyOpen });
    setShowCables(!anyOpen);
  };
  const [tracePath, setTracePath] = useState(true);
  const [userTemplates, setUserTemplates] = useState<DeviceTemplate[]>([]);
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  // 현재 문서의 파일 정보와 마지막 저장 시점의 내용
  const [filePath, setFilePath] = useState<string | null>(initial.filePath);
  const [fileName, setFileName] = useState<string | null>(initial.fileName);
  // 도면 보관함에서 지금 열린 버전 (보관함에 없으면 null)
  const [libVer, setLibVer] = useState<number | null>(initial.libVer ?? null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const restoredFrom = useRef<number | null>(null);
  const [savedJson, setSavedJson] = useState(() => (initial.dirty ? '' : serializeLeanDoc(initial.doc)));
  const { screenToFlowPosition, fitView, deleteElements, getInternalNode, getNodes, getViewport, setViewport } = useReactFlow<DeviceNodeT, CableEdge>();
  const updateNodeInternals = useUpdateNodeInternals();
  // 시작할 때 화면 맞추기: 장비 크기를 모두 잰 뒤 한 번 (ReactFlow 의 fitView 속성은 첫 장비만 보고 2배로 맞추는 일이 있음)
  const nodesReady = useNodesInitialized();
  const startFitDone = useRef(initial.doc.nodes.length === 0); // 빈 도면으로 시작하면 나중에 장비를 넣을 때 화면이 튀지 않게
  useEffect(() => {
    if (!nodesReady || startFitDone.current) return;
    startFitDone.current = true;
    requestAnimationFrame(() => fitView({ padding: 0.08 }));
  }, [nodesReady, fitView]);

  const surfaceColor = useMemo(() => getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff', []);
  // 변경 감지·실행 취소용 (사진은 짧은 키). 파일 저장은 fullJson()
  const specPool = useMemo(() => [...libSpecs, ...docSpecs], [libSpecs, docSpecs]);
  const specPoolRef = useRef(specPool);
  specPoolRef.current = specPool;
  const specLatest = useMemo(() => latestSpecs(specPool), [specPool]);
  const libIds = useMemo(() => new Set(libSpecs.map((x) => x.id)), [libSpecs]);
  // 도면에 넣을 규격 사본: 장비가 가리키는 버전만 (라이브러리 쪽을 먼저: 이름·메모가 최신)
  const usedSpecs = useMemo(() => embedSpecs(nodes, libSpecs, docSpecs), [nodes, libSpecs, docSpecs]);
  // 3D 설치도: 배선도에서 지운 장비는 빼고 저장
  const nodeIdKey = useMemo(() => nodes.map((n) => n.id).join('|'), [nodes]);
  const liveScenes = useMemo(() => pruneScenes(scenes, new Set(nodeIdKey.split('|'))), [scenes, nodeIdKey]);
  const docJson = useMemo(() => serializeLean(title, meta, pages, racks, zones, nodes, edges, notes, usedSpecs, liveScenes), [title, meta, pages, racks, zones, nodes, edges, notes, usedSpecs, liveScenes]);
  const fullJson = () => serializeDoc(title, meta, pages, racks, zones, nodes, edges, notes, usedSpecs, liveScenes);
  const dirty = docJson !== savedJson;

  const notify = useCallback((msg: string) => setToast({ id: Date.now(), msg }), []);
  useEffect(() => { if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // ── 실행 취소 / 다시 실행 ───────────────────
  const applySnapshot = useCallback(
    (json: string) => { const d = parseLean(json);
      setTitle(d.title);
      setMeta(d.meta);
      setRacks(d.racks);
      setScenes(d.scenes ?? []);
      setPages(d.pages);
      setZones(d.zones);
      setNotes(d.notes);
      setDocSpecs((cur) => mergeSpecs(cur, d.specs ?? []).list);
      setNoteSel((cur) => (cur && d.notes.some((x) => x.id === cur) ? cur : null));
      setCurrentPage((cur) => (d.pages.some((p) => p.id === cur) ? cur : d.pages[0].id));
      // 선택은 이력에 없으므로 지금 선택을 그대로 둠 (3D 설치도에서 되돌려도 선택 카드 유지)
      setNodes((cur) => { const sel = new Set(cur.filter((n) => n.selected).map((n) => n.id));
        return sel.size ? d.nodes.map((n) => (sel.has(n.id) ? { ...n, selected: true } : n)) : d.nodes;
      });
      setEdges(d.edges);
      requestAnimationFrame(() => updateNodeInternals(d.nodes.map((n) => n.id)));
    },
    [setNodes, setEdges, updateNodeInternals],
  );
  const history = useHistory(docJson, applySnapshot);

  // ── 복구용 자동 보관 + 창 제목 ───────────────
  // 끄는 동안(장비 끌기·글자 입력) 매번 쓰지 않도록 잠시 멈췄을 때 보관
  const recoveryWarned = useRef(false);
  useEffect(() => { const t = setTimeout(() => { const r: Recovery = { doc: parseLean(docJson), filePath, fileName, dirty, libVer };
      if (!writeRecovery(JSON.stringify(r)) && !recoveryWarned.current) { recoveryWarned.current = true;
        notify(tr('자동 복구용 보관 공간이 부족합니다. 자주 저장하세요.'));
      }
    }, 800);
    return () => clearTimeout(t);
  }, [docJson, filePath, fileName, dirty, libVer, notify]);

  useEffect(() => { if (initial.restored) notify(tr('저장하지 않은 이전 작업을 복구했습니다'));
  }, [initial.restored, notify]);

  useEffect(() => { document.title = `${dirty ? '● ' : ''}${fileName ?? (title || tr('제목 없음'))}${libVer ? ` (v${libVer})` : ''} - ${APP.name}`;
    desktop?.setDirty(dirty);
  }, [dirty, fileName, title, libVer]);

  // ── 장비 템플릿 ────────────────────────────
  // 시작: 내 장비 템플릿·장비 라이브러리(규격) 읽기. v1.25부터 템플릿은 라이브러리 규격으로 옮김 (원본 백업)
  useEffect(() => {
    Promise.all([loadUserTemplates(), loadSpecs()]).then(async ([tpls, r]) => {
      if (r.error) {
        notify(tr('장비 라이브러리를 읽지 못했습니다 ({0}). 빈 목록으로 시작하고, 원래 파일은 다음 저장 때 따로 남깁니다.', { 0: r.error }));
        setUserTemplates(tpls);
        setLibSpecs(r.list);
        return;
      }
      if (tpls.length) {
        const where = await backupUserTemplates('before-v1.25');
        const m = templatesToSpecs(tpls, r.list);
        setLibSpecs(m.specs);
        setUserTemplates([]);
        await saveSpecs(m.specs);
        await saveUserTemplates([]);
        notify(tr('내 장비 템플릿 {0}개를 장비 라이브러리로 옮겼습니다 (새 기종 {1}{2}){3}', { 0: tpls.length, 1: m.added, 2: m.merged ? tr(' · 같은 기종에 합침 {0}', { 0: m.merged }) : '', 3: where ? tr(' · 원본 백업: {0}', { 0: where.split(/[\\/]/).pop() }) : '' }));
        return;
      }
      const filled = fillCodes(r.list);
      setLibSpecs(filled);
      if (filled !== r.list) void saveSpecs(filled);
    });
  }, [notify]);
  const specTemplates = useMemo(() => [...latestSpecs(libSpecs).values()].filter((x) => !isDiscontinued(x)).sort((a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true })).map(specToTemplate), [libSpecs]);
  const templates = useMemo(() => [...userTemplates, ...specTemplates, ...BUILTIN_TEMPLATES], [userTemplates, specTemplates]);

  // ── 환경설정 ──────────────────────────────
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  useEffect(() => { loadSettings().then((r) => { setSettings(r.settings);
      if (r.error) notify(tr('환경설정을 읽지 못해 기본값으로 시작합니다 ({0})', { 0: r.error }));
      // 언어: 환경설정이 원본. 화면이 다른 언어로 떴으면 맞추고 한 번 다시 불러옴 (메뉴도)
      desktop?.setLanguage?.(r.settings.language).catch(() => {});
      if (r.settings.language !== getLang()) {
        rememberLang(r.settings.language);
        reloadUi();
      }
    });
  }, [notify]);
  const updateSettings = (next: AppSettings) => { setSettings(next);
    saveSettings(next);
  };
  // 팔레트·빠른 추가에 보일 장비, 묶음 순서
  const paletteTemplates = useMemo(() => visibleTemplates(settings, templates), [settings, templates]);
  const paletteCategories = useMemo(() => orderedCategories(settings, templates), [settings, templates]);
  // 테마: 시스템 / 밝게 / 어둡게
  const [sysDark, setSysDark] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSysDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => { const el = document.documentElement;
    if (settings.theme === 'system') delete el.dataset.theme;
    else el.dataset.theme = settings.theme;
    desktop?.setTheme(settings.theme).catch(() => {});
  }, [settings.theme]);
  const darkUi = settings.theme === 'dark' || (settings.theme === 'system' && sysDark);
  /** 새로 놓는 장비에 붙일 기본값 (표시 크기) */
  // 끌어 놓기 처리(useCallback) 안에서도 최신 설정을 쓰도록 ref
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const newDevicePatch = (): Partial<DeviceData> => (settingsRef.current.newDeviceView !== 'full' ? { view: settingsRef.current.newDeviceView } : {});


  // ── 선택 상태 ──────────────────────────────
  const selNodes = nodes.filter((n) => n.selected);
  const selEdges = edges.filter((e) => e.selected);
  const selectedNode = selNodes.length === 1 && selEdges.length === 0 ? selNodes[0] : undefined;
  const selectedEdge = selNodes.length === 0 && selEdges.length === 1 ? selEdges[0] : undefined;

  // ── 신호 경로 강조 ─────────────────────────
  const trace = useMemo(
    () => (tracePath && selectedNode ? traceSignalPath(selectedNode.id, edges, nodes) : null),
    [tracePath, selectedNode?.id, edges, nodes], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ── 전기·신호 점검 (위치 이동만 한 경우는 다시 계산하지 않음) ──
  const elecKey = useMemo(() => JSON.stringify([nodes.map((n) => [n.id, n.data.name, n.data.ports, n.data.powerW, n.data.ground, n.data.passthrough, n.data.model, n.data.harness, n.data.harnessWires, n.data.terminal]), edges.map((e) => [e.id, e.source, e.sourceHandle, e.target, e.targetHandle, e.data])]), [nodes, edges]);
  const elec = useMemo(() => electricalReport(nodes, edges), [elecKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinmap = useMemo(() => pinmapRows(nodes, edges), [elecKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const terms = useMemo(() => terminalRows(nodes, edges), [elecKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 현재 페이지 + 다른 페이지로 가는 케이블의 연결 기호 ──
  const pageNodeIds = useMemo(() => new Set(nodes.filter((n) => n.data.pageId === currentPage).map((n) => n.id)), [nodes, currentPage]);
  // ── 배치 도구·표시 크기 ──
  const selDevices = selNodes.filter((n) => pageNodeIds.has(n.id));
  const commonView = (ns: DeviceNodeT[]): DeviceView | null => { const vs = new Set(ns.map((n) => n.data.view ?? 'full'));
    return vs.size === 1 ? [...vs][0] : null;
  };
  const pageView = commonView(selDevices.length ? selDevices : nodes.filter((n) => pageNodeIds.has(n.id)));
  /** 선택한 장비(없으면 이 페이지 모두)의 표시 크기 */
  const setDeviceView = (v: DeviceView) => { const target = new Set((selDevices.length ? selDevices : nodes.filter((n) => pageNodeIds.has(n.id))).map((n) => n.id));
    setNodes((ns) =>
      ns.map((n) => { if (!target.has(n.id)) return n;
        if (v === 'full') { if (!n.data.view) return n;
          const { view: _drop, ...rest } = n.data;
          return { ...n, data: rest as DeviceNodeT['data'] };
        }
        return n.data.view === v ? n : { ...n, data: { ...n.data, view: v } };
      }),
    );
    requestAnimationFrame(() => updateNodeInternals([...target]));
  };
  const selBoxes = (): Box[] =>
    selDevices.map((n) => { const live = getNodes().find((x) => x.id === n.id);
      return { id: n.id, x: n.position.x, y: n.position.y, w: live?.measured?.width ?? n.measured?.width ?? 180, h: live?.measured?.height ?? n.measured?.height ?? 80 };
    });
  const applyMoves = (m: Moves) => { if (!m.size) return;
    setNodes((ns) => ns.map((n) => { const p = m.get(n.id);
      return p && (p.x !== n.position.x || p.y !== n.position.y) ? { ...n, position: p } : n;
    }));
  };
  const pageName = useCallback((id?: string) => pages.find((p) => p.id === id)?.name ?? '', [pages]);
  const specOutdated = useMemo(() => nodes.filter((n) => specStatus(n, specLatest) === 'outdated').length, [nodes, specLatest]);
  const pageCounts = useMemo(() => { const c: Record<string, number> = {};
    nodes.forEach((n) => (c[n.data.pageId ?? ''] = (c[n.data.pageId ?? ''] ?? 0) + 1));
    return c;
  }, [nodes]);

  // 연결 기호의 크기: 상태에 저장하지 않는 가짜 노드라 여기서 따로 기억 (없으면 계속 다시 측정함)
  const [stubSizes, setStubSizes] = useState<Record<string, Size>>({});

  const offPage = useMemo(
    () => buildOffPage(edges, nodes, pageNodeIds, pages, (id) => getInternalNode(id)?.internals.handleBounds, stubSizes),
    [edges, nodes, pageNodeIds, pages, getInternalNode, stubSizes],
  );

  const zoneNodes = useMemo(() => zoneViewNodes(zones, currentPage, zoneSel), [zones, currentPage, zoneSel]);

  // 주석: 뒤(장비 아래) / 앞(장비 위) 두 겹
  const noteNodes = useMemo(() => noteViewNodes(notes, currentPage, noteSel), [notes, currentPage, noteSel]);

  // 페이지 배경 이미지: 맨 아래 (구역보다 아래)
  const pageBg = pages.find((p) => p.id === currentPage)?.bg;
  const bgNodes = useMemo(() => bgViewNodes(pageBg, currentPage, bgSel), [pageBg, currentPage, bgSel]);

  // 쓰는 포트 (쓰는 포트만 보기용)
  const usedPorts = useMemo(() => usedPortsOf(edges), [edges]);

  const viewNodes = useMemo(
    () => [...bgNodes, ...zoneNodes, ...noteNodes.back, ...deviceViewNodes(nodes, pageNodeIds, racks, trace, elec, specLatest, usedPorts), ...stubViewNodes(offPage, trace), ...noteNodes.front],
    [nodes, pageNodeIds, racks, trace, offPage, bgNodes, zoneNodes, noteNodes, elec, specLatest, usedPorts],
  );

  const viewEdges = useMemo(() => cableViewEdges(edges, nodes, pageNodeIds, offPage, trace, surfaceColor, elec), [edges, nodes, pageNodeIds, offPage, trace, surfaceColor, elec]);

  /** 연결 기호·구역·주석·배경은 장비가 아니라 따로 있는 상태에 반영 */
  const handleNodesChange: typeof onNodesChange = useCallback(
    (changes) => makeNodesChangeHandler({ setStubSizes, setZones, setZoneSel, setNotes, setNoteSel, setPages, setBgSel }, onNodesChange)(changes),
    [onNodesChange],
  );

  /** 범례: 도면에 쓰인 신호만 */
  const usedSignals = useMemo(() => usedSignalsOf(nodes, edges), [nodes, edges]);

  // ── 연결 규칙: 같은 신호 + 입력 포트당 1개 (app/connections) ──
  const isValidConnection: IsValidConnection = useCallback((c) => canConnect(nodes, edges, c as Connection, allowMismatch), [nodes, edges, allowMismatch]);

  const onConnect = useCallback(
    (c: Connection) => { const n = normalizeConnection(nodes, c);
      if (!n) return;
      setEdges((eds) => addEdge<CableEdge>(newCable(n, eds, `e-${Date.now().toString(36)}`, cableFloorRef.current), eds));
    },
    [nodes, setEdges],
  );

  // ── 팔레트 드래그 앤 드롭 ──────────────────
  const onDragOver = useCallback((e: DragEvent) => { e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (e: DragEvent) => { e.preventDefault();
      const t = templates.find((x) => x.key === e.dataTransfer.getData(DND_MIME));
      if (!t) return;
      const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const node = { ...instantiate(t, `n-${Date.now().toString(36)}`, pos.x - 90, pos.y - 20, { ...newDevicePatch(), pageId: currentPage }), selected: true };
      setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), node]);
      setEdges((es) => es.map((x) => (x.selected ? { ...x, selected: false } : x)));
    },
    [templates, screenToFlowPosition, setNodes, setEdges, currentPage],
  );

  // ── 속성 편집 ──────────────────────────────
  const onNodeChange = useCallback(
    (id: string, patch: Partial<DeviceData>) => { setNodes((ns) =>
        ns.map((n) => { if (n.id !== id) return n;
          // 규격 항목을 장비에서 고치면 "덮어씀"으로 기록
          const link = trackOverrides(n.data, patch, specPoolRef.current);
          return { ...n, data: { ...n.data, ...patch, ...(link ? { spec: link } : {}) } };
        }),
      );
      const nextPorts = patch.ports;
      if (nextPorts) {
        // 지운 포트의 케이블은 빼고, 신호가 바뀌면 케이블 신호도 따라감
        setEdges((eds) => reconcileCables(eds, nodes, id, nextPorts, allowMismatch));
        requestAnimationFrame(() => updateNodeInternals(id));
      }
    },
    [setNodes, setEdges, updateNodeInternals, nodes, allowMismatch],
  );

  const onEdgeChange = useCallback(
    (id: string, patch: Partial<CableData>) =>
      setEdges((eds) => eds.map((e) => (e.id === id ? { ...e, data: { ...e.data!, ...patch } } : e))),
    [setEdges],
  );

  const deleteSelected = () => { deleteElements({ nodes: nodes.filter((n) => n.selected), edges: edges.filter((e) => e.selected) });
  };

  const selectEdge = (id: string) => { const e = edges.find((x) => x.id === id);
    const src = nodes.find((n) => n.id === e?.source);
    if (src && src.data.pageId !== currentPage) setCurrentPage(src.data.pageId!);
    setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((es) => es.map((x) => ({ ...x, selected: x.id === id })));
  };

  const selectNode = (id: string, center = false) => { const node = nodes.find((n) => n.id === id);
    const switching = !!node && node.data.pageId !== currentPage;
    if (switching) setCurrentPage(node.data.pageId!);
    setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })));
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    if ((center || switching) && view === 'diagram') setTimeout(() => fitView({ nodes: [{ id }], maxZoom: 1.2, duration: 300, padding: 0.6 }), 80);
  };

  // ── 3D 설치도 ↔ 배선도 ───────────────────────
  const selectedNote = noteSel ? notes.find((n) => n.id === noteSel) : undefined;
  const deselectAll = () => { setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
  };

  // ── 기능별 묶음 (src/app/use*.ts) ────────────
  const st: EditorState = { title, setTitle, meta, setMeta, pages, setPages, racks, setRacks, zones, setZones, notes, setNotes, scenes, setScenes,
    nodes, setNodes, edges, setEdges, docSpecs, setDocSpecs,
    currentPage, setCurrentPage, view, setView, setZoneSel, setNoteSel, setBgSel, setDialog, reportTab, pageNodeIds, pageCounts, canvasRef,
    filePath, setFilePath, fileName, setFileName, libVer, setLibVer, savedJson, setSavedJson, docJson, dirty, fullJson, restoredFrom, history,
    libSpecs, setLibSpecs, specPool, specPoolRef, specLatest, userTemplates, setUserTemplates, settings, newDevicePatch,
    elec, pinmap, terms,
    screenToFlowPosition, fitView, getNodes, getViewport, setViewport, updateNodeInternals,
    notify, deselectAll,
  };
  const { switchPage, stepPage, addPage, renamePage, setPageBg, pickBackground, fitBackground, actualBackground, addZone, updateZone, deleteZone, addNote, updateNote, deleteNote, duplicateNote, deletePage, moveToPage } = useLayers(st);
  const { addRack, updateRack, deleteRack, placeDevice } = useRackOps(st);
  const { copyToUser, updateLibSpecs, registerSpec, publishSpec, unlinkSpec, openSpecApply, saveAsTemplate, saveEquipment, equipmentCategories, deleteUserTemplate } = useLibraryOps(st);
  const { loadFile, save, openFromLibrary, restoreVersion, desktopOnly, guard, newDoc, openSample, openDoc } = useDocFile(st);
  const { exportPng, exportSvg, exportDxf, exportPdf, exportCsv } = useExports(st);

  const revisions = useRevisions(st, save);
  const proj = useProjects(st);
  const curBg = pages.find((p) => p.id === currentPage)?.bg;
  /** 배경 축척으로 이 페이지 케이블 길이 추정 (v1.30) */
  const estimateCableLengths = (slackM: number, overwrite: boolean) => {
    const mm = pages.find((p) => p.id === currentPage)?.bg?.mmPerUnit;
    if (!mm) return;
    const boxes = getNodes()
      .filter((n) => n.type === 'device')
      .map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, w: n.measured?.width ?? n.width ?? 200, h: n.measured?.height ?? n.height ?? 100 }));
    const r = estimateLengths(edges, boxes, mm, { slackM, overwrite });
    if (!r.changed) return notify(tr('추정할 케이블이 없습니다 (이 페이지 두 장비를 잇는 케이블만, 직접 적은 길이는 덮어쓰기를 켜야 바뀜)'));
    setEdges(r.edges);
    notify(tr('케이블 {0}개 길이를 추정했습니다 (≈ 표시, Ctrl+Z로 되돌리기)', { 0: r.changed }));
  };
  /** 언어 바꾸기: 저장 확인 → 환경설정 저장 → 메뉴 언어 → 화면 다시 불러오기 (열던 도면은 다시 엶) */
  const changeLanguage = async (lang: Lang) => {
    if (lang === getLang()) return updateSettings({ ...settings, language: lang });
    if (!(await guard())) return;
    await saveSettingsNow({ ...settings, language: lang });
    rememberLang(lang);
    await desktop?.setLanguage?.(lang).catch(() => {});
    try {
      if (meta.docId) sessionStorage.setItem(REOPEN_KEY, meta.docId);
    } catch {
      /* 무시 */
    }
    reloadUi();
  };
  // ── 보관함 자동 백업 (v1.31) ──
  /** 백업에서 되살리기: 저장 안 한 도면 확인 → 되살리기 → 화면 다시 불러오기 */
  const restoreBackup = async () => {
    if (!desktop?.backup) return desktopOnly();
    if (!(await guard())) return;
    try {
      const r = await desktop.backup.restore(settings.autoBackup);
      if (!r) return;
      try {
        sessionStorage.setItem(RESTORED_KEY, JSON.stringify(r));
      } catch {
        /* 무시 */
      }
      reloadUi();
    } catch (err) {
      alert((err as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  };
  // 되살린 뒤: 빈 도면으로 시작하고 보관함을 열어 고르게 (예전 보관함을 가리키는 도면이 남지 않게)
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(RESTORED_KEY);
      sessionStorage.removeItem(RESTORED_KEY);
    } catch {
      /* 무시 */
    }
    if (!raw || !desktop) return;
    const r = JSON.parse(raw) as { drawings: number; aux: string[] };
    setTimeout(() => {
      newDoc({ skipGuard: true });
      setDialog({ kind: 'library' });
      notify(r.aux.length ? tr('백업에서 되살렸습니다: 도면 {0}개, 장비 라이브러리·환경설정 포함', { 0: r.drawings }) : tr('백업에서 되살렸습니다: 도면 {0}개', { 0: r.drawings }));
    }, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 자동 백업 실패 알림 (USB·NAS 폴더에 못 쓸 때, 같은 실패는 한 번만)
  useEffect(() => desktop?.backup?.onFailed((m) => notify(tr('자동 백업 실패: {0}', { 0: m }))), [notify]);
  // 언어를 바꿔 다시 불러왔으면 열던 도면을 다시 엶
  useEffect(() => {
    let id: string | null = null;
    try {
      id = sessionStorage.getItem(REOPEN_KEY);
      sessionStorage.removeItem(REOPEN_KEY);
    } catch {
      /* 무시 */
    }
    if (id && desktop) setTimeout(() => openFromLibrary(id!), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  cableFloorRef.current = proj.cableFloor;
  /** 보관함에서 "이 프로젝트에 새 도면" */
  const newInProject = async (projectId: string) => {
    if (!(await guard())) return;
    setDialog(null);
    await newDoc({ skipGuard: true });
    setTimeout(() => proj.assignProject(projectId, undefined, { force: true, quiet: true, fresh: true }), 0);
  };

  // ── 단종 기종 장비 알림 · 대체 기종으로 바꾸기 ────────────
  const discDevices = useMemo(() => discontinuedDevices(nodes, specLatest), [nodes, specLatest]);
  const discKey = discDevices.map((x) => x.node.id).join(',');
  const [discDismissed, setDiscDismissed] = useState('');
  const replaceDiscontinued = () => {
    const todo = discDevices.filter((x) => x.replacement);
    if (!todo.length) return;
    const lines = [...new Set(todo.map((x) => `${x.spec.title} → ${x.replacement!.title}`))];
    if (!confirm(tr('단종 기종 장비 {0}대를 대체 기종으로 바꿀까요?\n{1}\n\n포트 이름·신호가 같은 케이블은 그대로 옮기고, 짝이 없는 케이블은 풀립니다. (Ctrl+Z로 되돌리기)', { 0: todo.length, 1: lines.join('\n') }))) return;
    let es = edges;
    let dropped = 0;
    const next = new Map<string, DeviceNodeT>();
    for (const x of todo) {
      const r = applySpec(x.node, x.replacement!, es, false);
      next.set(x.node.id, r.node);
      es = r.edges;
      dropped += r.dropped;
    }
    setNodes((ns) => ns.map((n) => next.get(n.id) ?? n));
    setEdges(es);
    requestAnimationFrame(() => updateNodeInternals([...next.keys()]));
    notify(tr('단종 기종 장비 {0}대를 대체 기종으로 바꿨습니다{1}', { 0: todo.length, 1: dropped ? tr(' · 짝이 없어 풀린 케이블 {0}개', { 0: dropped }) : '' }));
  };

  // ── 장비 라이브러리 묶음 (.wdlib) ────────────
  const loadLibraryContent = async (): Promise<LibraryContent> => ({
    templates: userTemplates,
    specs: libSpecs,
    connectors: await loadUserConnectors(),
    tableTypes: settings.tableTypes,
  });
  const applyLibraryContent = async (next: LibraryContent, parts: BundlePart[]) => {
    // 예전 템플릿은 장비 라이브러리 규격으로 바꿔 넣음
    let specs = parts.includes('specs') ? next.specs : libSpecs;
    if (parts.includes('templates') && next.templates.length) specs = templatesToSpecs(next.templates, specs).specs;
    if (parts.includes('specs') || parts.includes('templates')) await updateLibSpecs(specs);
    if (parts.includes('connectors')) await saveUserConnectors(next.connectors);
    if (parts.includes('tableTypes')) updateSettings({ ...settings, tableTypes: next.tableTypes });
  };

  // ── 패치 ───────────────────────────────────
  const renumberPatch = () => { const r = renumberPatchChains(nodes, edges);
    if (r.changed) setEdges(r.edges);
    notify(r.changed ? tr('패치 경로 케이블 {0}개의 번호를 정리했습니다', { 0: r.changed }) : tr('정리할 패치 경로가 없습니다'));
  };

  // ── CSV로 도면 만들기 ───────────────────────
  const importCsv = async () => { const f = await openBytes(tr('케이블 목록 CSV로 도면 만들기'), '.csv,.txt,text/csv', [{ name: tr('CSV (쉼표/탭 구분)'), extensions: ['csv', 'txt'] }]);
    if (!f) return;
    try { const pageId = `p-${Date.now().toString(36)}`;
      const r = importCableCsv(decodeText(f.bytes), nodes, edges, pageId, cableFloorRef.current);
      const skippedText = r.stats.skipped.slice(0, 12).map((x) => tr('  {0}행: {1}', { 0: x.line, 1: x.reason })).join('\n');
      if (r.stats.cables === 0) { alert(tr('가져올 케이블이 없습니다.\n{0}', { 0: skippedText }));
        return;
      }
      let newNodes = r.newNodes;
      if (newNodes.length) {
        // 새 장비는 새 페이지에 자동 정렬
        const { autoLayout } = await import('./lib/layout');
        const ids = new Set(newNodes.map((n) => n.id));
        const sized = newNodes.map((n) => { const rows = Math.max(n.data.ports.filter((p) => p.dir === 'in').length, n.data.ports.filter((p) => p.dir === 'out').length);
          return { ...n, measured: { width: 180, height: 34 + rows * 18 } };
        });
        const pos = await autoLayout(sized, r.edges.filter((e) => ids.has(e.source) && ids.has(e.target)));
        newNodes = newNodes.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n));
        setPages((ps) => [...ps, { id: pageId, name: f.name.replace(/\.[^.]+$/, '') }]);
      }
      const updated = new Map(r.updatedNodes.map((n) => [n.id, n]));
      setNodes((ns) => [...ns.map((n) => ({ ...(updated.get(n.id) ?? n), selected: false })), ...newNodes]);
      setEdges((es) => [...es.map((e) => (e.selected ? { ...e, selected: false } : e)), ...r.edges]);
      if (newNodes.length) { setCurrentPage(pageId);
        setTimeout(() => fitView({ padding: 0.08 }), 120);
      }
      requestAnimationFrame(() => updateNodeInternals([...updated.keys()]));
      const summary = tr('CSV에서 케이블 {0}개를 만들었습니다 (새 장비 {1}대{2})', { 0: r.stats.cables, 1: r.stats.created, 2: r.stats.reused ? tr(', 기존 장비 {0}대 사용', { 0: r.stats.reused }) : '' });
      if (r.stats.skipped.length) alert(tr('{0}\n\n건너뛴 행 {1}개:\n{2}', { 0: summary, 1: r.stats.skipped.length, 2: skippedText }));
      else notify(summary);
    } catch (err) { alert(tr('CSV 가져오기 실패: {0}', { 0: (err as Error).message }));
    }
  };

  // ── 장비 빠른 추가 / 교체 ───────────────────
  const openQuickAdd = (clientX?: number, clientY?: number) => { const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return;
    const cx = clientX ?? box.left + box.width / 2 - 160;
    const cy = clientY ?? box.top + box.height / 3;
    const x = Math.min(Math.max(8, cx - box.left), box.width - 336);
    const y = Math.min(Math.max(8, cy - box.top), box.height - 360);
    setQuick({ mode: 'add', x, y, flow: screenToFlowPosition({ x: clientX ?? box.left + box.width / 2, y: clientY ?? box.top + box.height / 2 }) });
  };

  const onCanvasDoubleClick = (e: React.MouseEvent) => { const t = e.target as HTMLElement;
    if ((t.closest('.react-flow__pane') || t.closest('.react-flow__node-zone')) && !t.closest('.zone__label') && view === 'diagram') openQuickAdd(e.clientX, e.clientY);
  };

  const quickPick = (t: DeviceTemplate) => { const q = quick;
    setQuick(null);
    if (!q) return;
    if (q.mode === 'add') { const pos = q.flow ?? { x: 0, y: 0 };
      const node = { ...instantiate(t, `n-${Date.now().toString(36)}`, Math.round((pos.x - 90) / 10) * 10, Math.round((pos.y - 20) / 10) * 10, { ...newDevicePatch(), pageId: currentPage }), selected: true };
      setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), node]);
      setEdges((es) => es.map((x) => (x.selected ? { ...x, selected: false } : x)));
      return;
    }
    if (!selectedNode) return;
    const r = swapDevice(selectedNode, t, edges);
    setNodes((ns) => ns.map((n) => (n.id === r.node.id ? { ...r.node, selected: true } : n)));
    setEdges(r.edges);
    requestAnimationFrame(() => updateNodeInternals(r.node.id));
    notify(tr('{0}(으)로 교체: 연결 {1}개 유지{2}', { 0: t.defaults.model, 1: r.kept, 2: r.dropped ? tr(', {0}개 해제', { 0: r.dropped }) : '' }));
  };

  // ── 자동 정렬 ──────────────────────────────
  const runAutoLayout = async () => { const pn = nodes.filter((n) => pageNodeIds.has(n.id));
    if (pn.length === 0) return;
    try {
      // ELK(약 1.4MB)는 처음 정렬할 때만 불러옴
      const { autoLayout } = await import('./lib/layout');
      const pos = await autoLayout(pn, edges.filter((e) => pageNodeIds.has(e.source) && pageNodeIds.has(e.target)));
      setNodes((ns) => ns.map((n) => (pos.has(n.id) ? { ...n, position: pos.get(n.id)! } : n)));
      setTimeout(() => fitView({ padding: 0.08, duration: 300 }), 50);
      notify(tr('자동 정렬했습니다 (Ctrl+Z로 되돌리기)'));
    } catch (err) { alert(tr('자동 정렬 실패: {0}', { 0: (err as Error).message }));
    }
  };


  // ── 복사 / 붙여넣기 ─────────────────────────
  const copy = () => { const n = copySelection(nodes, edges);
    if (n) notify(tr('장비 {0}개를 복사했습니다', { 0: n }));
    return n;
  };
  const paste = () => { const p = buildPaste(edges, cableFloorRef.current);
    if (!p) return;
    const pasted = p.nodes.map((n) => ({ ...n, data: { ...n.data, pageId: currentPage } }));
    setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), ...pasted]);
    setEdges((es) => [...es.map((e) => (e.selected ? { ...e, selected: false } : e)), ...p.edges]);
  };
  const cut = () => { if (copy()) deleteSelected();
  };
  const duplicate = () => { if (copySelection(nodes, edges)) paste();
  };
  const selectAll = () => { setNodes((ns) => ns.map((n) => ({ ...n, selected: pageNodeIds.has(n.id) })));
    setEdges((es) => es.map((e) => ({ ...e, selected: pageNodeIds.has(e.source) && pageNodeIds.has(e.target) })));
  };

  /** 입력칸에 포커스가 있으면 글자 편집, 아니면 도면 편집 */
  const editOr = (cmd: EditCommand, fn: () => unknown) => () => { if (isTyping()) { if (desktop) desktop.nativeEdit(cmd);
      else document.execCommand(cmd);
      return;
    }
    fn();
  };




  // 메뉴/단축키에서 항상 최신 상태의 함수를 부르도록 ref에 보관
  const commands = useRef<Record<MenuCommand, () => unknown>>(null!);
  commands.current = { new: newDoc,
    open: openDoc,
    save: () => save(),
    saveAs: () => save(true),
    library: () => (desktop ? setDialog({ kind: 'library' }) : desktopOnly()),
    connectors: () => setDialog({ kind: 'connectors' }),
    registerDevice: () => setDialog({ kind: 'equipment' }),
    settings: () => setDialog({ kind: 'settings' }),
    specs: () => setDialog({ kind: 'specs' }),
    wireNumbers: () => setDialog({ kind: 'wires' }),
    versions: () => (desktop ? setDialog({ kind: 'versions' }) : desktopOnly()),
    revisions: revisions.open,
    libraryBundle: () => setDialog({ kind: 'bundle' }),
    saveVersion: () => (desktop ? setDialog({ kind: 'versions', focus: true }) : desktopOnly()),
    restoreBackup: () => restoreBackup(),
    libraryBackup: async () => { if (!desktop) return desktopOnly();
      try { const p = await desktop.library.backup();
        if (p) notify(tr('보관함을 백업했습니다: {0}', { 0: baseName(p) }));
      } catch (err) { alert((err as Error).message);
      }
    },
    sample: openSample,
    exportPng,
    exportCsv,
    exportPdf,
    toggleCables: () => setShowCables((v) => !v),
    toggleLeft: () => togglePanel('left'),
    toggleRight: () => togglePanel('right'),
    toggleAllPanels,
    'save-and-close': async () => (await save()) && desktop?.closeWindow(),
    // 예전 메뉴 (템플릿 가져오기·내보내기) → 장비 라이브러리 묶음 창
    importTemplates: () => setDialog({ kind: 'bundle' }),
    exportTemplates: () => setDialog({ kind: 'bundle' }),
    autoLayout: runAutoLayout,
    quickAdd: () => !isTyping() && view === 'diagram' && openQuickAdd(),
    viewDiagram: () => setView('diagram'),
    viewRack: () => setView('rack'),
    importCsv,
    exportSvg,
    exportDxf,
    renumberPatch,
    addZone,
    nextPage: () => stepPage(1),
    prevPage: () => stepPage(-1),
    addPage,
    undo: editOr('undo', history.undo),
    redo: editOr('redo', history.redo),
    cut: editOr('cut', () => cut()),
    copy: editOr('copy', () => copy()),
    paste: editOr('paste', () => paste()),
    selectAll: editOr('selectAll', () => selectAll()),
    duplicate: () => !isTyping() && duplicate(),
    // 3D 설치도에서는 Delete = 테이블에서 빼기 (3D 화면이 처리)
    delete: () => !isTyping() && deleteSelected(),
  };

  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      let cmd: MenuCommand | undefined;
      // 데스크톱은 파일 단축키를 메뉴가 처리
      if (!isDesktop) cmd = k === 's' ? (e.shiftKey ? 'saveAs' : 'save') : k === 'o' ? 'open' : k === 'p' ? 'exportPdf' : k === 'r' && e.shiftKey ? 'revisions' : undefined;
      // 바 접기 (브라우저판): Ctrl+L / Ctrl+Shift+[ ] \
      if (!isDesktop && !cmd) cmd = k === 'l' && !e.shiftKey ? 'toggleCables' : !e.shiftKey ? undefined : e.code === 'BracketLeft' ? 'toggleLeft' : e.code === 'BracketRight' ? 'toggleRight' : e.code === 'Backslash' ? 'toggleAllPanels' : undefined;
      // 입력칸에서는 글자 편집 그대로
      if (!cmd && !isTyping()) { const map: Record<string, MenuCommand> = { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', c: 'copy', x: 'cut', v: 'paste', d: 'duplicate', a: 'selectAll', k: 'quickAdd', pagedown: 'nextPage', pageup: 'prevPage' };
        cmd = map[k];
      }
      if (cmd) { e.preventDefault();
        commands.current[cmd]();
      }
    };
    window.addEventListener('keydown', onKey);

    if (!desktop) return () => window.removeEventListener('keydown', onKey);
    // 탐색기에서 .wdg 파일을 더블클릭해 실행한 경우
    desktop.getInitialFile().then((f) => f && loadFile(f));
    const offMenu = desktop.onMenu((cmd) => commands.current[cmd]?.());
    const offOpen = desktop.onOpenFile(async (f) => f && (await guard()) && loadFile(f));
    return () => { window.removeEventListener('keydown', onKey);
      offMenu();
      offOpen();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (isDesktop || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const rows = useMemo(() => cableRows(nodes, edges, pages), [nodes, edges, pages]);
  const devRows = useMemo(() => deviceRows(nodes, racks, pages), [nodes, racks, pages]);
  const patches = useMemo(() => patchRows(nodes, edges), [nodes, edges]);
  const hasPatch = useMemo(() => nodes.some((n) => n.data.passthrough), [nodes]);

  useEffect(() => writePref(PREF_MISMATCH, allowMismatch), [allowMismatch]);

  return (
    <div className={`app${panels.left ? ' app--left-off' : ''}${panels.right ? ' app--right-off' : ''}`}>
      <Toolbar
        title={title}
        onTitle={setTitle}
        fileName={fileName}
        filePath={filePath}
        libVer={libVer}
        dirty={dirty}
        view={view}
        onView={setView}
        rackCount={racks.length}
        sceneCount={liveScenes.length}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={history.undo}
        onRedo={history.redo}
        onNew={() => newDoc()}
        onLibrary={() => setDialog({ kind: 'library' })}
        onOpen={openDoc}
        onSave={() => save()}
        onSaveAs={() => save(true)}
        onVersions={() => setDialog({ kind: 'versions' })}
        onAutoLayout={runAutoLayout}
        onAddZone={addZone}
        onAddNote={addNote}
        bg={pageBg}
        pageName={pages.find((p) => p.id === currentPage)?.name ?? ''}
        onPickBg={pickBackground}
        onBgChange={(patch) => { setPageBg(patch);
          if (patch.locked) setBgSel(false);
        }}
        onFitBg={fitBackground}
        onActualBg={actualBackground}
        onScaleBg={() => { setBgSel(false);
          setScaleMode(true);
        }}
        onClearScaleBg={() => { setPageBg({ mmPerUnit: undefined });
          notify(tr('축척을 지웠습니다'));
        }}
        onEstimate={estimateCableLengths}
        onRemoveBg={() => { setPageBg(null);
          setBgSel(false);
          notify(tr('배경 이미지를 뺐습니다 (Ctrl+Z로 되돌리기)'));
        }}
        onConnectors={() => setDialog({ kind: 'connectors' })}
        onSpecs={() => setDialog({ kind: 'specs' })}
        specOutdated={specOutdated}
        onSettings={() => setDialog({ kind: 'settings' })}
        onSample={openSample}
        onPng={exportPng}
        onSvg={exportSvg}
        onDxf={exportDxf}
        onPdf={exportPdf}
        paper={meta.paper}
      />

      <Palette
        templates={paletteTemplates}
        categories={paletteCategories}
        onSettings={() => setDialog({ kind: 'settings', tab: 'devices' })}
        onLibrary={() => setDialog({ kind: 'bundle' })}
        onManage={() => setDialog({ kind: 'specs' })}
        onDeleteUser={deleteUserTemplate}
        onRegister={() => setDialog({ kind: 'equipment' })}
        onEditUser={(key) => setDialog({ kind: 'equipment', key })}
      />

      <main className="stage">
        <div className="canvas" ref={canvasRef} onDrop={onDrop} onDragOver={onDragOver} onDoubleClick={onCanvasDoubleClick}>
          {view === 'diagram' && curBg?.mmPerUnit && !scaleMode && <ScaleBar mmPerUnit={curBg.mmPerUnit} />}
          {view === 'diagram' && scaleMode && curBg && (
            <ScaleTool
              bg={curBg}
              onCancel={() => setScaleMode(false)}
              onApply={(mm) => { setPageBg({ mmPerUnit: mm });
                setScaleMode(false);
                notify(tr('축척을 맞췄습니다: 1칸 = {0}. 배경 ▾에서 케이블 길이를 추정할 수 있습니다', { 0: fmtMm(mm) }));
              }}
            />
          )}
          <button className={`edge-btn edge-btn--left${panels.left ? ' is-off' : ''}`} onClick={() => togglePanel('left')} title={tr('장비 목록 {0} (Ctrl+Shift+[)', { 0: panels.left ? tr('펴기') : tr('접기') })} aria-label={tr('장비 목록 {0}', { 0: panels.left ? tr('펴기') : tr('접기') })}>
            {panels.left ? <><span>›</span><small>{tr('장비')}</small></> : '‹'}
          </button>
          <button className={`edge-btn edge-btn--right${panels.right ? ' is-off' : ''}`} onClick={() => togglePanel('right')} title={tr('속성 {0} (Ctrl+Shift+])', { 0: panels.right ? tr('펴기') : tr('접기') })} aria-label={tr('속성 {0}', { 0: panels.right ? tr('펴기') : tr('접기') })}>
            {panels.right ? <><span>‹</span><small>{tr('속성')}</small></> : '›'}
          </button>
          <button className={`edge-btn edge-btn--bottom${showCables ? '' : ' is-off'}`} onClick={() => setShowCables((v) => !v)} title={tr('목록 {0} (Ctrl+L)', { 0: showCables ? tr('접기') : tr('펴기') })} aria-label={tr('목록 {0}', { 0: showCables ? tr('접기') : tr('펴기') })}>
            {showCables ? '⌄' : <><span>⌃</span><small>{tr('목록')}</small></>}
          </button>
          {discDevices.length > 0 && discDismissed !== discKey && (
            <div className="disc-banner" role="status">
              <span>{tr('⚠ 단종 기종 장비 {0}대{1}', { 0: discDevices.length, 1: discDevices.some((x) => x.replacement) ? tr(' · 대체 기종 있음 {0}대', { 0: discDevices.filter((x) => x.replacement).length }) : '' })}</span>
              {discDevices.some((x) => x.replacement) && <button className="btn btn--sm btn--primary" onClick={replaceDiscontinued}>{tr('대체 기종으로 바꾸기')}</button>}
              <button className="btn btn--sm" onClick={() => { const n = discDevices[0].node; setCurrentPage(n.data.pageId ?? currentPage); selectNode(n.id); }} title={tr('첫 장비로 이동')}>{tr('장비 보기')}</button>
              <button className="icon-btn" onClick={() => setDiscDismissed(discKey)} aria-label={tr('알림 닫기')}>×</button>
            </div>
          )}
          <ReactFlow
            nodes={viewNodes as unknown as DeviceNodeT[]}
            edges={viewEdges}
            nodeTypes={nodeTypes}
            onNodesChange={handleNodesChange}
            onNodeClick={(_e, n) => {
              // 연결 기호 클릭 → 반대쪽 장비가 있는 페이지로 이동
              const x = n as unknown as OffPageNodeT;
              if (x.type === 'offpage') selectNode(x.data.targetNodeId, true);
            }}
            onEdgesChange={onEdgesChange as never}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={view === 'diagram' ? ['Delete', 'Backspace'] : null}
            multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
            selectionKeyCode="Shift"
            snapToGrid={settings.snapToGrid}
            snapGrid={[10, 10]}
            minZoom={0.2}
            zoomOnDoubleClick={false}
            fitView
            fitViewOptions={{ padding: 0.08 }}
            connectionLineStyle={{ stroke: '#64748b', strokeWidth: 2, strokeDasharray: '4 3' }}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} />
            <Controls showInteractive={false} />
            {settings.showMinimap && <MiniMap pannable zoomable nodeStrokeWidth={2} nodeColor="var(--minimap-node)" maskColor="var(--minimap-mask)" />}
          </ReactFlow>

          <div className="legend">
            {usedSignals.map((s) => (
              <span key={s.id}>
                <i style={s.dashed ? { height: 0, borderTop: `2px dashed ${s.color}` } : { background: s.color }} />
                {s.label}
              </span>
            ))}
            <label className="toggle">
              <input type="checkbox" checked={tracePath} onChange={(e) => setTracePath(e.target.checked)} />{' '}{tr('신호 경로 강조')}</label>
            <label className="toggle" title={tr('켜면 HDMI→SDI처럼 다른 신호끼리도 연결하고 \'변환기 필요\'로 표시합니다')}>
              <input type="checkbox" checked={allowMismatch} onChange={(e) => setAllowMismatch(e.target.checked)} />{' '}{tr('다른 신호 연결 허용')}</label>
            <span className="view-seg" title={tr('이 페이지 장비 모두의 표시 크기 (장비를 선택했으면 선택한 장비만)')}>{tr('장비 표시')}{([['full', tr('전체')], ['compact', tr('간단')], ['icon', tr('아이콘')]] as [DeviceView, string][]).map(([v, label]) => (
                <button key={v} className={pageView === v ? 'is-on' : ''} data-view={v} onClick={() => setDeviceView(v)}>{label}</button>
              ))}
            </span>
            {!showCables && <button className="btn btn--sm" onClick={() => setShowCables(true)}>{tr('목록')}</button>}
          </div>
          {selDevices.length >= 2 && view === 'diagram' && (
            <ArrangeBar
              count={selDevices.length}
              view={commonView(selDevices)}
              onAlign={(m) => applyMoves(alignBoxes(selBoxes(), m))}
              onDistribute={(a) => applyMoves(distributeBoxes(selBoxes(), a))}
              onArrange={(m) => applyMoves(arrangeBoxes(selBoxes(), m))}
              onView={(v) => setDeviceView(v)}
            />
          )}

          {dialog?.kind === 'library' && desktop && (
            <LibraryDialog
              api={desktop.library}
              currentId={meta.docId}
              onOpen={openFromLibrary}
              onImportFile={() => { setDialog(null);
                openDoc();
              }}
              onClose={() => { setDialog(null);
                proj.reloadProjects();
                proj.refreshCables();
              }}
              notify={notify}
              onNewInProject={newInProject}
            />
          )}
          {dialog?.kind === 'connectors' && <ConnectorLibrary onClose={() => setDialog(null)} notify={notify} />}
          {dialog?.kind === 'settings' && (
            <SettingsDialog
              settings={settings}
              templates={templates}
              initialTab={dialog.tab}
              onChange={updateSettings}
              onLanguage={changeLanguage}
              onRestoreBackup={() => { setDialog(null); restoreBackup(); }}
              onRegister={() => setDialog({ kind: 'equipment' })}
              onEditUser={(key) => setDialog({ kind: 'equipment', key })}
              onDeleteUser={deleteUserTemplate}
              onCopyToUser={copyToUser}
              onOpenSpecs={() => setDialog({ kind: 'specs' })}
              onOpenBundle={() => setDialog({ kind: 'bundle' })}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog?.kind === 'bundle' && <LibraryBundleDialog load={loadLibraryContent} onApply={applyLibraryContent} notify={notify} onClose={() => setDialog(null)} />}
          {dialog?.kind === 'equipment' && (
            <EquipmentDialog
              editing={dialog.key ? templates.find((t) => t.key === dialog.key) : undefined}
              maker={dialog.key ? specLatest.get(specIdOfKey(dialog.key) ?? '')?.maker : undefined}
              initial={dialog.fromNode ? (() => { const n = nodes.find((x) => x.id === dialog.fromNode); return n ? templateFromNode(n) : undefined; })() : undefined}
              categories={equipmentCategories}
              exists={(name, model) => [...specLatest.values()].some((x) => (x.name || x.title) === name && (x.data.model ?? '') === model)}
              onSave={saveEquipment}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog?.kind === 'specs' && (
            <SpecLibraryDialog
              title={title}
              specs={libSpecs}
              docSpecs={usedSpecs}
              nodes={nodes}
              pageName={pageName}
              onChange={updateLibSpecs}
              onUpdateDevices={(ids) => openSpecApply(ids)}
              onSelectDevice={(id) => { setDialog(null);
                selectNode(id, true);
              }}
              notify={notify}
              onClose={() => setDialog(null)}
              onOpenBundle={() => setDialog({ kind: 'bundle' })}
            />
          )}
          {dialog?.kind === 'specApply' && (
            <SpecApplyDialog
              nodes={nodes}
              edges={edges}
              pool={specPool}
              initial={dialog.initial}
              candidates={dialog.candidates}
              pageName={pageName}
              onApply={(r) => {
                // 랙 높이가 바뀌어 랙 범위를 넘거나 다른 장비와 겹치면 랙 배치만 해제
                const changed = new Set(r.nodes.filter((n, i) => n !== nodes[i]).map((n) => n.id));
                const { nodes: fixed, unracked } = fixRackConflicts(r.nodes, changed, racks);
                setNodes(fixed);
                setEdges(r.edges);
                setDialog(null);
                requestAnimationFrame(() => updateNodeInternals(fixed.map((n) => n.id)));
                notify(
                  tr('장비 {0}대에 규격을 적용했습니다{1}{2}. Ctrl+Z로 되돌릴 수 있습니다', { 0: r.count, 1: r.dropped ? tr(' (케이블 {0}개 끊김)', { 0: r.dropped }) : '', 2: unracked ? tr(' · 랙 높이가 바뀌어 자리가 겹친 {0}대는 랙에서 뺐습니다', { 0: unracked }) : '' }),
                );
              }}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog?.kind === 'wires' && (
            <WireNumberDialog
              title={title}
              nodes={nodes}
              edges={edges}
              onApply={(r) => { setNodes(r.nodes);
                setEdges(r.edges);
                setDialog(null);
                notify(tr('선 번호 {0}개를 매겼습니다 (Ctrl+Z로 되돌리기)', { 0: r.changed }));
              }}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog?.kind === 'versions' && desktop && (
            <VersionsDialog
              api={desktop.library}
              docId={meta.docId}
              title={title}
              current={() => JSON.parse(fullJson()) as DiagramDoc}
              currentVer={libVer}
              dirty={dirty}
              focusComment={dialog.focus}
              onSave={(comment) => save(false, comment)}
              onRestore={restoreVersion}
              onClose={() => setDialog(null)}
              onRevisions={revisions.open}
            />
          )}
          {dialog?.kind === 'revisions' && (
            <RevisionDialog
              meta={meta}
              autoSave={!!desktop}
              suggest={revisions.suggest}
              onIssue={revisions.issue}
              onChange={revisions.change}
              onClose={() => setDialog(null)}
              defaults={proj.project?.titleDefaults}
            />
          )}
          {quick && <QuickAdd mode={quick.mode} templates={paletteTemplates} x={quick.x} y={quick.y} onPick={quickPick} onClose={() => setQuick(null)} />}

          {view === 'rack' && (
            <RackView
              racks={racks}
              nodes={nodes}
              selectedId={selectedNode?.id}
              onAddRack={addRack}
              onUpdateRack={updateRack}
              onDeleteRack={deleteRack}
              onPlace={(id, rackId, u) => placeDevice(id, rackId, u)}
              onUnplace={(id) => placeDevice(id, null, null)}
              onSelect={(id) => selectNode(id)}
            />
          )}


          {toast && <div className="toast" key={toast.id} role="status">{toast.msg}</div>}
        </div>

        {view === 'diagram' && (
          <PageTabs pages={pages} current={currentPage} counts={pageCounts} onSelect={switchPage} onAdd={addPage} onRename={renamePage} onDelete={deletePage} />
        )}

        {showCables && (
          <ReportPanel
            tab={reportTab}
            onTab={setReportTab}
            cables={rows}
            devices={devRows}
            patches={patches}
            elec={elec}
            pinmap={pinmap}
            terms={terms}
            onWireNumbers={() => setDialog({ kind: 'wires' })}
            showPatch={hasPatch}
            onRenumberPatch={renumberPatch}
            selectedEdgeId={selectedEdge?.id}
            selectedNodeId={selectedNode?.id}
            onSelectEdge={selectEdge}
            onSelectNode={(id) => selectNode(id, true)}
            onExport={exportCsv}
            onClose={() => setShowCables(false)}
          />
        )}
      </main>

      {selectedNote && selNodes.length + selEdges.length === 0 ? (
        <NoteForm note={selectedNote} onChange={updateNote} onDelete={deleteNote} onDuplicate={duplicateNote} />
      ) : (
      <PropertyPanel
        dark={darkUi}
        specSlot={ selectedNode ? (
            <SpecSection
              key={selectedNode.id}
              node={selectedNode}
              linked={selectedNode.data.spec ? findSpec(specPool, selectedNode.data.spec.id, selectedNode.data.spec.ver) : undefined}
              latest={selectedNode.data.spec ? specLatest.get(selectedNode.data.spec.id) : undefined}
              inLibrary={!!selectedNode.data.spec && libIds.has(selectedNode.data.spec.id)}
              sameCount={selectedNode.data.spec ? nodes.filter((n) => n.data.spec?.id === selectedNode.data.spec!.id).length : 0}
              onRegister={(m) => registerSpec(selectedNode.id, m)}
              onPublish={() => publishSpec(selectedNode.id)}
              onApply={() => openSpecApply([selectedNode.data.spec!.id], selectedNode.id)}
              onUnlink={() => unlinkSpec(selectedNode.id)}
              onOpenLibrary={() => setDialog({ kind: 'specs' })}
            />
          ) : undefined
        }
        node={selectedNode}
        edge={selectedEdge}
        selection={{ nodes: selNodes.length, edges: selEdges.length }}
        nodes={nodes}
        meta={meta}
        racks={racks}
        pages={pages}
        zone={zoneSel ? zones.find((z) => z.id === zoneSel) : undefined}
        onZoneChange={updateZone}
        onZoneDelete={deleteZone}
        onMovePage={moveToPage}
        onRenumberPatch={renumberPatch}
        allowMismatch={allowMismatch}
        onPlace={(id, rackId, u, h) => placeDevice(id, rackId, u, h)}
        onSwap={() => { const box = canvasRef.current?.getBoundingClientRect();
          if (box) setQuick({ mode: 'swap', x: Math.max(8, box.width - 344), y: 56 });
        }}
        onMetaChange={(patch) => setMeta((m) => ({ ...m, ...patch }))}
        onRevisions={revisions.open}
        projectSlot={desktop ? { projects: proj.projects, project: proj.project, conflicts: proj.conflicts, onAssign: proj.assignProject, onFix: () => proj.fixConflicts(), onManage: () => setDialog({ kind: 'library' }) } : undefined}
        onNodeChange={onNodeChange}
        onEdgeChange={onEdgeChange}
        onSaveTemplate={saveAsTemplate}
        onRegisterFrom={(n) => setDialog({ kind: 'equipment', fromNode: n.id })}
        onDuplicate={duplicate}
        onDelete={deleteSelected}
      />
      )}
    </div>
  );
}

export default function App() { return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}
