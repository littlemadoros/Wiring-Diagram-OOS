/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import { tr } from '../i18n';

export interface OffPageData extends Record<string, unknown> {
  /** 이 페이지 장비에서 나가는 케이블이면 'out' (기호는 오른쪽), 들어오면 'in' (왼쪽) */
  dir: 'out' | 'in';
  pageName: string;
  deviceName: string;
  portName: string;
  color: string;
  targetNodeId: string;
  targetPageId: string;
}
export type OffPageNodeT = Node<OffPageData, 'offpage'>;

/** 다른 페이지로 이어지는 케이블의 연결 기호 (클릭하면 그 페이지로 이동) */
function OffPageView({ data }: NodeProps<OffPageNodeT>) {
  return (
    <div className={`offpage offpage--${data.dir}`} style={{ borderColor: data.color }} title={tr('클릭하면 해당 페이지로 이동')}>
      {data.dir === 'out' && <Handle id="in" type="target" position={Position.Left} isConnectable={false} className="offpage__handle" />}
      <span className="offpage__page">{data.dir === 'out' ? '→' : '←'} {data.pageName}</span>
      <span className="offpage__dev">{data.deviceName}</span>
      <span className="offpage__port">{data.portName}</span>
      {data.dir === 'in' && <Handle id="out" type="source" position={Position.Right} isConnectable={false} className="offpage__handle" />}
    </div>
  );
}

export default memo(OffPageView);
