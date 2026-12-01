/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';

export interface ZoneData extends Record<string, unknown> {
  label: string;
  color: string;
}
export type ZoneNodeT = Node<ZoneData, 'zone'>;

/** 구역 상자: 장비 뒤에 깔리는 테두리 (예: 메인 캐비닛, 로직 박스). 모서리를 끌어 크기 조절 */
function ZoneView({ data, selected }: NodeProps<ZoneNodeT>) {
  return (
    <div className="zone" style={{ borderColor: data.color, background: `${data.color}12` }}>
      <NodeResizer isVisible={selected} minWidth={160} minHeight={100} color={data.color} />
      <span className="zone__label" style={{ background: data.color }}>{data.label}</span>
    </div>
  );
}

export default memo(ZoneView);
