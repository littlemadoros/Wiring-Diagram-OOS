/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 도면 보관함: SQLite(node:sqlite, Electron 내장) 한 파일에 모든 도면과 버전 기록 보관
// - 버전 내용은 JSON을 압축(deflate)해 저장
// - 장비 사진(data URL)은 images 표에 한 번만 저장하고 버전에는 "img:<sha1>" 참조만 남김
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

/** 3D 설치도 면 사진 키 */
const FACE_KEYS = ['front', 'back', 'left', 'right', 'top'];

const SCHEMA_VERSION = 1;

class Library {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const { DatabaseSync } = require('node:sqlite');
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS drawings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        drawing_no TEXT NOT NULL DEFAULT '',
        site TEXT NOT NULL DEFAULT '',
        revision TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        latest_ver INTEGER NOT NULL DEFAULT 0,
        node_count INTEGER NOT NULL DEFAULT 0,
        edge_count INTEGER NOT NULL DEFAULT 0,
        source_path TEXT,
        deleted_at TEXT
      );
      CREATE TABLE IF NOT EXISTS versions (
        drawing_id TEXT NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
        ver INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        comment TEXT NOT NULL DEFAULT '',
        revision TEXT NOT NULL DEFAULT '',
        node_count INTEGER NOT NULL DEFAULT 0,
        edge_count INTEGER NOT NULL DEFAULT 0,
        sha1 TEXT NOT NULL,
        content BLOB NOT NULL,
        PRIMARY KEY (drawing_id, ver)
      );
      CREATE TABLE IF NOT EXISTS images (sha1 TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS idx_drawings_updated ON drawings(updated_at DESC);
    `);
    const cur = this.getMeta('schema_version');
    if (!cur) this.setMeta('schema_version', String(SCHEMA_VERSION));
    else if (Number(cur) > SCHEMA_VERSION) throw new Error('보관함이 더 새로운 버전의 프로그램에서 만들어졌습니다. 프로그램을 업데이트하세요.');
    this.migrateProjects();
  }

  /**
   * v1.27 프로젝트: 표·열 추가 (열만 늘리므로 예전 프로그램도 그대로 열 수 있음 — schema_version 은 그대로)
   * 기존 도면은 최신 버전에서 프로젝트·케이블 번호를 읽어 채움
   */
  migrateProjects() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        site TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'design',
        data TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    const cols = new Set(this.db.prepare('PRAGMA table_info(drawings)').all().map((c) => c.name));
    const add = [
      ['project_id', 'TEXT'],
      ['discipline', "TEXT NOT NULL DEFAULT ''"],
      ['seq', 'INTEGER'],
      ['status', "TEXT NOT NULL DEFAULT 'draft'"],
      ['sort_order', 'INTEGER NOT NULL DEFAULT 0'],
      ['cable_nos', "TEXT NOT NULL DEFAULT '[]'"],
    ].filter(([c]) => !cols.has(c));
    for (const [c, t] of add) this.db.exec(`ALTER TABLE drawings ADD COLUMN ${c} ${t}`);
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_drawings_project ON drawings(project_id)');
    if (this.getMeta('projects_ready') === '1') return;
    this.tx(() => {
      for (const d of this.db.prepare('SELECT id FROM drawings').all()) {
        const row = this.db.prepare('SELECT content FROM versions WHERE drawing_id = ? ORDER BY ver DESC LIMIT 1').get(d.id);
        if (!row) continue;
        try {
          this.indexDrawing(d.id, JSON.parse(zlib.inflateSync(row.content).toString('utf8')));
        } catch {
          /* 읽을 수 없는 버전은 건너뜀 */
        }
      }
      this.setMeta('projects_ready', '1');
    });
  }

  /** 도면 내용에서 프로젝트·분야·케이블 번호를 읽어 drawings 열에 기록 (보관함 목록·프로젝트 집계용) */
  indexDrawing(id, doc) {
    const ref = doc?.meta?.project;
    const projectId = ref && typeof ref.id === 'string' ? this.resolveProject(ref) : null;
    const nos = [...new Set((doc?.edges ?? []).map((e) => String(e?.data?.cableNo ?? '').trim()).filter(Boolean))];
    this.db
      .prepare('UPDATE drawings SET project_id = ?, discipline = ?, seq = ?, cable_nos = ? WHERE id = ?')
      .run(projectId, projectId ? String(ref.discipline ?? '') : '', projectId && Number.isFinite(ref.seq) ? ref.seq : null, JSON.stringify(nos), id);
  }

  /**
   * 도면에 적힌 프로젝트(사본)를 이 보관함의 프로젝트 id 로.
   * 다른 PC에서 온 도면: 같은 id가 있으면 그것, 같은 번호(code)가 있으면 같은 공사로 보고 그것, 없으면 사본으로 새로 만듦
   */
  resolveProject(ref) {
    if (this.db.prepare('SELECT id FROM projects WHERE id = ?').get(ref.id)) return ref.id;
    const code = String(ref.code ?? '').trim();
    if (!code) return null;
    const same = this.db.prepare('SELECT id FROM projects WHERE code = ?').get(code);
    if (same) return same.id;
    const now = new Date().toISOString();
    const data = { client: ref.client ?? '', note: '다른 PC에서 받은 도면으로 만든 프로젝트' };
    this.db.prepare('INSERT INTO projects(id, code, name, site, status, data, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)').run(ref.id, code, String(ref.name ?? code), '', 'design', JSON.stringify(data), now, now);
    return ref.id;
  }

  // ── 프로젝트 ──
  rowToProject(r) {
    let data = {};
    try {
      data = JSON.parse(r.data || '{}');
    } catch {
      /* 무시 */
    }
    return { ...data, id: r.id, code: r.code, name: r.name, site: r.site, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at, drawingCount: r.drawingCount ?? 0 };
  }

  projects() {
    return this.db
      .prepare(`SELECT p.*, (SELECT COUNT(*) FROM drawings d WHERE d.project_id = p.id AND d.deleted_at IS NULL) AS drawingCount FROM projects p ORDER BY p.code COLLATE NOCASE`)
      .all()
      .map((r) => this.rowToProject(r));
  }

  project(id) {
    const r = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    return r ? this.rowToProject(r) : null;
  }

  /** 프로젝트 저장 (id 없으면 새로). 번호(code)는 비어 있으면 안 되고 겹치면 안 됨 */
  saveProject(p) {
    const code = String(p?.code ?? '').trim();
    const name = String(p?.name ?? '').trim();
    if (!code) throw new Error('프로젝트 번호를 입력하세요.');
    if (!name) throw new Error('프로젝트 이름을 입력하세요.');
    const id = p.id || crypto.randomUUID();
    const dup = this.db.prepare('SELECT id FROM projects WHERE code = ? COLLATE NOCASE AND id <> ?').get(code, id);
    if (dup) throw new Error(`프로젝트 번호 '${code}'은(는) 이미 있습니다.`);
    const now = new Date().toISOString();
    const { id: _i, code: _c, name: _n, site, status, createdAt: _ca, updatedAt: _ua, drawingCount: _dc, ...data } = p;
    const exists = this.db.prepare('SELECT created_at FROM projects WHERE id = ?').get(id);
    if (exists) this.db.prepare('UPDATE projects SET code = ?, name = ?, site = ?, status = ?, data = ?, updated_at = ? WHERE id = ?').run(code, name, String(site ?? ''), String(status || 'design'), JSON.stringify(data), now, id);
    else this.db.prepare('INSERT INTO projects(id, code, name, site, status, data, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)').run(id, code, name, String(site ?? ''), String(status || 'design'), JSON.stringify(data), now, now);
    return this.project(id);
  }

  /** 프로젝트 지우기: 도면이 남아 있으면 거절 (휴지통 도면은 미분류로) */
  deleteProject(id) {
    const n = this.db.prepare('SELECT COUNT(*) AS n FROM drawings WHERE project_id = ? AND deleted_at IS NULL').get(id).n;
    if (n) throw new Error(`이 프로젝트에 도면 ${n}개가 있습니다. 도면을 다른 프로젝트나 미분류로 옮긴 뒤 지우세요.`);
    this.tx(() => {
      this.db.prepare('UPDATE drawings SET project_id = NULL WHERE project_id = ?').run(id);
      this.db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    });
  }

  /** 도면 상태 (작성중·검토중·승인·폐기). 도면 내용은 그대로라 새 버전이 생기지 않음 */
  setDrawingStatus(id, status) {
    this.db.prepare('UPDATE drawings SET status = ? WHERE id = ?').run(String(status || 'draft'), id);
  }

  /** 프로젝트 안 다른 도면들이 쓰는 케이블 번호 (exceptId 도면 제외) */
  projectCables(projectId, exceptId) {
    return this.db
      .prepare('SELECT id, title, drawing_no AS drawingNo, cable_nos AS cableNos FROM drawings WHERE project_id = ? AND deleted_at IS NULL AND id <> ?')
      .all(projectId, exceptId ?? '')
      .map((r) => ({ ...r, cableNos: JSON.parse(r.cableNos || '[]') }));
  }

  /**
   * 여러 도면을 한 번에 프로젝트로 옮기기 (projectRef null → 미분류). 도면마다 새 버전으로 저장.
   * 분야·일련번호는 같은 프로젝트로 옮길 때만 유지
   */
  assignProject(ids, ref, author) {
    let moved = 0;
    for (const id of ids) {
      const { content } = this.get(id);
      const doc = JSON.parse(content);
      const old = doc.meta?.project;
      if ((old?.id ?? null) === (ref?.id ?? null)) continue;
      doc.meta = doc.meta ?? {};
      if (ref) doc.meta.project = { id: ref.id, code: ref.code, name: ref.name, ...(ref.client ? { client: ref.client } : {}) };
      else delete doc.meta.project;
      this.save(JSON.stringify(doc), { author, comment: ref ? `프로젝트 지정: ${ref.code} ${ref.name}` : '프로젝트에서 뺌 (미분류)' });
      moved++;
    }
    return moved;
  }

  getMeta(key) {
    return this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)?.value ?? null;
  }
  setMeta(key, value) {
    this.db.prepare('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** 사진을 images 표로 빼고 참조로 바꾼 JSON */
  packImages(doc) {
    const put = this.db.prepare('INSERT OR IGNORE INTO images(sha1, data) VALUES(?, ?)');
    for (const n of doc.nodes ?? []) {
      const img = n?.data?.panel?.image;
      if (typeof img === 'string' && img.startsWith('data:')) {
        const h = crypto.createHash('sha1').update(img).digest('hex');
        put.run(h, img);
        n.data.panel.image = `img:${h}`;
      }      // 3D 설치도 면 사진
      const f = n?.data?.faces;
      if (f && typeof f === 'object') {
        for (const k of FACE_KEYS) {
          if (typeof f[k] === 'string' && f[k].startsWith('data:')) {
            const h = crypto.createHash('sha1').update(f[k]).digest('hex');
            put.run(h, f[k]);
            f[k] = `img:${h}`;
          }
        }
      }
    }
    // 규격 사본의 실물 사진
    for (const sp of doc.specs ?? []) {
      const img = sp?.data?.panel?.image;
      if (typeof img === 'string' && img.startsWith('data:')) {
        const h = crypto.createHash('sha1').update(img).digest('hex');
        put.run(h, img);
        sp.data.panel.image = `img:${h}`;
      }
      const sf = sp?.data?.faces;
      if (sf && typeof sf === 'object') {
        for (const k of FACE_KEYS) {
          if (typeof sf[k] === 'string' && sf[k].startsWith('data:')) {
            const h = crypto.createHash('sha1').update(sf[k]).digest('hex');
            put.run(h, sf[k]);
            sf[k] = `img:${h}`;
          }
        }
      }
    }
    // 페이지 배경 이미지
    for (const p of doc.pages ?? []) {
      const img = p?.bg?.image;
      if (typeof img === 'string' && img.startsWith('data:')) {
        const h = crypto.createHash('sha1').update(img).digest('hex');
        put.run(h, img);
        p.bg.image = `img:${h}`;
      }
    }
    // 주석 그림
    for (const n of doc.notes ?? []) {
      if (typeof n?.image === 'string' && n.image.startsWith('data:')) {
        const h = crypto.createHash('sha1').update(n.image).digest('hex');
        put.run(h, n.image);
        n.image = `img:${h}`;
      }
    }
    return doc;
  }

  unpackImages(doc) {
    const get = this.db.prepare('SELECT data FROM images WHERE sha1 = ?');
    for (const n of doc.nodes ?? []) {
      const img = n?.data?.panel?.image;
      if (typeof img === 'string' && img.startsWith('img:')) n.data.panel.image = get.get(img.slice(4))?.data ?? '';
      const f = n?.data?.faces;
      if (f && typeof f === 'object') for (const k of FACE_KEYS) if (typeof f[k] === 'string' && f[k].startsWith('img:')) f[k] = get.get(f[k].slice(4))?.data ?? '';
    }
    for (const n of doc.notes ?? []) {
      if (typeof n?.image === 'string' && n.image.startsWith('img:')) n.image = get.get(n.image.slice(4))?.data ?? '';
    }
    for (const p of doc.pages ?? []) {
      const img = p?.bg?.image;
      if (typeof img === 'string' && img.startsWith('img:')) p.bg.image = get.get(img.slice(4))?.data ?? '';
    }
    for (const sp of doc.specs ?? []) {
      const img = sp?.data?.panel?.image;
      if (typeof img === 'string' && img.startsWith('img:')) sp.data.panel.image = get.get(img.slice(4))?.data ?? '';
      const sf = sp?.data?.faces;
      if (sf && typeof sf === 'object') for (const k of FACE_KEYS) if (typeof sf[k] === 'string' && sf[k].startsWith('img:')) sf[k] = get.get(sf[k].slice(4))?.data ?? '';
    }
    return doc;
  }

  list() {
    return this.db
      .prepare(
        `SELECT d.id, d.title, d.drawing_no AS drawingNo, d.site, d.revision, d.created_at AS createdAt, d.updated_at AS updatedAt,
                d.latest_ver AS latestVer, d.node_count AS nodeCount, d.edge_count AS edgeCount, d.source_path AS sourcePath,
                d.project_id AS projectId, d.discipline, d.seq, d.status, d.cable_nos AS cableNos,
                (SELECT COUNT(*) FROM versions v WHERE v.drawing_id = d.id) AS versionCount,
                (SELECT SUM(LENGTH(content)) FROM versions v WHERE v.drawing_id = d.id) AS bytes
         FROM drawings d WHERE d.deleted_at IS NULL ORDER BY d.updated_at DESC`,
      )
      .all()
      .map((r) => ({ ...r, cableCount: JSON.parse(r.cableNos || '[]').length, cableNos: undefined }));
  }

  versions(id) {
    return this.db
      .prepare(
        `SELECT ver, created_at AS createdAt, author, comment, revision, node_count AS nodeCount, edge_count AS edgeCount, LENGTH(content) AS bytes
         FROM versions WHERE drawing_id = ? ORDER BY ver DESC`,
      )
      .all(id);
  }

  /** 버전 내용(JSON 문자열). ver 생략 시 최신 */
  get(id, ver) {
    const row = ver
      ? this.db.prepare('SELECT ver, content FROM versions WHERE drawing_id = ? AND ver = ?').get(id, ver)
      : this.db.prepare('SELECT ver, content FROM versions WHERE drawing_id = ? ORDER BY ver DESC LIMIT 1').get(id);
    if (!row) throw new Error('보관함에 해당 도면(버전)이 없습니다.');
    const doc = this.unpackImages(JSON.parse(zlib.inflateSync(row.content).toString('utf8')));
    return { ver: row.ver, content: JSON.stringify(doc) };
  }

  /**
   * 새 버전으로 저장. 내용이 최신 버전과 같으면 저장하지 않고 그 버전 번호를 돌려줌.
   * doc.meta.docId 가 도면 id (없으면 새로 만듦)
   */
  save(content, { author = '', comment = '', sourcePath = null } = {}) {
    const doc = JSON.parse(content);
    doc.meta = doc.meta ?? {};
    if (!doc.meta.docId) doc.meta.docId = crypto.randomUUID();
    const id = doc.meta.docId;
    const now = new Date().toISOString();
    return this.tx(() => {
      const packed = JSON.stringify(this.packImages(structuredClone(doc)));
      const sha1 = crypto.createHash('sha1').update(packed).digest('hex');
      const latest = this.db.prepare('SELECT ver, sha1 FROM versions WHERE drawing_id = ? ORDER BY ver DESC LIMIT 1').get(id);
      const nodeCount = doc.nodes?.length ?? 0;
      const edgeCount = doc.edges?.length ?? 0;
      const revision = String(doc.meta.revision ?? '');
      const head = this.db.prepare('SELECT id FROM drawings WHERE id = ?').get(id);
      if (!head) {
        this.db
          .prepare('INSERT INTO drawings(id, title, drawing_no, site, revision, created_at, updated_at, source_path) VALUES(?, ?, ?, ?, ?, ?, ?, ?)')
          .run(id, doc.title ?? '', doc.meta.drawingNo ?? '', doc.meta.site ?? '', revision, now, now, sourcePath);
      } else {
        // 지운 도면을 다시 저장하면 되살림
        this.db.prepare('UPDATE drawings SET deleted_at = NULL WHERE id = ?').run(id);
      }
      this.indexDrawing(id, doc);
      if (latest && latest.sha1 === sha1) return { id, ver: latest.ver, created: false, content: JSON.stringify(doc) };
      const ver = (latest?.ver ?? 0) + 1;
      this.db
        .prepare('INSERT INTO versions(drawing_id, ver, created_at, author, comment, revision, node_count, edge_count, sha1, content) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, ver, now, author, comment, revision, nodeCount, edgeCount, sha1, zlib.deflateSync(Buffer.from(packed, 'utf8')));
      this.db
        .prepare(
          `UPDATE drawings SET title = ?, drawing_no = ?, site = ?, revision = ?, updated_at = ?, latest_ver = ?, node_count = ?, edge_count = ?,
           source_path = COALESCE(?, source_path) WHERE id = ?`,
        )
        .run(doc.title ?? '', doc.meta.drawingNo ?? '', doc.meta.site ?? '', revision, now, ver, nodeCount, edgeCount, sourcePath, id);
      return { id, ver, created: true, content: JSON.stringify(doc) };
    });
  }

  setComment(id, ver, comment) {
    this.db.prepare('UPDATE versions SET comment = ? WHERE drawing_id = ? AND ver = ?').run(comment, id, ver);
  }

  /** 휴지통으로 (버전은 남김) */
  remove(id) {
    this.db.prepare('UPDATE drawings SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  }

  trash() {
    return this.db.prepare('SELECT id, title, drawing_no AS drawingNo, deleted_at AS deletedAt, latest_ver AS latestVer FROM drawings WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').all();
  }

  restore(id) {
    this.db.prepare('UPDATE drawings SET deleted_at = NULL WHERE id = ?').run(id);
  }

  /** 완전 삭제 + 쓰이지 않는 사진 정리 */
  purge(id) {
    this.tx(() => {
      this.db.prepare('DELETE FROM versions WHERE drawing_id = ?').run(id);
      this.db.prepare('DELETE FROM drawings WHERE id = ?').run(id);
    });
    this.gcImages();
  }

  gcImages() {
    const used = new Set();
    for (const r of this.db.prepare('SELECT content FROM versions').iterate()) {
      const text = zlib.inflateSync(r.content).toString('utf8');
      for (const m of text.matchAll(/"img:([0-9a-f]{40})"/g)) used.add(m[1]);
    }
    const del = this.db.prepare('DELETE FROM images WHERE sha1 = ?');
    let removed = 0;
    for (const r of this.db.prepare('SELECT sha1 FROM images').all()) if (!used.has(r.sha1)) removed += Number(del.run(r.sha1).changes);
    return removed;
  }

  findByPath(p) {
    return this.db.prepare('SELECT id FROM drawings WHERE source_path = ? AND deleted_at IS NULL').get(p)?.id ?? null;
  }

  stats() {
    const size = fs.existsSync(this.file) ? fs.statSync(this.file).size : 0;
    const c = this.db.prepare('SELECT (SELECT COUNT(*) FROM drawings WHERE deleted_at IS NULL) AS drawings, (SELECT COUNT(*) FROM versions) AS versions, (SELECT COUNT(*) FROM images) AS images').get();
    return { ...c, bytes: size, file: this.file };
  }

  /** 사용 중에도 안전한 백업 (VACUUM INTO) */
  backup(target) {
    if (fs.existsSync(target)) fs.unlinkSync(target);
    this.db.prepare('VACUUM INTO ?').run(target);
  }

  /** 자동 백업: 지난 백업 뒤로 바뀐 게 있는지 (v1.31) */
  fingerprint() {
    return require('./backup.cjs').fingerprint(this.db);
  }

  integrity() {
    return this.db.prepare('PRAGMA integrity_check').get()?.integrity_check ?? 'unknown';
  }

  close() {
    try {
      this.db.close();
    } catch {
      /* 무시 */
    }
  }
}

module.exports = { Library, SCHEMA_VERSION };
