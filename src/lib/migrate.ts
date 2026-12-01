/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * v1.25: 내 장비 템플릿 → 장비 라이브러리(규격)
 * 템플릿 하나 = 규격 v1. 이름+모델이 같은 규격이 이미 있으면 그 규격으로 합침(새로 만들지 않음).
 * 기종 코드가 없는 규격에는 코드를 채움
 */
import { instantiate, type DeviceTemplate } from '../templates';
import type { DeviceSpec } from '../types';
import { fillCodes, latestSpecs, prune, specFromNode } from './specs';

const sig = (name: string, model: string) => `${name.trim()}|${model.trim()}`;

export function templatesToSpecs(templates: DeviceTemplate[], specs: DeviceSpec[]) {
  const have = new Set([...latestSpecs(specs).values()].map((s) => sig(s.name || s.title, s.data.model ?? '')));
  const added: DeviceSpec[] = [];
  let merged = 0;
  for (const t of templates) {
    const key = sig(t.defaults.name, t.defaults.model);
    if (have.has(key)) {
      merged += 1;
      continue;
    }
    have.add(key);
    const tmp = instantiate(t, 'tmp', 0, 0);
    delete tmp.data.spec;
    const spec = specFromNode(tmp, { title: t.label || [t.defaults.name, t.defaults.model].filter(Boolean).join(' ') });
    // 같은 순간에 여러 개를 만들므로 id가 겹치지 않게
    spec.id = `${spec.id}${added.length.toString(36)}`;
    added.push(spec);
  }
  return { specs: fillCodes(prune([...specs, ...added])), added: added.length, merged };
}
