/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 편집 화면(App)의 상태 목록. 기능별 훅은 이 중 필요한 것만 Pick 해서 받음
 */
import type { useReactFlow, useUpdateNodeInternals } from '@xyflow/react';
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import type { SettingsTab } from '../components/SettingsDialog';
import type { ReportTab } from '../components/ReportPanel';
import type { electricalReport, pinmapRows } from '../lib/electrical';
import type { terminalRows } from '../lib/terminals';
import type { useHistory } from '../lib/history';
import type { AppSettings } from '../lib/settings';
import type { DeviceTemplate } from '../templates';
import type { CableEdge, DeviceData, DeviceNode as DeviceNodeT, DeviceSpec, DiagramMeta, Note, Page, Rack, Scene, Zone } from '../types';

type Set<T> = Dispatch<SetStateAction<T>>;
type Flow = ReturnType<typeof useReactFlow<DeviceNodeT, CableEdge>>;

/** 떠 있는 창 */
export type DialogState =
  | null
  | { kind: 'library' }
  | { kind: 'versions'; focus?: boolean }
  | { kind: 'connectors' }
  | { kind: 'wires' }
  | { kind: 'specs' }
  | { kind: 'specApply'; initial: string[]; candidates: string[] }
  | { kind: 'equipment'; key?: string; fromNode?: string }
  | { kind: 'settings'; tab?: SettingsTab }
  | { kind: 'revisions' }
  | { kind: 'bundle' };

export type ViewMode = 'diagram' | 'rack';

export interface EditorState {
  // 문서
  title: string;
  setTitle: Set<string>;
  meta: DiagramMeta;
  setMeta: Set<DiagramMeta>;
  pages: Page[];
  setPages: Set<Page[]>;
  racks: Rack[];
  setRacks: Set<Rack[]>;
  zones: Zone[];
  setZones: Set<Zone[]>;
  notes: Note[];
  setNotes: Set<Note[]>;
  scenes: Scene[];
  setScenes: Set<Scene[]>;
  nodes: DeviceNodeT[];
  setNodes: Set<DeviceNodeT[]>;
  edges: CableEdge[];
  setEdges: Set<CableEdge[]>;
  docSpecs: DeviceSpec[];
  setDocSpecs: Set<DeviceSpec[]>;
  // 화면
  currentPage: string;
  setCurrentPage: Set<string>;
  view: ViewMode;
  setView: Set<ViewMode>;
  setZoneSel: Set<string | null>;
  setNoteSel: Set<string | null>;
  setBgSel: Set<boolean>;
  setDialog: Set<DialogState>;
  reportTab: ReportTab;
  pageNodeIds: globalThis.Set<string>;
  pageCounts: Record<string, number>;
  canvasRef: RefObject<HTMLDivElement | null>;
  // 파일
  filePath: string | null;
  setFilePath: Set<string | null>;
  fileName: string | null;
  setFileName: Set<string | null>;
  libVer: number | null;
  setLibVer: Set<number | null>;
  savedJson: string;
  setSavedJson: Set<string>;
  docJson: string;
  dirty: boolean;
  fullJson: () => string;
  restoredFrom: MutableRefObject<number | null>;
  history: ReturnType<typeof useHistory>;
  // 라이브러리·설정
  libSpecs: DeviceSpec[];
  setLibSpecs: Set<DeviceSpec[]>;
  specPool: DeviceSpec[];
  specPoolRef: MutableRefObject<DeviceSpec[]>;
  specLatest: Map<string, DeviceSpec>;
  userTemplates: DeviceTemplate[];
  setUserTemplates: Set<DeviceTemplate[]>;
  settings: AppSettings;
  newDevicePatch: () => Partial<DeviceData>;
  // 점검 결과
  elec: ReturnType<typeof electricalReport>;
  pinmap: ReturnType<typeof pinmapRows>;
  terms: ReturnType<typeof terminalRows>;
  // React Flow
  screenToFlowPosition: Flow['screenToFlowPosition'];
  fitView: Flow['fitView'];
  getNodes: Flow['getNodes'];
  getViewport: Flow['getViewport'];
  setViewport: Flow['setViewport'];
  updateNodeInternals: ReturnType<typeof useUpdateNodeInternals>;
  // 공용 동작
  notify: (msg: string) => void;
  deselectAll: () => void;
}
