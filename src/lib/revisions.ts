/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 도면 리비전 (개정) 기록
 * - 리비전 기호는 사람이 정하는 문자열: A → B, 0 → 1, R3 → R4, 1.2 → 1.3 처럼 다음 값을 제안
 * - 기록은 문서(meta.revisions)에 저장되어 파일과 함께 다른 PC로 감. 마지막 줄 = 지금 리비전(meta.revision)
 */
import type { DiagramMeta, Revision } from '../types';
import { tr } from '../i18n';

/** 오늘 (현지 날짜, YYYY-MM-DD) */
export function todayISO(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 다음 리비전 기호: 끝의 숫자나 영문자를 하나 올림 (Z → AA, z → aa, 9 → 10) */
export function nextRev(cur: string): string {
  const s = cur.trim();
  if (!s) return 'A';
  const num = s.match(/^(.*?)(\d+)$/);
  if (num) {
    const n = String(Number(num[2]) + 1).padStart(num[2].length, '0');
    return num[1] + n;
  }
  const al = s.match(/^(.*?)([A-Za-z]+)$/);
  if (al) {
    const chars = al[2].split('');
    let i = chars.length - 1;
    for (; i >= 0; i--) {
      const c = chars[i];
      if (c === 'Z' || c === 'z') chars[i] = c === 'Z' ? 'A' : 'a';
      else {
        chars[i] = String.fromCharCode(c.charCodeAt(0) + 1);
        break;
      }
    }
    if (i < 0) chars.unshift(al[2][0] === al[2][0].toUpperCase() ? 'A' : 'a');
    return al[1] + chars.join('');
  }
  return `${s}-1`;
}

/** 새로 발행할 리비전 기호: 기록이 없으면 지금 리비전 그대로(첫 발행), 있으면 다음 기호 */
export function proposedRev(meta: Pick<DiagramMeta, 'revision' | 'revisions'>): string {
  const log = meta.revisions ?? [];
  if (!log.length) return meta.revision.trim() || 'A';
  return nextRev(log[log.length - 1].rev);
}

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

/** 파일에서 읽은 기록 검사 (이상한 줄은 버림). 없으면 undefined */
export function cleanRevisions(raw: unknown): Revision[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Revision[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const rev = str(o.rev, 20).trim();
    if (!rev) continue;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(str(o.date)) ? str(o.date) : '';
    const e: Revision = { rev, date, desc: str(o.desc), by: str(o.by, 60) };
    if (str(o.checked, 60)) e.checked = str(o.checked, 60);
    if (str(o.approved, 60)) e.approved = str(o.approved, 60);
    out.push(e);
  }
  return out.length ? out : undefined;
}

/** 리비전 발행: 기록 끝에 붙이고 지금 리비전을 바꿈 */
export function issueRevision(meta: DiagramMeta, e: Revision): DiagramMeta {
  return { ...meta, revision: e.rev, revisions: [...(meta.revisions ?? []), e] };
}

/** 기록 고치기 (빈 기록이면 칸 자체를 뺌). 마지막 줄이 바뀌면 지금 리비전도 따라감 */
export function setRevisions(meta: DiagramMeta, list: Revision[]): DiagramMeta {
  const { revisions: _old, ...rest } = meta;
  if (!list.length) return rest;
  return { ...rest, revision: list[list.length - 1].rev, revisions: list };
}

/** 지금 리비전의 기록 (표제란 작성·검토·승인·발행일) */
export function currentRevision(meta: Pick<DiagramMeta, 'revision' | 'revisions'>): Revision | undefined {
  const log = meta.revisions ?? [];
  const last = log[log.length - 1];
  return last && last.rev === meta.revision ? last : undefined;
}

/** 발행할 때 남기는 보관함 버전 메모 */
export const issueComment = (e: Pick<Revision, 'rev' | 'desc'>) => tr('Rev {0} 발행{1}', { 0: e.rev, 1: e.desc ? ` — ${e.desc}` : '' });

/**
 * 그 리비전을 발행한 보관함 버전: 발행 메모("Rev B 발행")가 있는 가장 최근 버전,
 * 없으면 그 리비전 기호로 저장된 가장 이른 버전
 */
export function baseVersionOf(versions: { ver: number; revision: string; comment?: string }[], rev: string): number | null {
  const mark = tr('Rev {0} 발행', { 0: rev });
  const issued = versions.filter((v) => v.comment === mark || v.comment?.startsWith(`${mark} `)).sort((a, b) => b.ver - a.ver)[0];
  if (issued) return issued.ver;
  const first = versions.filter((v) => v.revision === rev).sort((a, b) => a.ver - b.ver)[0];
  return first ? first.ver : null;
}

/** 보관함 버전 메모에서 발행한 리비전 찾기: 리비전 → 그 리비전을 발행한 가장 최근 버전 */
export function issuedVersions(versions: { ver: number; comment?: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of versions) {
    const m = v.comment?.match(/^Rev (\S+) 발행(?: |$)/);
    if (m && (out[m[1]] ?? 0) < v.ver) out[m[1]] = v.ver;
  }
  return out;
}

/** 기록 안에서 기호가 겹치는지 (i번째 줄을 rev로 바꿀 때) */
export const revTaken = (list: Revision[], rev: string, except = -1) => list.some((r, k) => k !== except && r.rev === rev.trim());
