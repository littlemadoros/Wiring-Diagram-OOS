/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 렌더러(React)에 노출할 최소한의 API. Node/파일시스템은 직접 노출하지 않습니다.
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('wiringApi', {
  getInitialFile: () => ipcRenderer.invoke('get-initial-file'),
  openDiagram: () => ipcRenderer.invoke('open-diagram'),
  openText: (title, filters) => ipcRenderer.invoke('open-text', title, filters),
  openBinary: (title, filters) => ipcRenderer.invoke('open-binary', title, filters),
  saveDiagram: (path, content, suggestedName) => ipcRenderer.invoke('save-diagram', path, content, suggestedName),
  saveExport: (name, data, encoding, filters) => ipcRenderer.invoke('save-export', name, data, encoding, filters),
  exportPdf: (html, suggestedName, paper, footer) => ipcRenderer.invoke('export-pdf', html, suggestedName, paper, footer),
  readLibrary: () => ipcRenderer.invoke('library-read'),
  writeLibrary: (content) => ipcRenderer.invoke('library-write', content),
  backupLibrary: (suffix) => ipcRenderer.invoke('library-backup', suffix),
  nativeEdit: (cmd) => ipcRenderer.send('native-edit', cmd),
  confirmDiscard: () => ipcRenderer.invoke('confirm-discard'),
  setDirty: (dirty) => ipcRenderer.send('set-dirty', dirty),
  closeWindow: () => ipcRenderer.send('close-window'),
  onMenu: (cb) => subscribe('menu', cb),
  onOpenFile: (cb) => subscribe('open-file', cb),
  readRecoverySync: () => ipcRenderer.sendSync('recovery-read'),
  readConnectors: () => ipcRenderer.invoke('connectors-read'),
  writeConnectors: (content) => ipcRenderer.invoke('connectors-write', content),
  readSettings: () => ipcRenderer.invoke('settings-read'),
  writeSettings: (content) => ipcRenderer.invoke('settings-write', content),
  setTheme: (theme) => ipcRenderer.invoke('set-theme', theme),
  setLanguage: (lang) => ipcRenderer.invoke('set-language', lang),
  reloadWindow: () => ipcRenderer.invoke('reload-window'),
  appInfo: () => ipcRenderer.invoke('app-info'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  readSpecs: () => ipcRenderer.invoke('specs-read'),
  writeSpecs: (content) => ipcRenderer.invoke('specs-write', content),
  library: {
    list: () => ipcRenderer.invoke('lib-list'),
    versions: (id) => ipcRenderer.invoke('lib-versions', id),
    get: (id, ver) => ipcRenderer.invoke('lib-get', id, ver),
    save: (content, opts) => ipcRenderer.invoke('lib-save', content, opts),
    setComment: (id, ver, text) => ipcRenderer.invoke('lib-comment', id, ver, text),
    remove: (id) => ipcRenderer.invoke('lib-remove', id),
    trash: () => ipcRenderer.invoke('lib-trash'),
    restore: (id) => ipcRenderer.invoke('lib-restore', id),
    purge: (id) => ipcRenderer.invoke('lib-purge', id),
    stats: () => ipcRenderer.invoke('lib-stats'),
    setAuthor: (name) => ipcRenderer.invoke('lib-set-author', name),
    findByPath: (p) => ipcRenderer.invoke('lib-find-path', p),
    backup: () => ipcRenderer.invoke('lib-backup'),
    projects: () => ipcRenderer.invoke('lib-projects'),
    project: (id) => ipcRenderer.invoke('lib-project', id),
    saveProject: (p) => ipcRenderer.invoke('lib-save-project', p),
    deleteProject: (id) => ipcRenderer.invoke('lib-delete-project', id),
    setDrawingStatus: (id, status) => ipcRenderer.invoke('lib-drawing-status', id, status),
    projectCables: (projectId, exceptId) => ipcRenderer.invoke('lib-project-cables', projectId, exceptId),
    assignProject: (ids, ref) => ipcRenderer.invoke('lib-assign-project', ids, ref),
  },
  writeRecovery: (content) => ipcRenderer.invoke('recovery-write', content),
  // 사용 설명서 창 (v1.32). page = '07-vault.html#백업' 처럼
  openManual: (page) => ipcRenderer.invoke('open-manual', page),
  // 보관함 자동 백업 (v1.31). override = 아직 저장 안 된 화면의 설정값 {enabled, folder, keep, everyHours}
  backup: {
    status: (override) => ipcRenderer.invoke('backup-status', override),
    now: (override) => ipcRenderer.invoke('backup-now', override),
    pickFolder: (current) => ipcRenderer.invoke('backup-pick-folder', current),
    openFolder: (override) => ipcRenderer.invoke('backup-open-folder', override),
    restore: (override) => ipcRenderer.invoke('backup-restore', override),
    onFailed: (cb) => subscribe('backup-failed', cb),
  },
});
