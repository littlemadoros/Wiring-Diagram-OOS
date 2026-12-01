/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useState } from 'react';

interface Props {
  value: number | null | undefined;
  min?: number;
  max?: number;
  disabled?: boolean;
  placeholder?: string;
  title?: string;
  /** 소수 허용 (기본: 정수) */
  decimal?: boolean;
  step?: number;
  /** 비우면 null로 적용 (기본: 비우면 원래 값으로) */
  nullable?: boolean;
  /** 입력을 마쳤을 때(Enter, 포커스 이동, 화살표)만 호출. 범위 밖이면 범위 안으로 */
  onCommit: (v: number) => void;
  onClear?: () => void;
}

/**
 * 숫자 입력칸: 글자를 칠 때마다 바로 적용하지 않고 입력을 마쳤을 때 적용.
 * (예: 랙 높이 42 → 24로 바꾸려고 "2"를 치는 순간 2U로 줄어들어 장비가 빠지는 문제 방지)
 */
export default function CommitNumber({ value, min = -Infinity, max = Infinity, disabled, placeholder, title, decimal, step, nullable, onCommit, onClear }: Props) {
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => setText(value == null ? '' : String(value)), [value]);

  const commit = (raw = text) => {
    const n = Number(raw.replace(',', '.'));
    if (raw.trim() === '' && nullable) {
      if (value != null) onClear?.();
      return;
    }
    if (raw.trim() === '' || !Number.isFinite(n)) {
      setText(value == null ? '' : String(value));
      return;
    }
    const v = Math.min(max, Math.max(min, decimal ? Math.round(n * 1000) / 1000 : Math.round(n)));
    setText(String(v));
    if (v !== value) onCommit(v);
  };

  return (
    <input
      type="number"
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      disabled={disabled}
      placeholder={placeholder}
      title={title}
      step={step ?? (decimal ? 'any' : undefined)}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        // 화살표·마우스 휠로 바꾼 경우는 바로 적용
        const ne = e.nativeEvent as InputEvent;
        if (!ne.inputType) commit(e.target.value);
      }}
      onBlur={() => commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setText(value == null ? '' : String(value));
      }}
    />
  );
}
