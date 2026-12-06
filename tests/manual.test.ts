/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
// 프로그램 안 사용 설명서 (tools/manual.mjs)
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildManual, makeSlugger, REPO_URL } from '../tools/manual.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

/** 임시 폴더에 작은 설명서 만들기 */
function tmpManual(files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manual-'));
  for (const [p, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    fs.writeFileSync(path.join(root, p), text);
  }
  return root;
}

describe('사용 설명서 만들기', () => {
  const files = buildManual({ root: ROOT, edition: 'standard', version: '9.9.9' });
  const html = [...files].filter(([p]) => p.endsWith('.html')) as [string, string][];

  it('한국어·영어 장이 같고 목차·10장까지 있다', () => {
    const pages = (code: string) => html.map(([p]) => p).filter((p) => p.startsWith(`manual/${code}/`)).map((p) => path.basename(p)).sort();
    expect(pages('ko')).toEqual(pages('en'));
    expect(pages('ko')).toContain('index.html');
    expect(pages('ko')).toContain('10-reference.html');
    expect(pages('ko').length).toBe(11);
  });

  it('스크립트 없이, CSP와 판 번호가 들어간다', () => {
    for (const [p, h] of html) {
      expect(h, p).not.toMatch(/<script|\son\w+=|javascript:/i);
      expect(h, p).toContain(`default-src 'none'`);
      expect(h, p).toContain('v9.9.9');
    }
  });

  it('저장소 전용 글은 빠지고 .md 링크는 .html로 바뀐다', () => {
    for (const [p, h] of html) {
      expect(h, p).not.toContain('repo-only');
      expect(h, p).not.toMatch(/href="(?!https?:)[^"]*\.md(#|")/);
    }
    const ko = files.get('manual/ko/10-reference.html') as string;
    expect(ko).not.toContain('manual-shots'); // "설명서 그림 다시 찍기"는 저장소 전용
    const en = files.get('manual/en/index.html') as string;
    expect(en).toContain(`href="${REPO_URL}CHANGELOG.md"`); // 저장소 파일은 GitHub 주소로
  });

  it('모든 내부 링크·앵커·그림이 있다', () => {
    for (const [p, h] of html) {
      const dir = path.posix.dirname(p);
      for (const m of h.matchAll(/(href|src)="([^"]+)"/g)) {
        const url = m[2];
        if (/^(https?:|mailto:|data:)/.test(url)) continue;
        const [file, raw] = url.split('#');
        const hash = raw && decodeURIComponent(raw);
        const target = file ? path.posix.normalize(path.posix.join(dir, file)) : p;
        expect(files.has(target), `${p} → ${url}`).toBe(true);
        if (hash && target.endsWith('.html')) expect(files.get(target) as string, `${p} → ${url}`).toContain(`id="${hash}"`);
      }
    }
  });

  it('언어 바꾸기 링크는 같은 장으로 간다', () => {
    expect(files.get('manual/ko/07-vault.html')).toContain('href="../en/07-vault.html"');
    expect(files.get('manual/en/07-vault.html')).toContain('href="../ko/07-vault.html"');
  });

  it('한국어 앵커는 GitHub 방식 그대로', () => {
    const slug = makeSlugger();
    expect(slug('전원·점검 탭')).toBe('전원점검-탭');
    expect(slug('장비 라이브러리 묶음 (.wdlib)')).toBe('장비-라이브러리-묶음-wdlib');
    expect(slug('Power · check tab')).toBe('power--check-tab');
    expect(slug('Power · check tab')).toBe('power--check-tab-1'); // 같은 제목은 번호가 붙음
  });

  it('깨진 링크·없는 앵커·없는 그림·언어별 장 차이는 빌드를 멈춘다', () => {
    const ok = { 'docs/manual/README.md': '# 목차\n\n[1장](01-a.md#가)\n', 'docs/manual/01-a.md': '# 1\n\n## 가\n', 'docs/manual/en/README.md': '# Contents\n\n[1](01-a.md)\n', 'docs/manual/en/01-a.md': '# 1\n' };
    expect(() => buildManual({ root: tmpManual(ok) })).not.toThrow();
    expect(() => buildManual({ root: tmpManual({ ...ok, 'docs/manual/01-a.md': '# 1\n\n[x](02-b.md)\n' }) })).toThrow(/02-b\.md/);
    expect(() => buildManual({ root: tmpManual({ ...ok, 'docs/manual/README.md': '# 목차\n\n[1장](01-a.md#나)\n' }) })).toThrow(/#나/);
    expect(() => buildManual({ root: tmpManual({ ...ok, 'docs/manual/01-a.md': '# 1\n\n![그림](images/x.png)\n' }) })).toThrow(/x\.png/);
    expect(() => buildManual({ root: tmpManual({ ...ok, 'docs/manual/02-b.md': '# 2\n' }) })).toThrow(/ko=.*02-b/);
  });

  it('.pro.md 장은 Pro판에만 들어간다', () => {
    const root = tmpManual({
      'docs/manual/README.md': '# 목차\n',
      'docs/manual/01-a.md': '# 1\n',
      'docs/manual/02-3d.pro.md': '# 3D\n',
      'docs/manual/en/README.md': '# Contents\n',
      'docs/manual/en/01-a.md': '# 1\n',
      'docs/manual/en/02-3d.pro.md': '# 3D\n',
    });
    expect(buildManual({ root, edition: 'standard' }).has('manual/ko/02-3d.html')).toBe(false);
    const pro = buildManual({ root, edition: 'pro' });
    expect(pro.has('manual/ko/02-3d.html')).toBe(true);
    expect(pro.has('manual/en/02-3d.html')).toBe(true);
    expect(pro.get('manual/ko/01-a.html')).toContain('href="02-3d.html"'); // 다음 장
  });
});

describe('설명서 글', () => {
  it('굵은 글씨 표시(**)가 그대로 남지 않는다 (예: "**바꾸기…**로"는 굵게 안 됨 → <strong>)', () => {
    const files = buildManual({ root: ROOT, edition: 'standard' });
    for (const [p, h] of files) {
      if (!p.endsWith('.html')) continue;
      const text = (h as string).replace(/<style>[\s\S]*?<\/style>/, '').replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<code>[\s\S]*?<\/code>/g, '');
      expect(text, p).not.toContain('**');
    }
  });
});

describe('판별 글 (standard-only, pro-only)', () => {
  const root = tmpManual({
    'docs/manual/README.md': '# 목차\n\n공통\n<!-- standard-only -->\n공개판 글 [MPL](01-a.md)\n<!-- /standard-only -->\n<!-- pro-only\nPro판 글 [3D](02-3d.pro.md)\n-->\n끝\n',
    'docs/manual/01-a.md': '# 1\n',
    'docs/manual/02-3d.pro.md': '# 3D\n',
    'docs/manual/en/README.md': '# Contents\n',
    'docs/manual/en/01-a.md': '# 1\n',
    'docs/manual/en/02-3d.pro.md': '# 3D\n',
  });
  it('공개판: standard-only 글은 보이고 pro-only 글은 빠진다', () => {
    const h = buildManual({ root, edition: 'standard' }).get('manual/ko/index.html') as string;
    expect(h).toContain('공개판 글');
    expect(h).not.toContain('Pro판 글');
    expect(h).not.toMatch(/standard-only|pro-only/);
  });
  it('Pro판: pro-only 글이 보이고(링크도 바뀜) standard-only 글은 빠진다', () => {
    const h = buildManual({ root, edition: 'pro' }).get('manual/ko/index.html') as string;
    expect(h).toContain('Pro판 글');
    expect(h).toContain('href="02-3d.html"');
    expect(h).not.toContain('공개판 글');
    expect(h).not.toMatch(/standard-only|pro-only|-->/);
  });
  // Pro판 장(11-3d.pro.md)은 Pro판 저장소에만 있음
  it.runIf(fs.existsSync(path.join(ROOT, 'docs/manual/11-3d.pro.md')))('실제 설명서: Pro판에는 소스 빌드·MPL·Issues가 없고 Pro 파일 이름이 나온다', () => {
    const pro = buildManual({ root: ROOT, edition: 'pro' });
    for (const code of ['ko', 'en']) {
      const install = pro.get(`manual/${code}/01-install.html`) as string;
      expect(install).toContain('WiringDiagram-Pro-');
      expect(install).not.toContain('git clone');
      expect(pro.get(`manual/${code}/index.html`)).not.toContain('MPL-2.0');
      expect(pro.get(`manual/${code}/10-reference.html`)).not.toContain('/issues');
    }
    const std = buildManual({ root: ROOT, edition: 'standard' });
    expect(std.get('manual/en/01-install.html')).toContain('git clone');
    expect(std.get('manual/en/01-install.html')).not.toContain('WiringDiagram-Pro-');
  });
});
