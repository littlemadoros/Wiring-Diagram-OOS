/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { Edge, Node } from '@xyflow/react';

/** 신호 종류 id (src/signals.ts 의 SIGNAL_DEFS) */
export type Signal = string;
/** in: 입력, out: 출력, io: 양방향 (통신·하네스 커넥터) */
export type PortDir = 'in' | 'out' | 'io';

export interface Port {
  id: string;
  name: string;
  dir: PortDir;
  signal: Signal;
  /** 장비 상자에서 그려질 쪽 (기본: 입력=왼쪽, 출력=오른쪽, 양방향=왼쪽) */
  side?: 'left' | 'right';
  /** 포트 커넥터 (예: HDMI-A, Molex 12P, IEC C14) */
  connector?: string;
  /** 커넥터 부품 정보 (커넥터 라이브러리에서 고르면 채워짐) */
  connectorInfo?: ConnectorInfo;
  /** 신호 형식 (예: 1080p60, 4K60 4:4:4, RS-232 9600 8N1, S/PDIF 48kHz) */
  format?: string;
  /** 전원 포트 전기 정보: 출력 = 공급 정격, 입력 = 소비 */
  elec?: PortElec;
  /** 전원 출력의 보호 장치 (퓨즈·차단기) */
  protect?: Protection;
  /** 커넥터 핀맵 */
  pins?: PinDef[];
}

export type PowerKind = 'AC' | 'DC';

export interface PortElec {
  kind?: PowerKind;
  /** 정격 전압(V). AC는 실효값. 범위 입력(예: 100~240V)은 volts~voltsMax */
  volts?: number | null;
  voltsMax?: number | null;
  /** 출력: 공급 가능 전류, 입력: 소비 전류 (A) */
  amps?: number | null;
  /** AC 주파수 (Hz) */
  hz?: number | null;
}

/** fuse 퓨즈, breaker 배선용 차단기, elcb 누전차단기 */
export type ProtectKind = 'fuse' | 'breaker' | 'elcb';
export interface Protection {
  kind: ProtectKind;
  /** 정격 전류 (A) */
  ratingA?: number | null;
  /** 규격 (예: T2A 250V, C16, 30mA) */
  spec?: string;
  partNo?: string;
}

/** 커넥터 부품 정보 */
export interface ConnectorInfo {
  /** 커넥터 라이브러리 id */
  libId?: string;
  maker?: string;
  /** 하우징 부품번호 */
  housingPN?: string;
  /** 터미널(핀) 부품번호 */
  terminalPN?: string;
  /** M 수(핀), F 암(소켓) */
  gender?: 'M' | 'F' | '';
  /** 핀 배치 (정면에서 본 행·열) */
  rows?: number;
  cols?: number;
}

/** 커넥터 라이브러리 항목 */
export interface ConnectorDef extends ConnectorInfo {
  id: string;
  name: string;
  pins: PinDef[];
  note?: string;
  builtin?: boolean;
}

export interface PinDef {
  pin: string;
  /** 신호 이름·기능 (예: +24V, GND, TX, DOOR_SW) */
  name: string;
  /** 전선 색 */
  wire?: string;
  note?: string;
}

/** 접지: PE 보호접지, FG 기능접지(프레임), SG 신호접지, NONE 접지 없음(이중절연 등) */
export type GroundKind = 'PE' | 'FG' | 'SG' | 'NONE';
export interface Grounding {
  kind: GroundKind;
  /** 접지 위치·단자 (예: 캐비닛 접지 바, PE 단자) */
  point?: string;
  /** 측정 접지 저항 (Ω) */
  ohm?: number | null;
  /** 점검일 */
  checked?: string;
  note?: string;
}

/** 케이블 결선표 한 줄: 출발 핀 → 도착 핀 */
export interface WireDef {
  a: string;
  b: string;
  color?: string;
  /** 이 선의 굵기 (케이블 굵기와 다를 때) */
  gauge?: string;
  /** 선 번호·마킹 */
  mark?: string;
  note?: string;
}

/** 단자대 설정 */
export interface TerminalStrip {
  /** 단자대 이름 (예: X1) */
  prefix: string;
  /** 단자 수 */
  count: number;
  /** 점퍼(브리지)로 이어진 단자 묶음 (예: [["1","2"],["5","6","7"]]) */
  bridges?: string[][];
}

/** 하네스 내부 결선: 한 커넥터의 핀 → 다른 커넥터의 핀 (분기·스플라이스) */
export interface HarnessWire {
  /** 출발 포트 id, 핀 */
  ap: string;
  a: string;
  /** 도착 포트 id, 핀 */
  bp: string;
  b: string;
  color?: string;
  gauge?: string;
  mark?: string;
  note?: string;
}

export const portSide = (p: Port): 'left' | 'right' => p.side ?? (p.dir === 'out' ? 'right' : 'left');

/** 실물 사진 위 포트 위치 (사진 크기 대비 0~1) */
export interface PanelPin {
  x: number;
  y: number;
}

/** 장비 후면·전면 사진과 포트 위치 */
export interface DevicePanel {
  /** data URL (JPEG/PNG, 긴 변 최대 1600px로 줄여 저장) */
  image: string;
  /** 원본(축소 후) 픽셀 크기 */
  w: number;
  h: number;
  /** 포트 id → 사진 위 위치 */
  pins: Record<string, PanelPin>;
  /** 캔버스에 표시할 사진 폭(px). 기본 420 */
  width?: number;
  /** 사진 위 포트 이름: name 전체(기본) · short 앞 번호만 · none 숨김 */
  labels?: 'name' | 'short' | 'none';
}

export interface DeviceInfo {
  name: string;
  model: string;
  location: string;
  category: string;
  ports: Port[];
  // ── 자산 정보 (선택) ──
  assetNo?: string;
  serial?: string;
  ip?: string;
  /** 소비전력(W) */
  powerW?: number | null;
  /** 제조사 부품번호 */
  partNo?: string;
  /** 펌웨어·EPROM 버전 */
  firmware?: string;
  /** 이 장비가 그려지는 도면 페이지 */
  pageId?: string;
  /** 패치 패널: 같은 번호의 입력/출력 포트끼리 신호가 통과 */
  passthrough?: boolean;
  /** 접지 정보 */
  ground?: Grounding;
  /** 단자대: 포트 2개(외부측·내부측), 핀 = 단자 번호, 같은 번호끼리 통함 + 점퍼 */
  terminal?: TerminalStrip;
  /** 분기 하네스: 포트 = 하네스 끝의 커넥터, harnessWires = 내부 결선 */
  harness?: boolean;
  harnessWires?: HarnessWire[];
  /** 실물 사진과 포트 위치 */
  panel?: DevicePanel;
  /** 캔버스에서 사진으로 표시 */
  panelView?: boolean;
  /** 도면 표시 크기: full=모든 포트(기본) · compact=쓰는 포트만 · icon=아이콘 칩 (배치도·평면도 위에 많이 놓을 때) */
  view?: DeviceView;
  /** 아이콘 (템플릿에서 가져옴, 아이콘 보기에 씀) */
  icon?: string;
  /** 3D 설치도: 면 사진(펴서 자른 그림)과 본체 색 */
  faces?: DeviceFaces;
  /** 실물 크기 mm (규격에서 옴, 3D 설치도에 넣을 때 이 크기로) */
  size3d?: { w: number; h: number; d: number };
  /** 규격(기종 마스터) 연결: 규격 id·버전, 이 장비에서 직접 고친 규격 항목 */
  spec?: SpecLink;
  // ── 랙 위치 (선택) ──
  rackId?: string | null;
  /** 장비 맨 아래 U 번호 (1부터) */
  rackU?: number | null;
  /** 장비 높이(U) */
  heightU?: number;
}
export type DeviceData = DeviceInfo & Record<string, unknown>;

export interface CableInfo {
  cableNo: string;
  /** 출발 포트의 신호 */
  signal: Signal;
  /** 케이블 종류 (예: HDMI 2.0, CAT6) */
  cableType: string;
  /** 출발 쪽 커넥터 */
  connectorA: string;
  /** 도착 쪽 커넥터 */
  connectorB: string;
  /** 길이(m). 모르면 null */
  lengthM: number | null;
  /** 길이를 배경 축척으로 추정했음 (v1.30). 손으로 고치면 없어짐 */
  lengthEst?: boolean;
  note: string;
  /** 현장 확인 필요 (자료에 명시되지 않은 연결) */
  verify?: boolean;
  /** 전선 굵기 (예: 2.5sq, 18AWG) */
  gauge?: string;
  /** 케이블 허용 전류 (A) */
  ratedA?: number | null;
  /** 핀 결선표 */
  wires?: WireDef[];
}
export type CableData = CableInfo & Record<string, unknown>;

export type DeviceNode = Node<DeviceData, 'device'>;
export type CableEdge = Edge<CableData>;

export type Paper = 'A3' | 'A4';

/** PDF 표제란에 들어가는 도면 정보 */
export interface DiagramMeta {
  drawingNo: string;
  revision: string;
  site: string;
  author: string;
  paper: Paper;
  /** 도면 보관함의 도면 id (처음 보관함에 저장할 때 생김). 다른 PC로 옮겨도 같은 도면으로 이어 저장 */
  docId?: string;
  /** 리비전 기록 (오래된 것 → 최근). 마지막 줄이 지금 리비전 */
  revisions?: Revision[];
  /** 소속 프로젝트 (v1.27). 원본은 보관함, 여기는 표제란·다른 PC용 사본 */
  project?: ProjectRef;
}

/** 도면에 담는 프로젝트 사본 */
export interface ProjectRef {
  id: string;
  code: string;
  name: string;
  client?: string;
  /** 분야 키 (AV, NW …) */
  discipline?: string;
  /** 분야 안 일련번호 (도면번호 자동 생성) */
  seq?: number;
}

/** 리비전 한 줄: PDF 표제란 리비전 표에 들어감 */
export interface Revision {
  rev: string;
  /** YYYY-MM-DD */
  date: string;
  /** 바뀐 내용 */
  desc: string;
  /** 작성 */
  by: string;
  /** 검토 */
  checked?: string;
  /** 승인 */
  approved?: string;
}

export interface Rack {
  id: string;
  name: string;
  location: string;
  heightU: number;
}

/** 도면 페이지 (한 파일에 여러 장) */
export interface Page {
  id: string;
  name: string;
  /** 배경 이미지 (평면도·현장 사진·캐비닛 도면 등). 장비·케이블 아래에 깔림 */
  bg?: PageBackground;
}

/** 페이지 배경 이미지 */
export interface PageBackground {
  /** data URL */
  image: string;
  /** 원래 파일 이름 (표시용) */
  name?: string;
  /** 도면 좌표 위치·크기 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 불투명도 0.1 ~ 1 */
  opacity: number;
  /** 잠금: 클릭·끌기가 통과해 장비 작업을 방해하지 않음 */
  locked: boolean;
  /** 흐리게(회색조) 표시 */
  gray?: boolean;
  /** 축척 (v1.30): 도면 1칸 = 몇 mm. 배경 크기를 바꾸면 같이 바뀜 */
  mmPerUnit?: number;
  /** PDF에서 넣었으면 종이 크기 mm [가로, 세로] → "도면 축척 1:N"으로 축척 설정 */
  paperMm?: [number, number];
}

/** 구역 상자 (예: 메인 캐비닛, 톱박스, 로직 박스) */
export interface Zone {
  id: string;
  pageId: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export const DOC_VERSION = 8;

// ── 3D 설치도 (v8) ───────────────────────────
/** 테이블 종류 */
export type TableKind = 'baccarat' | 'blackjack' | 'roulette' | 'rect' | 'custom';

/**
 * 도면에서 가져온 테이블 외곽선 (kind = 'custom'). 좌표 (x, z) mm, 테이블 중심이 원점, 딜러 쪽이 -z
 */
export interface TableOutline {
  /** 상판 외곽선 (닫힌 다각형) */
  points: [number, number][];
  /** 레일(쿠션)이 지나는 선. 좌석은 이 선을 따라 고르게 */
  rail?: [number, number][];
  /** 레일 색 */
  railColor?: string;
  /** 딜러 쪽 가운데 파인 깊이 (mm, 딜러 쪽 가장자리부터) */
  dealerInset?: number;
  /** 하부 캐비닛: 가로·깊이, z = 딜러 쪽 가장자리에서 떨어진 거리 */
  base?: { w: number; d: number; z: number };
  /** 칩 트레이: 가로·깊이, z = 딜러 쪽 가장자리에서 떨어진 거리 */
  tray?: { w: number; d: number; z: number };
  /** 출처 (도면 번호 등) */
  source?: string;
  // ── v1.21: 도면의 상판 층·하부 구조·전원 ──
  /** 레일(쿠션) 굵기와 꼭대기 높이 (mm). 없으면 굵기 100, 상판 위 */
  railH?: number;
  railTop?: number;
  /** 상판 옆면 색 (없으면 펠트 색) */
  edgeColor?: string;
  /** 상판 위 색 띠·면 (라미네이트 딜러 띠, 코리안 띠, 금속 줄 등) */
  zones?: TableZone[];
  /** 하부 구조 (캐비닛 칸·끝칸·손님 쪽 받침·걸레받이) */
  parts?: TablePart[];
  /** 전원·네트워크 판 (배선도 장비로 만듦) */
  outlets?: TableOutlet[];
  /** 상판 부착물 (카드 슈 자리·컵홀더·표시창 등) */
  marks?: TableMark[];
  /** v1.22: 펠트(레이아웃을 까는) 영역 다각형. 상판 그림을 여기에 맞추고 이 모양으로 자름 */
  felt?: [number, number][];
}

/**
 * 상판 그림 (펠트 레이아웃 인쇄 그림, v1.22). 위에서 본 그림을 상판에 깖
 * x, z = 그림 가운데, w, d = 그림 가로·세로 (mm, 테이블 크기 ref 기준 → 테이블 크기가 바뀌면 같이 늘고 줄음)
 * 그림 위쪽 = 딜러 쪽(-z). clip = 이 모양 밖은 그리지 않음 (없으면 펠트 영역 또는 상판 모양)
 */
export interface TableArt {
  image: string;
  name?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  ref: { w: number; d: number };
  clip?: [number, number][];
}

/** 상판 위 색 띠 (좌표는 외곽선과 같음) */
export interface TableZone {
  name?: string;
  color: string;
  points: [number, number][];
}

/** 문 붙는 면: -z = 딜러 쪽, +z = 손님 쪽, -x/+x = 양 끝 */
export type TableFace = '-z' | '+z' | '-x' | '+x';

/** 하부 구조 한 덩어리. 상자(x,z = 가운데, w,d) 또는 바닥 모양(points), 높이 y0~y1 */
export interface TablePart {
  name: string;
  kind: 'cabinet' | 'bay' | 'open' | 'body' | 'plinth' | 'skirt';
  x?: number;
  z?: number;
  w?: number;
  d?: number;
  points?: [number, number][];
  y0: number;
  y1: number;
  color?: string;
  door?: { face: TableFace; leaves: 1 | 2; lock?: boolean };
  /** 선반 높이들 (바닥에서 mm) */
  shelves?: number[];
  /** 장비를 넣는 칸 (PC 등 "하부 캐비닛" 자리) */
  slot?: boolean;
}

/** 전원·네트워크 판: 가운데 (x, y=아래 끝, z), 앞면 방향 rot(도), 모듈 배열 */
export interface TableOutlet {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rot: number;
  w: number;
  h: number;
  /** 한 줄 모듈 수 */
  cols: number;
  /** 모듈: ac = 콘센트, lan = 네트워크, sw = 스위치, blank = 빈칸 */
  mods: ('ac' | 'lan' | 'sw' | 'blank')[];
}

/** 상판 부착물 (표시만) */
export interface TableMark {
  name: string;
  shape: 'box' | 'round';
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
  rot?: number;
  color?: string;
}

/**
 * 테이블 (크기는 mm)
 * 좌표: 바닥 위 테이블 중심이 원점, x 오른쪽, y 위, z 손님 쪽(+) / 딜러 쪽(-)
 */
export interface SceneTable {
  kind: TableKind;
  /** 가로 */
  w: number;
  /** 세로(깊이) */
  d: number;
  /** 상판 높이 */
  h: number;
  /** 손님 좌석 수 */
  seats: number;
  /** 펠트 색 */
  felt: string;
  /** 딜러 뒤 기둥 (표시기·로드맵 거치) */
  pole: boolean;
  /** 만들 때 고른 테이블 종류 id (환경설정 > 3D 테이블) */
  type?: string;
  /** 도면 외곽선 (kind = 'custom') */
  outline?: TableOutline;
  /** 상판 그림 (펠트 레이아웃) */
  art?: TableArt;
}

/** 3D 테이블 종류 (환경설정에서 등록). kind = 모양 */
export interface TableType {
  id: string;
  name: string;
  kind: TableKind;
  w: number;
  d: number;
  h: number;
  seats: number;
  felt: string;
  pole: boolean;
  /** 도면 외곽선 (kind = 'custom') */
  outline?: TableOutline;
  /** 상판 그림 (펠트 레이아웃) */
  art?: TableArt;
}

/** 3D 상자 면 */
export type FaceSide = 'front' | 'back' | 'left' | 'right' | 'top';
/** 3D 상자 면 사진 (data URL) + 사진 없는 면 색 */
export type DeviceFaces = Partial<Record<FaceSide, string>> & { color?: string };

/** 설치 자리 */
export type MountSpot = 'top' | 'dealer' | 'under' | 'cabinet' | 'pole' | 'seat' | 'panel' | 'free';

/** 장면 안 장비 하나 (배선도 장비를 가리킴) */
export interface ScenePlacement {
  /** 배선도 장비 id */
  nodeId: string;
  spot: MountSpot;
  /** 장비 바닥 가운데 좌표 (mm) */
  x: number;
  y: number;
  z: number;
  /** 세로축 회전 (도). 0 = 앞면이 손님 쪽(+z) */
  rot: number;
  /** 크기 (mm) */
  w: number;
  h: number;
  d: number;
  /** 테이블 전원판에 붙은 장비면 그 판 id */
  panel?: string;
}

/** 저장한 시점 */
export interface SceneCamera {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
}

/** 3D 설치도 장면 (테이블 하나) */
export interface Scene {
  id: string;
  name: string;
  table: SceneTable;
  items: ScenePlacement[];
  cameras: SceneCamera[];
}

/** 주석 도형 종류 */
export type NoteKind = 'text' | 'callout' | 'rect' | 'roundrect' | 'ellipse' | 'arrow' | 'line' | 'symbol' | 'image';

/**
 * 주석 도형 (표시층): 메모·강조·기호·그림. 케이블·목록·점검에는 들어가지 않음
 * 화살표·선은 상자의 왼쪽 가운데 → 오른쪽 가운데를 rotate 만큼 돌려 그림
 */
export interface Note {
  id: string;
  pageId: string;
  kind: NoteKind;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  /** 선·글자 색 */
  color?: string;
  /** 채우기 (없으면 투명) */
  fill?: string;
  fontSize?: number;
  dashed?: boolean;
  /** 화살표·선 회전 (도) */
  rotate?: number;
  /** 화살표 머리: end 끝만, both 양쪽 */
  head?: 'end' | 'both' | 'none';
  /** 말풍선 꼬리 방향 */
  tail?: 'bottom' | 'top' | 'left' | 'right';
  /** 기호 id */
  symbol?: string;
  /** 그림 (data URL) */
  image?: string;
  /** 장비보다 앞(front) 또는 뒤(back). 기본: 글·말풍선·기호·그림 앞, 도형 뒤 */
  layer?: 'front' | 'back';
}

/** 장비 → 규격 연결 */
export interface SpecLink {
  id: string;
  ver: number;
  /** 이 장비에서 규격과 다르게 고친 항목 (규격 갱신 때 그대로 둠) */
  overrides?: SpecField[];
}

/** 규격(기종)에 속하는 항목. 나머지(이름·위치·자산번호·시리얼·IP·랙 위치)는 장비마다 */
export const SPEC_FIELDS = ['category', 'model', 'partNo', 'ports', 'powerW', 'firmware', 'passthrough', 'ground', 'terminal', 'harness', 'harnessWires', 'panel', 'heightU', 'icon', 'size3d', 'faces'] as const;
export type SpecField = (typeof SPEC_FIELDS)[number];
export type SpecData = Partial<Pick<DeviceInfo, SpecField>>;

/** 규격(기종 마스터). 같은 id의 버전이 여러 개 있을 수 있음 */
export interface DeviceSpec {
  id: string;
  ver: number;
  /** 규격 이름 (예: "메인 캐비닛") */
  title: string;
  maker?: string;
  note?: string;
  /** 새 장비 기본 이름 */
  name: string;
  data: SpecData;
  updatedAt: string;
  /** 라이브러리 관리 정보 (장비에 복사되지 않음, 버전과 상관없이 모든 버전에 같음) */
  info?: SpecInfo;
}

export type SpecStatus = 'active' | 'discontinued';

/** 장비 라이브러리 관리 항목 (v1.25) */
export interface SpecInfo {
  /** 기종 코드 (예: ANGEL-BAC01). 한 번 정하면 바꾸지 않음 */
  code?: string;
  /** 중분류 (대분류는 data.category) */
  sub?: string;
  /** 정격 전압 (예: 220V AC, 24V DC) */
  voltage?: string;
  /** 전원 커넥터 (예: C13, DC 잭) */
  powerConnector?: string;
  weightKg?: number;
  supplier?: string;
  /** 단가 (원) */
  price?: number;
  /** ERP 품목코드 */
  erpCode?: string;
  /** 기본 보증기간 (개월) */
  warrantyM?: number;
  /** 사용 중 / 단종 (없으면 사용 중) */
  status?: SpecStatus;
  /** 단종일 YYYY-MM-DD */
  discontinuedAt?: string;
  /** 대체 기종 (규격 id) */
  replacedBy?: string;
  /** 매뉴얼 위치 (경로·주소) */
  manual?: string;
}

/** 장비 표시 크기 */
export type DeviceView = 'full' | 'compact' | 'icon';

export interface DiagramDoc {
  version: 8;
  title: string;
  meta: DiagramMeta;
  pages: Page[];
  racks: Rack[];
  zones: Zone[];
  /** 주석 도형 (v6) */
  notes: Note[];
  /** 이 도면에서 쓰는 규격 사본 (v7). 다른 PC에서 열어도 규격을 알 수 있게 */
  specs: DeviceSpec[];
  /** 3D 설치도 (v8) */
  scenes: Scene[];
  nodes: DeviceNode[];
  edges: CableEdge[];
}

export const emptyMeta = (): DiagramMeta => ({ drawingNo: '', revision: 'A', site: '', author: '', paper: 'A3' });
