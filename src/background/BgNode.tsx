/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import type { PageBackground } from '../types';
import { tr } from '../i18n';

export type BgData = PageBackground & Record<string, unknown>;
export type BgNodeT = Node<BgData, 'bgimage'>;

/** 페이지 배경 이미지. 잠그면 클릭·끌기가 통과(CSS pointer-events: none) */
function BgView({ data: b, selected }: NodeProps<BgNodeT>) {
  return (
    <div className={`bgimg ${b.locked ? 'is-locked' : ''}`} style={{ width: b.w, height: b.h }}>
      <NodeResizer isVisible={selected && !b.locked} keepAspectRatio minWidth={60} minHeight={40} color="#0d9488" />
      <img src={b.image} alt="" draggable={false} style={{ opacity: b.opacity, filter: b.gray ? 'grayscale(1)' : undefined }} />
      {selected && !b.locked && <span className="bgimg__tag">{tr('배경 이미지 · 끌어 옮기고 모서리로 크기 조절 → 잠그기')}</span>}
    </div>
  );
}

export default memo(BgView);
