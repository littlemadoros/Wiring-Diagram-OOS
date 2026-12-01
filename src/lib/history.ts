/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const LIMIT = 100;
/** 이 시간 안에 이어진 변경(드래그, 글자 입력)은 한 단계로 묶음 */
const MERGE_MS = 350;

/**
 * 실행 취소/다시 실행.
 * 도면 전체를 직렬화한 문자열(current)을 스냅샷으로 쌓는다.
 * apply(json)는 스냅샷을 화면에 되돌리는 함수.
 */
export function useHistory(current: string, apply: (json: string) => void) {
  const past = useRef<string[]>([]);
  const future = useRef<string[]>([]);
  const committed = useRef(current);
  const latest = useRef(current);
  const restoring = useRef<string | null>(null);
  const [, bump] = useState(0);
  latest.current = current;

  const flush = () => {
    if (latest.current === committed.current) return;
    past.current.push(committed.current);
    if (past.current.length > LIMIT) past.current.shift();
    future.current = [];
    committed.current = latest.current;
  };

  useEffect(() => {
    if (restoring.current !== null) {
      // 되돌린 결과가 반영된 것 → 이력에 쌓지 않음
      restoring.current = null;
      committed.current = current;
      return;
    }
    if (current === committed.current) return;
    const t = setTimeout(() => {
      flush();
      bump((n) => n + 1);
    }, MERGE_MS);
    return () => clearTimeout(t);
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (from: string[], to: string[]) => {
    flush();
    const snap = from.pop();
    if (snap === undefined) return false;
    to.push(committed.current);
    committed.current = snap;
    restoring.current = snap;
    apply(snap);
    bump((n) => n + 1);
    return true;
  };

  const undo = useCallback(() => go(past.current, future.current), []); // eslint-disable-line react-hooks/exhaustive-deps
  const redo = useCallback(() => go(future.current, past.current), []); // eslint-disable-line react-hooks/exhaustive-deps

  /** 새 문서를 열었을 때 이력 초기화 */
  const reset = useCallback((json: string) => {
    past.current = [];
    future.current = [];
    committed.current = json;
    restoring.current = null;
    bump((n) => n + 1);
  }, []);

  return {
    undo,
    redo,
    reset,
    canUndo: past.current.length > 0 || latest.current !== committed.current,
    canRedo: future.current.length > 0,
  };
}
