/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 프로그램 안 사용 설명서 (v1.32): docs/manual 의 Markdown → 인터넷 없이 보는 HTML
//   - 빌드할 때 vite 플러그인(vite.config.ts)이 dist/manual/{ko,en}/*.html 로 만듦
//   - 스크립트 없는 정적 페이지 (CSP: 스크립트 금지, 그림은 같은 폴더만)
//   - 링크: 설명서 안 .md → .html, 저장소 파일(../../X) → GitHub 주소, 그림은 함께 복사
//   - 깨진 링크·없는 그림·없는 앵커가 있으면 빌드 실패
//   - <!-- repo-only --> … <!-- /repo-only --> 는 저장소(GitHub)에서만 보임
//   - NN-이름.pro.md 는 Pro판 빌드에만 들어감
import fs from 'node:fs';
import path from 'node:path';
import { Marked, Renderer, TextRenderer } from 'marked';

export const REPO_URL = 'https://github.com/littlemadoros/Wiring-Diagram-OOS/blob/main/';
export const MANUAL_LANGS = [
  { code: 'ko', dir: 'docs/manual', name: '한국어', title: { standard: '장비 배선도 사용 설명서', pro: '장비 배선도 Pro 사용 설명서' }, toc: '목차', prev: '이전', next: '다음', home: '처음', foot: '제작 TheFineSoft · 기획 Littlemadoros' },
  { code: 'en', dir: 'docs/manual/en', name: 'English', title: { standard: 'Wiring Diagram User Manual', pro: 'Wiring Diagram Pro User Manual' }, toc: 'Contents', prev: 'Previous', next: 'Next', home: 'Start', foot: 'By TheFineSoft · Planning Littlemadoros' },
];

/** GitHub 과 같은 앵커 이름: 소문자, 글자·숫자·공백·-·_ 만, 공백 → -, 겹치면 -1, -2 */
export function makeSlugger() {
  const seen = new Map();
  return (text) => {
    const base = text.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * 저장소에서만 보일 글 빼기.
 *  repo-only: GitHub에서만 (장 사이 이동 줄, 그림 다시 찍기 등)
 *  standard-only: 공개판 프로그램과 GitHub에서만, Pro판 프로그램에서는 빠짐 (소스에서 빌드, MPL 등)
 *  pro-only: "<!-- pro-only" 줄부터 "-->" 줄까지 주석 안에 쓴 글. GitHub에서는 안 보이고 Pro판 프로그램에서만 보임
 */
const strip = (md, edition) => {
  let out = md.replace(/<!--\s*repo-only\s*-->[\s\S]*?<!--\s*\/repo-only\s*-->\n?/g, '');
  if (edition === 'pro') {
    out = out.replace(/<!--\s*standard-only\s*-->[\s\S]*?<!--\s*\/standard-only\s*-->\n?/g, '');
    out = out.replace(/<!--\s*pro-only\s*\n([\s\S]*?)\n-->\n?/g, '$1\n');
  } else {
    out = out.replace(/<!--\s*\/?standard-only\s*-->\n?/g, '');
    out = out.replace(/<!--\s*pro-only\s*\n[\s\S]*?\n-->\n?/g, '');
  }
  return out;
};

/** 한 언어의 장(章) 목록: README.md(처음) + NN-*.md (+ Pro판이면 NN-*.pro.md) */
function chaptersOf(root, lang, edition) {
  const dir = path.join(root, lang.dir);
  const names = fs.readdirSync(dir).filter((f) => /^\d\d-[\w-]+(\.pro)?\.md$/.test(f) && (edition === 'pro' || !f.endsWith('.pro.md')));
  names.sort();
  return [{ src: 'README.md', out: 'index.html' }, ...names.map((f) => ({ src: f, out: f.replace(/(\.pro)?\.md$/, '.html') }))].map((c) => {
    const md = strip(fs.readFileSync(path.join(dir, c.src), 'utf8'), edition);
    const h1 = md.match(/^#\s+(.+)$/m);
    return { ...c, md, title: h1 ? h1[1].replace(/[`*_]/g, '').trim() : c.out };
  });
}

/**
 * 설명서 만들기.
 * @returns {Map<string, Buffer|string>} manual/ 아래 경로 → 내용 (html·그림)
 */
export function buildManual({ root, edition = 'standard', version = '' }) {
  const files = new Map();
  const errors = [];
  const all = Object.fromEntries(MANUAL_LANGS.map((l) => [l.code, chaptersOf(root, l, edition)]));

  for (const lang of MANUAL_LANGS) {
    const chapters = all[lang.code];
    const dir = path.join(root, lang.dir);
    const outOf = new Map(chapters.map((c) => [c.src, c.out]));
    const anchors = new Map(); // out → Set(앵커)
    const pages = [];

    for (const ch of chapters) {
      const slug = makeSlugger();
      const ids = new Set();
      const where = `${lang.dir}/${ch.src}`;
      /** 링크·그림 주소 바꾸기 */
      const link = (href, isImage) => {
        if (!href || /^(https?:|mailto:|data:)/i.test(href)) return href;
        if (href.startsWith('#')) return href;
        const [p, hash] = href.split('#');
        const abs = path.normalize(path.join(dir, decodeURI(p)));
        const rel = path.relative(root, abs).split(path.sep).join('/');
        if (isImage || /\.(png|jpe?g|gif|svg|webp)$/i.test(p)) {
          if (!fs.existsSync(abs)) {
            errors.push(`${where}: 그림 없음 ${href}`);
            return href;
          }
          // 언어 폴더 안의 그림은 그 언어 폴더로, 저장소의 다른 그림(로고 등)은 assets 로
          const inLang = rel.startsWith(`${lang.dir}/images/`);
          const target = inLang ? `manual/${lang.code}/images/${path.basename(abs)}` : `manual/assets/${path.basename(abs)}`;
          if (!files.has(target)) files.set(target, fs.readFileSync(abs));
          return inLang ? `images/${path.basename(abs)}` : `../assets/${path.basename(abs)}`;
        }
        if (/\.md$/i.test(p)) {
          // 같은 언어의 장
          if (path.dirname(abs) === dir && outOf.has(path.basename(abs))) return outOf.get(path.basename(abs)) + (hash ? `#${hash}` : '');
          if (path.dirname(abs) === dir && fs.existsSync(abs.replace(/\.md$/, '.pro.md'))) return null; // Pro판에만 있는 장: 링크 빼기
          // 다른 언어의 장
          for (const other of MANUAL_LANGS) {
            if (other === lang || path.dirname(abs) !== path.join(root, other.dir)) continue;
            const o = all[other.code].find((c) => c.src === path.basename(abs));
            if (o) return `../${other.code}/${o.out}${hash ? `#${hash}` : ''}`;
          }
        }
        // 저장소의 다른 파일 → 공개판 GitHub (프로그램 밖).
        // Pro판 저장소에는 공개판 저장소 파일(LICENSE·CHANGELOG.md 등)이 없으므로 있는지 확인은 공개판 저장소에서만
        const publicRepo = fs.existsSync(path.join(root, 'LICENSE'));
        if (!rel.startsWith('..') && (fs.existsSync(abs) || (!publicRepo && !rel.startsWith('docs/')))) return REPO_URL + rel + (hash ? `#${hash}` : '');
        errors.push(`${where}: 찾을 수 없는 링크 ${href}`);
        return href;
      };

      const marked = new Marked({ gfm: true });
      marked.use({
        walkTokens(token) {
          if (token.type === 'link' || token.type === 'image') {
            const h = link(token.href, token.type === 'image');
            if (h === null) {
              token.type = 'text';
              token.raw = token.text;
              token.escaped = false;
            } else token.href = h;
          }
          if (token.type === 'html') token.text = token.text.replace(/(<img\b[^>]*\bsrc=")([^"]+)(")/gi, (_m, a, src, b) => a + link(src, true) + b);
        },
        renderer: {
          heading({ tokens, depth }) {
            const text = this.parser.parseInline(tokens, new TextRenderer());
            const id = slug(text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
            ids.add(id);
            return `<h${depth} id="${esc(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
          },
          table(token) {
            return `<div class="table">${Renderer.prototype.table.call(this, token)}</div>\n`;
          },
        },
      });
      const body = marked.parse(ch.md);
      anchors.set(ch.out, ids);
      pages.push({ ch, body });
    }

    // 앵커 확인 (모든 장을 만든 뒤)
    for (const { ch, body } of pages) {
      for (const m of body.matchAll(/href="([^"#:]*\.html)?#([^"]+)"/g)) {
        const page = m[1] || ch.out;
        if (m[1]?.startsWith('../')) continue; // 다른 언어는 아래에서 같은 구조로 확인됨
        const set = anchors.get(page);
        if (!set) errors.push(`${lang.dir}/${ch.src}: 없는 장 ${page}`);
        else if (!set.has(decodeURIComponent(m[2]))) errors.push(`${lang.dir}/${ch.src}: 없는 앵커 ${page}#${decodeURIComponent(m[2])}`);
      }
    }

    const title = lang.title[edition] ?? lang.title.standard;
    pages.forEach(({ ch, body }, i) => {
      const prev = pages[i - 1]?.ch;
      const next = pages[i + 1]?.ch;
      const side = pages
        .map(({ ch: c }) => `<li${c === ch ? ' class="on"' : ''}><a href="${c.out}">${esc(c.out === 'index.html' ? lang.home : c.title)}</a></li>`)
        .join('');
      const langs = MANUAL_LANGS.map((l) => {
        if (l === lang) return `<b>${esc(l.name)}</b>`;
        const same = all[l.code].find((c) => c.out === ch.out) ? ch.out : 'index.html';
        return `<a href="../${l.code}/${same}" hreflang="${l.code}">${esc(l.name)}</a>`;
      }).join(' · ');
      const pager = `<nav class="pager">${prev ? `<a class="prev" href="${prev.out}">← ${esc(lang.prev)}: ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="${next.out}">${esc(lang.next)}: ${esc(next.title)} →</a>` : '<span></span>'}</nav>`;
      const html = `<!doctype html>
<html lang="${lang.code}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(ch.out === 'index.html' ? title : `${ch.title} — ${title}`)}</title>
<style>${CSS}</style>
</head>
<body>
<header class="top"><a class="brand" href="index.html">${esc(title)}</a>${version ? `<span class="ver">v${esc(version)}</span>` : ''}<nav class="langs">${langs}</nav></header>
<div class="wrap">
<nav class="side" aria-label="${esc(lang.toc)}"><ol>${side}</ol></nav>
<main class="doc">
${body}
${pager}
<footer>${esc(lang.foot)}</footer>
</main>
</div>
</body>
</html>
`;
      files.set(`manual/${lang.code}/${ch.out}`, html);
    });
  }

  // 언어마다 같은 장이 있는지
  const [a, b] = MANUAL_LANGS.map((l) => all[l.code].map((c) => c.out).join(','));
  if (a !== b) errors.push(`언어별 장이 다릅니다: ko=${a} / en=${b}`);
  if (errors.length) throw new Error(`사용 설명서를 만들 수 없습니다:\n${errors.join('\n')}`);
  return files;
}

/** vite 플러그인: 빌드 결과에 manual/ 넣기, 개발 서버에서는 요청마다 새로 만들기 */
export function manualPlugin({ root, edition, version }) {
  return {
    name: 'wiring-diagram-manual',
    generateBundle() {
      for (const [fileName, source] of buildManual({ root, edition, version })) this.emitFile({ type: 'asset', fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url || '').split('?')[0]);
        if (!url.startsWith('/manual/')) return next();
        try {
          const f = buildManual({ root, edition, version }).get(url.slice(1));
          if (!f) return next();
          res.setHeader('Content-Type', url.endsWith('.html') ? 'text/html; charset=utf-8' : 'image/png');
          res.end(f);
        } catch (err) {
          res.statusCode = 500;
          res.end(String(err.message));
        }
      });
    },
  };
}

const CSS = `
:root{--bg:#fff;--fg:#1f2328;--muted:#5d6670;--line:#d8dee4;--soft:#f5f7f9;--accent:#0f766e;--code:#eef1f4}
@media (prefers-color-scheme:dark){:root{--bg:#16191d;--fg:#e6e9ec;--muted:#9aa4ae;--line:#2f353c;--soft:#1e2227;--accent:#2dd4bf;--code:#242a30}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.65 "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",system-ui,sans-serif}
a{color:var(--accent)}
.top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:10px 20px;background:var(--bg);border-bottom:1px solid var(--line)}
.brand{font-weight:700;color:var(--fg);text-decoration:none}
.ver{color:var(--muted);font-size:13px}
.langs{margin-left:auto;font-size:14px;color:var(--muted)}
.langs b{color:var(--fg)}
.wrap{display:flex;align-items:flex-start;max-width:1280px;margin:0 auto}
.side{position:sticky;top:49px;flex:0 0 250px;max-height:calc(100vh - 49px);overflow:auto;padding:16px 8px 24px 16px;border-right:1px solid var(--line)}
.side ol{list-style:none;margin:0;padding:0}
.side li a{display:block;padding:5px 10px;border-radius:6px;color:var(--fg);text-decoration:none;font-size:14px}
.side li a:hover{background:var(--soft)}
.side li.on a{background:var(--soft);color:var(--accent);font-weight:700}
.doc{flex:1;min-width:0;padding:8px 36px 40px}
h1{font-size:28px;margin:18px 0 12px}
h2{font-size:21px;margin:30px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line)}
h3{font-size:17px;margin:22px 0 8px}
img{max-width:100%;height:auto;border:1px solid var(--line);border-radius:6px}
h1+p img,img[alt="TheFineSoft"]{border:0}
code{background:var(--code);padding:1px 5px;border-radius:4px;font:13px/1.5 Consolas,"D2Coding",ui-monospace,monospace}
pre{background:var(--code);padding:12px 14px;border-radius:8px;overflow:auto}
pre code{padding:0;background:none}
.table{overflow-x:auto;margin:12px 0}
table{border-collapse:collapse;font-size:14px}
th,td{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}
th{background:var(--soft)}
blockquote{margin:12px 0;padding:8px 14px;border-left:4px solid var(--accent);background:var(--soft);color:var(--fg)}
blockquote p{margin:4px 0}
.pager{display:flex;justify-content:space-between;gap:12px;margin-top:36px;padding-top:14px;border-top:1px solid var(--line);font-size:14px}
footer{margin-top:24px;color:var(--muted);font-size:13px}
@media (max-width:820px){.side{display:none}.doc{padding:8px 16px 32px}}
`;
