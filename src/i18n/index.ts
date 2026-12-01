/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 다국어 (v1.28)
 * - 키는 한국어 원문 (gettext 방식): t('도면 보관함') → 한국어는 그대로, 다른 언어는 카탈로그에서 찾고 없으면 한국어
 * - 자리표시자: t('도면 {0}개', { 0: n }) / t('{name} 저장', { name })
 * - 언어는 시작할 때 한 번 정해짐 (바꾸면 화면을 다시 불러옴) → 모듈 맨 위의 t() 도 안전
 * - 새 언어: <코드>.json 을 만들고 LANGS 와 CATALOGS 에 한 줄씩 추가
 */
import en from './en.json';

export type Lang = 'ko' | 'en';
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'ko', name: '한국어' },
  { code: 'en', name: 'English' },
];
const CATALOGS: Partial<Record<Lang, Record<string, string>>> = { en };

export const LANG_KEY = 'wiring-diagram:lang';
const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);

function detect(): Lang {
  try {
    const v = globalThis.localStorage?.getItem(LANG_KEY);
    if (isLang(v)) return v;
  } catch {
    /* 저장소를 못 쓰면 기본 */
  }
  return 'ko';
}

let lang: Lang = detect();
let catalog: Record<string, string> | undefined = CATALOGS[lang];

export const getLang = () => lang;
/** 테스트·시작용. 화면에서는 setLanguage 후 다시 불러오기 */
export function useLangForTests(l: Lang) {
  lang = l;
  catalog = CATALOGS[l];
}

/** 이 언어를 기억 (다음 화면 불러오기부터 적용) */
export function rememberLang(l: Lang) {
  try {
    globalThis.localStorage?.setItem(LANG_KEY, l);
  } catch {
    /* 무시 */
  }
}

const fill = (s: string, vars?: Record<string, unknown>) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m)) : s);

/** 번역. 한국어 원문이 키 */
export function tr(ko: string, vars?: Record<string, unknown>): string {
  const s = catalog?.[ko];
  return fill(s ?? ko, vars);
}

/** 화면에 보이는 이름만 번역 (데이터 값은 그대로 두고 표시할 때) — t 와 같지만 뜻을 드러내려고 */
export const tLabel = (ko: string) => tr(ko);
export const t = tr;

/** 날짜·숫자 표시 지역 */
export const locale = () => (lang === 'ko' ? 'ko-KR' : 'en-US');

/** 번역 키 표시만 (값은 그대로 한국어). 데이터로 쓰는 이름을 tools/i18n-keys 가 모으도록 — 화면에 낼 때 tr() */
export const N_ = (ko: string) => ko;

/** 번역 범위 점검용 */
export const catalogOf = (l: Lang) => CATALOGS[l];
