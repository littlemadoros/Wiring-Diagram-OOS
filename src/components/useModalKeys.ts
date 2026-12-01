/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useRef } from 'react';

/**
 * 창(모달)이 열려 있는 동안 키 입력이 뒤의 도면으로 가지 않게 막고, Esc로 닫기.
 * 돌려준 ref를 창 상자에 붙이고, 창 상자에서 onKeyDown={(e) => e.stopPropagation()}.
 */
export function useModalKeys<T extends HTMLElement = HTMLDivElement>(onEscape: () => void) {
  const root = useRef<T>(null);
  const esc = useRef(onEscape);
  esc.current = onEscape;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        esc.current();
        return;
      }
      if (!root.current?.contains(e.target as Node)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return root;
}
