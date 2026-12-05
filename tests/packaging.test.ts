/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 설치본에 들어갈 파일: 메인 프로세스가 불러오는 파일이 package.json build.files 에 모두 있는지 (v1.31) */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const files: string[] = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).build.files;
const listed = (rel: string) => files.some((f) => f === rel || (f.endsWith('/**') && rel.startsWith(f.slice(0, -2))) || (f.includes('*') && new RegExp(`^${f.replace(/[.]/g, '\\.').replace(/\*\*/g, '.*').replace(/(?<!\.)\*/g, '[^/]*')}$`).test(rel)));

describe('설치본 파일 목록', () => {
  it('electron 폴더의 파일이 서로 불러오는 것(require)이 모두 들어감', () => {
    const seen = new Set<string>();
    const walk = (rel: string) => {
      if (seen.has(rel)) return;
      seen.add(rel);
      const src = fs.readFileSync(path.join(root, rel), 'utf8');
      for (const m of src.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
        if (target.endsWith('.cjs')) walk(target);
        else seen.add(target);
      }
    };
    walk('electron/main.cjs');
    walk('electron/preload.cjs');
    const missing = [...seen].filter((f) => !listed(f));
    expect(missing).toEqual([]);
    expect(seen.has('electron/backup.cjs')).toBe(true);
  });
});
