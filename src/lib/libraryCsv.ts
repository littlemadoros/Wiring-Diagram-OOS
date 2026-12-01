/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 장비 라이브러리 ↔ CSV (엑셀로 관리)
 * - 한 줄 = 기종 하나 (최신 버전). 기종 코드로 같은 기종을 찾음
 * - 포트는 "HDMI 출력×2, LAN 양방향×1" 한 칸 표기: 새 기종을 만들 때만 씀 (있는 기종의 포트는 핀맵·커넥터를 잃지 않게 그대로)
 * - 관리 항목(구매·상태·문서)은 버전과 상관없이 바로 반영, 장비에 들어가는 항목(분류·모델·부품번호·전력·랙U·크기)이 바뀌면 새 버전
 */
import { csvCell } from './graph';
import { parseCsv } from './csvImport';
import { cleanSpecInfo, fillCodes, latestSpecs, newSpecId, prune } from './specs';
import type { DeviceSpec, Port, PortDir, SpecData, SpecInfo } from '../types';
import { catalogOf, LANGS, N_, tr } from '../i18n';

/** 열 이름(한국어 = 기준). 내보낼 때는 지금 언어로, 가져올 때는 어느 언어든 이 이름으로 맞춤 */
export const LIB_CSV_COLUMNS = [
  N_('기종코드'), N_('규격이름'), N_('제조사'), N_('모델'), N_('부품번호'), N_('대분류'), N_('중분류'), N_('포트'), N_('소비전력W'), N_('정격전압'), N_('전원커넥터'), N_('랙U'), N_('가로mm'), N_('높이mm'), N_('깊이mm'), N_('무게kg'), N_('공급사'), N_('단가'), N_('ERP품목코드'), N_('보증개월'), N_('상태'), N_('단종일'), N_('대체기종코드'), N_('매뉴얼'), N_('메모'), N_('버전'),
] as const;

const DIR_LABEL: Record<PortDir, string> = { in: tr('입력'), out: tr('출력'), io: tr('양방향') };
const LABEL_DIR: Record<string, PortDir> = { 입력: 'in', in: 'in', 출력: 'out', out: 'out', 양방향: 'io', io: 'io' };
// 다른 언어로 내보낸 표기도 읽음 (예: Input / Output / Bidirectional)
for (const [k, v] of Object.entries(DIR_LABEL) as [PortDir, string][]) LABEL_DIR[v.toLowerCase()] = k;
for (const l of LANGS) for (const [ko, d] of [['입력', 'in'], ['출력', 'out'], ['양방향', 'io']] as const) { const v = catalogOf(l.code)?.[ko]; if (v) LABEL_DIR[v.toLowerCase()] = d; }
const DIR_RE = new RegExp(`^(.+?)\\s+(${Object.keys(LABEL_DIR).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*(?:[×xX*]\\s*(\\d+))?$`, 'i');

/** 열 이름 → 기준(한국어) 이름. 공백·대소문자 무시, 어느 언어로 내보낸 CSV든 */
const normHead = (h: string) => h.trim().replace(/\s+/g, '').toLowerCase();
const HEAD_ALIAS = new Map<string, string>();
for (const c of LIB_CSV_COLUMNS) {
  HEAD_ALIAS.set(normHead(c), c);
  for (const l of LANGS) { const v = catalogOf(l.code)?.[c]; if (v) HEAD_ALIAS.set(normHead(v), c); }
}
/** 값이 이 한국어 낱말이나 그 번역(어느 언어든)인지 */
const sameWord = (v: string | undefined, ko: string) => !!v && [ko, ...LANGS.map((l) => catalogOf(l.code)?.[ko])].some((w) => !!w && w.toLowerCase() === v.trim().toLowerCase());
export const canonHeader = (h: string) => HEAD_ALIAS.get(normHead(h)) ?? h.trim().replace(/\s+/g, '');

/** 포트 → 한 칸 표기 (같은 신호·방향끼리 묶음, 처음 나온 순서) */
export function portsSummary(ports: Port[]) {
  const groups = new Map<string, number>();
  for (const p of ports) {
    const k = `${p.signal} ${DIR_LABEL[p.dir]}`;
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  return [...groups].map(([k, n]) => `${k}×${n}`).join(', ');
}

/** 한 칸 표기 → 포트. 이해할 수 없는 조각은 errors */
export function parsePortsSummary(text: string): { ports: Port[]; errors: string[] } {
  const ports: Port[] = [];
  const errors: string[] = [];
  for (const raw of text.split(/[,，;]/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(DIR_RE);
    if (!m) {
      errors.push(part);
      continue;
    }
    const signal = m[1].trim().toUpperCase();
    const dir = LABEL_DIR[m[2].toLowerCase()] ?? LABEL_DIR[m[2]];
    const n = Math.min(64, Math.max(1, Number(m[3] ?? 1)));
    for (let i = 1; i <= n; i++) {
      const name = n > 1 ? `${signal} ${DIR_LABEL[dir]} ${i}` : `${signal} ${DIR_LABEL[dir]}`;
      ports.push({ id: `p${ports.length + 1}`, name, dir, signal });
    }
  }
  return { ports, errors };
}

const numText = (v: number | undefined | null) => (v == null ? '' : String(v));

/** 라이브러리 → CSV (엑셀에서 바로 열리게 BOM). withPurchase=false면 공급사·단가 칸을 비움 */
export function libraryToCsv(specs: DeviceSpec[], withPurchase = true) {
  const latest = [...latestSpecs(specs).values()].sort((a, b) => (a.data.category ?? '').localeCompare(b.data.category ?? '', 'ko') || a.title.localeCompare(b.title, 'ko', { numeric: true }));
  const codeOf = new Map(latest.map((s) => [s.id, s.info?.code ?? '']));
  const line = (c: (string | number)[]) => c.map((x) => csvCell(String(x))).join(',');
  const rows = latest.map((s) => {
    const i = s.info ?? {};
    const z = s.data.size3d;
    return line([
      i.code ?? '', s.title, s.maker ?? '', s.data.model ?? '', s.data.partNo ?? '', s.data.category ?? '', i.sub ?? '', portsSummary(s.data.ports ?? []),
      numText(s.data.powerW), i.voltage ?? '', i.powerConnector ?? '', numText(s.data.heightU), numText(z?.w), numText(z?.h), numText(z?.d), numText(i.weightKg),
      withPurchase ? i.supplier ?? '' : '', withPurchase ? numText(i.price) : '', i.erpCode ?? '', numText(i.warrantyM),
      i.status === 'discontinued' ? tr('단종') : tr('사용 중'), i.discontinuedAt ?? '', i.replacedBy ? codeOf.get(i.replacedBy) ?? '' : '', i.manual ?? '', s.note ?? '', `v${s.ver}`,
    ]);
  });
  return '﻿' + [line(LIB_CSV_COLUMNS.map((c) => tr(c))), ...rows].join('\r\n');
}

export interface LibCsvResult {
  list: DeviceSpec[];
  added: string[];
  /** 관리 항목만 바뀜 (버전 그대로) */
  updated: string[];
  /** 장비에 들어가는 항목이 바뀌어 새 버전 */
  versioned: string[];
  /** 몇 번째 줄: 무엇이 문제 */
  errors: string[];
}

const num = (v: string | undefined) => {
  const t = (v ?? '').replace(/[,\s원]/g, '');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

/**
 * CSV → 라이브러리에 합치기. 첫 줄은 열 이름 (순서는 상관없음, 모르는 열은 무시).
 * 기종코드가 같으면 그 기종을 고치고, 없으면 새 기종
 */
export function importLibraryCsv(text: string, specs: DeviceSpec[], now = new Date()): LibCsvResult {
  const table = parseCsv(text.replace(/^﻿/, '')).filter((r) => r.some((c) => c.trim()));
  if (!table.length) throw new Error(tr('CSV가 비어 있습니다'));
  const head = table[0].map(canonHeader);
  const col = (name: string) => head.indexOf(name);
  if (col('기종코드') < 0 && col('규격이름') < 0) throw new Error(tr('첫 줄에 "기종코드" 또는 "규격이름" 열이 있어야 합니다 (장비 라이브러리 CSV 내보내기 형식)'));
  const res: LibCsvResult = { list: [...specs], added: [], updated: [], versioned: [], errors: [] };
  const latest = () => latestSpecs(res.list);
  const byCode = () => new Map([...latest().values()].filter((s) => s.info?.code).map((s) => [s.info!.code!.toUpperCase(), s]));
  const pendingReplace: { id: string; code: string; line: number }[] = [];

  table.slice(1).forEach((r, k) => {
    const lineNo = k + 2;
    const get = (name: string) => {
      const i = col(name);
      return i < 0 ? undefined : (r[i] ?? '').trim();
    };
    const has = (name: string) => col(name) >= 0;
    const code = get('기종코드') ?? '';
    const title = get('규격이름') ?? '';
    if (!code && !title) return res.errors.push(tr('{0}번째 줄: 기종코드·규격이름이 둘 다 비어 있음', { 0: lineNo }));
    // 숫자 칸 검사
    const nums: Record<string, number | undefined> = {};
    for (const n of ['소비전력W', '랙U', '가로mm', '높이mm', '깊이mm', '무게kg', '단가', '보증개월']) {
      const v = num(get(n));
      if (Number.isNaN(v)) {
        res.errors.push(tr('{0}번째 줄: {1} "{2}"은(는) 숫자가 아님', { 0: lineNo, 1: tr(n), 2: get(n) }));
        return;
      }
      nums[n] = v;
    }
    const status = get('상태');
    const cur = code ? byCode().get(code.toUpperCase()) : undefined;
    const base = cur ?? [...latest().values()].find((s) => !code && s.title === title);

    // 관리 항목
    const infoPatch: Partial<SpecInfo> = {};
    const setInfo = <K extends keyof SpecInfo>(k: K, col: string, v: SpecInfo[K] | undefined) => {
      if (has(col)) infoPatch[k] = v;
    };
    setInfo('code', '기종코드', code || undefined);
    setInfo('sub', '중분류', get('중분류') || undefined);
    setInfo('voltage', '정격전압', get('정격전압') || undefined);
    setInfo('powerConnector', '전원커넥터', get('전원커넥터') || undefined);
    setInfo('weightKg', '무게kg', nums['무게kg']);
    setInfo('supplier', '공급사', get('공급사') || undefined);
    setInfo('price', '단가', nums['단가']);
    setInfo('erpCode', 'ERP품목코드', get('ERP품목코드') || undefined);
    setInfo('warrantyM', '보증개월', nums['보증개월']);
    setInfo('status', '상태', sameWord(status, '단종') ? 'discontinued' : undefined);
    setInfo('discontinuedAt', '단종일', get('단종일') || undefined);
    setInfo('manual', '매뉴얼', get('매뉴얼') || undefined);

    // 장비에 들어가는 항목
    const dataPatch: SpecData = {};
    const setData = <K extends keyof SpecData>(k: K, col: string, v: SpecData[K] | undefined) => {
      if (has(col)) (dataPatch as Record<string, unknown>)[k] = v;
    };
    setData('model', '모델', get('모델') ?? '');
    setData('partNo', '부품번호', get('부품번호') || undefined);
    setData('category', '대분류', get('대분류') || undefined);
    setData('powerW', '소비전력W', nums['소비전력W']);
    setData('heightU', '랙U', nums['랙U']);
    if (has('가로mm') || has('높이mm') || has('깊이mm')) {
      const w = nums['가로mm'], h = nums['높이mm'], d = nums['깊이mm'];
      dataPatch.size3d = w && h && d ? { w, h, d } : undefined;
    }

    if (!base) {
      // 새 기종
      const parsed = parsePortsSummary(get('포트') ?? '');
      if (parsed.errors.length) res.errors.push(tr('{0}번째 줄: 포트 "{1}"을(를) 읽지 못해 뺌 (예: HDMI 출력×2)', { 0: lineNo, 1: parsed.errors.join(', ') }));
      const name = title || get('모델') || code;
      const data = Object.fromEntries(Object.entries({ ...dataPatch, ports: parsed.ports }).filter(([, v]) => v !== undefined && v !== '')) as SpecData;
      if (!data.ports) data.ports = [];
      const info = cleanSpecInfo(infoPatch);
      const spec: DeviceSpec = {
        id: `${newSpecId()}${k.toString(36)}`,
        ver: 1,
        title: name,
        ...(get('제조사') ? { maker: get('제조사') } : {}),
        ...(get('메모') ? { note: get('메모') } : {}),
        name,
        data,
        updatedAt: now.toISOString(),
        ...(info ? { info } : {}),
      };
      res.list.push(spec);
      res.added.push(name);
      if (get('대체기종코드')) pendingReplace.push({ id: spec.id, code: get('대체기종코드')!, line: lineNo });
      return;
    }

    // 있는 기종: 이름·제조사·메모·관리 항목은 모든 버전에, 장비 항목이 다르면 새 버전
    const metaPatch: Partial<DeviceSpec> = {};
    if (has('규격이름') && title) metaPatch.title = title;
    if (has('제조사')) metaPatch.maker = get('제조사') || undefined;
    if (has('메모')) metaPatch.note = get('메모') || undefined;
    const nextData: SpecData = { ...base.data };
    for (const [k2, v] of Object.entries(dataPatch)) {
      if (v === undefined || v === '') delete (nextData as Record<string, unknown>)[k2];
      else (nextData as Record<string, unknown>)[k2] = v;
    }
    const dataChanged = JSON.stringify(nextData) !== JSON.stringify(base.data);
    const sig = (x: DeviceSpec) => JSON.stringify({ t: x.title, m: x.maker ?? '', n: x.note ?? '', i: cleanSpecInfo(x.info) ?? {} });
    const before = sig(base);
    res.list = res.list.map((s) => {
      if (s.id !== base.id) return s;
      const info = cleanSpecInfo({ ...s.info, ...infoPatch });
      const { info: _o, ...rest } = { ...s, ...metaPatch };
      return info ? { ...rest, info } : rest;
    });
    const fresh = latest().get(base.id)!;
    if (dataChanged) {
      res.list.push({ ...fresh, ver: fresh.ver + 1, data: nextData, updatedAt: now.toISOString() });
      res.versioned.push(`${fresh.title} v${fresh.ver + 1}`);
    } else if (sig(fresh) !== before) res.updated.push(fresh.title);
    if (has('대체기종코드')) pendingReplace.push({ id: base.id, code: get('대체기종코드') ?? '', line: lineNo });
  });

  // 대체 기종: 코드 → id (이번에 새로 만든 기종 포함)
  const codes = byCode();
  for (const p of pendingReplace) {
    const target = p.code ? codes.get(p.code.toUpperCase()) : undefined;
    if (p.code && !target) res.errors.push(tr('{0}번째 줄: 대체기종코드 "{1}"인 기종이 없음', { 0: p.line, 1: p.code }));
    res.list = res.list.map((s) => {
      if (s.id !== p.id) return s;
      const info = cleanSpecInfo({ ...s.info, replacedBy: target && target.id !== s.id ? target.id : undefined });
      const { info: _o, ...rest } = s;
      return info ? { ...rest, info } : rest;
    });
  }
  res.list = fillCodes(prune(res.list));
  return res;
}
