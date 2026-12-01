/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 내 장비 템플릿·장비 규격 라이브러리 다루기
 */
import { useMemo } from 'react';
import type { SaveOptions } from '../components/EquipmentDialog';
import { openJsonFile, saveJson } from '../lib/fileio';
import { mergeTemplates, parseTemplateFile, saveUserTemplates, templatesToFile } from '../lib/library';
import { fillCodes, findSpec, mergeSpecs, prune, saveSpecs, specDataOf, specFromNode, specIdOfKey, specStatus, specToTemplate } from '../lib/specs';
import { instantiate, USER_CATEGORY, type DeviceTemplate } from '../templates';
import type { DeviceNode as DeviceNodeT, DeviceSpec } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export type LibraryOpsCtx = Pick<EditorState, 'nodes' | 'setNodes' | 'setEdges' | 'docSpecs' | 'currentPage' | 'view' | 'setDialog' | 'canvasRef' | 'libSpecs' | 'setLibSpecs' | 'specPool' | 'specLatest' | 'userTemplates' | 'setUserTemplates' | 'newDevicePatch' | 'screenToFlowPosition' | 'notify'>;

export function useLibraryOps(c: LibraryOpsCtx) {
  const { nodes, setNodes, setEdges, docSpecs, currentPage, view, setDialog, canvasRef, libSpecs, setLibSpecs, specPool, specLatest, userTemplates, setUserTemplates, newDevicePatch, screenToFlowPosition, notify } = c;
  /** 기본 장비(또는 라이브러리 기종)를 복사해 장비 라이브러리에 새 기종으로 */
  const copyToUser = (t: DeviceTemplate) => {
    const tmp = instantiate(t, 'tmp', 0, 0);
    delete tmp.data.spec;
    const base = t.label ?? tmp.data.name;
    let title = base;
    const titles = new Set([...specLatest.values()].map((x) => x.title));
    while (titles.has(title)) title = tr('{0} (복사)', { 0: title });
    const spec = specFromNode(tmp, { title });
    updateLibSpecs([...libSpecs, spec]);
    notify(tr('\'{0}\'을(를) 장비 라이브러리에 복사했습니다. "고치기"로 이름·포트를 바꿀 수 있습니다', { 0: title }));
  };

  // ── 장비 규격 ──────────────────────────────
  const updateLibSpecs = async (next: DeviceSpec[], delay = 0) => {
    const list = fillCodes(prune(next));
    setLibSpecs(list);
    try {
      await saveSpecs(list, delay);
    } catch (err) {
      alert(tr('규격 저장 실패: {0}', { 0: (err as Error).message }));
    }
  };
  /** 장비의 기종 공통 항목을 새 규격(v1)으로 등록하고 연결 */
  const registerSpec = (id: string, m: { title: string; maker: string }) => {
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    const spec = specFromNode(node, { title: m.title, maker: m.maker });
    updateLibSpecs([...libSpecs, spec]);
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, spec: { id: spec.id, ver: 1 } } } : n)));
    notify(tr('\'{0}\'을(를) 장비 라이브러리에 등록했습니다 (v1). 팔레트 "{1}" 묶음에서 같은 기종을 놓을 수 있습니다', { 0: spec.title, 1: spec.data.category || tr('내 장비') }));
  };
  /** 이 장비의 지금 내용으로 규격 새 버전 */
  const publishSpec = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    const link = node?.data.spec;
    if (!node || !link) return;
    const base = specLatest.get(link.id) ?? findSpec(specPool, link.id, link.ver);
    const ver = Math.max(link.ver, base?.ver ?? 0) + 1;
    const spec = specFromNode(node, { id: link.id, ver, title: base?.title, maker: base?.maker, note: base?.note });
    spec.name = base?.name ?? spec.name;
    const others = nodes.filter((n) => n.id !== id && n.data.spec?.id === link.id).length;
    if (!confirm(tr('\'{0}\' 규격을 v{1}로 갱신할까요?\n이 장비의 모델·포트·핀맵·전원·접지·랙 높이·사진이 새 규격이 됩니다.{2}', { 0: spec.title, 1: ver, 2: others ? tr('\n이 도면의 같은 규격 장비 {0}대는 \'갱신 가능\'으로 표시되고, 미리 보고 적용할 수 있습니다.', { 0: others }) : '' }))) return;
    // 도면에만 있던 옛 버전도 라이브러리에 같이 넣어 둠 (다른 장비가 가리킴)
    updateLibSpecs(mergeSpecs([...libSpecs, spec], docSpecs.filter((x) => x.id === link.id)).list);
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, spec: { id: link.id, ver } } } : n)));
    notify(tr('규격 \'{0}\'을 v{1}로 갱신했습니다', { 0: spec.title, 1: ver }));
  };
  const unlinkSpec = (id: string) =>
    setNodes((ns) =>
      ns.map((n) => {
        if (n.id !== id) return n;
        const { spec: _drop, ...rest } = n.data;
        return { ...n, data: rest as DeviceNodeT['data'] };
      }),
    );
  /** 갱신 창: ids = 처음 선택, 후보 = 같은 규격 장비(또는 갱신 가능한 모든 장비) */
  const openSpecApply = (specIds: string[] | null, focus?: string) => {
    const cand = nodes.filter((n) => n.data.spec && (specIds ? specIds.includes(n.data.spec.id) : specStatus(n, specLatest) === 'outdated'));
    const pick = focus ? [focus] : cand.filter((n) => specStatus(n, specLatest) === 'outdated' || n.data.spec?.overrides?.length).map((n) => n.id);
    setDialog({ kind: 'specApply', initial: pick, candidates: cand.map((n) => n.id) });
  };

  const updateUserTemplates = async (next: DeviceTemplate[]) => {
    setUserTemplates(next);
    try {
      await saveUserTemplates(next);
    } catch (err) {
      alert(tr('템플릿 저장 실패: {0}', { 0: (err as Error).message }));
    }
  };

  /** 도면의 장비 → 장비 라이브러리 (규격이 있으면 새 버전, 없으면 새 기종) */
  const saveAsTemplate = (node: DeviceNodeT) => {
    if (node.data.spec) return publishSpec(node.id);
    registerSpec(node.id, { title: [node.data.name, node.data.model].filter(Boolean).join(' '), maker: '' });
  };

  // ── 장비 등록·고치기 (장비 라이브러리 규격으로) ──
  const saveEquipment = (t: DeviceTemplate, o: SaveOptions) => {
    const tmp = instantiate(t, 'tmp', 0, 0);
    delete tmp.data.spec;
    const sigOf = (name: string, model: string) => `${name.trim()}|${model.trim()}`;
    // 고치기면 그 기종, 새 등록인데 같은 이름·모델이 있으면 (창에서 확인 후) 그 기종의 새 버전
    const editId = specIdOfKey(t.key);
    const same = editId ? undefined : [...specLatest.values()].find((x) => sigOf(x.name || x.title, x.data.model ?? '') === sigOf(t.defaults.name, t.defaults.model));
    const base = editId ? specLatest.get(editId) : same;
    const title = [t.defaults.name, t.defaults.model].filter(Boolean).join(' ');
    let saved: DeviceSpec;
    let msg: string;
    if (base) {
      const changed = JSON.stringify(specDataOf(tmp.data)) !== JSON.stringify(base.data);
      const maker = o.maker.trim() || base.maker;
      if (changed) {
        saved = { ...specFromNode(tmp, { id: base.id, ver: base.ver + 1, title: base.title, maker, note: base.note }), name: t.defaults.name, ...(base.info ? { info: base.info } : {}) };
        updateLibSpecs(mergeSpecs([...libSpecs.map((x) => (x.id === base.id ? { ...x, name: t.defaults.name, ...(maker ? { maker } : {}) } : x)), saved], docSpecs.filter((x) => x.id === base.id)).list);
        msg = tr('\'{0}\'을(를) v{1}로 고쳤습니다', { 0: base.title, 1: saved.ver });
      } else {
        // 이름·제조사만: 버전은 그대로
        updateLibSpecs(libSpecs.map((x) => (x.id === base.id ? { ...x, name: t.defaults.name, ...(maker ? { maker } : {}) } : x)));
        saved = { ...base, name: t.defaults.name };
        msg = tr('\'{0}\' 정보를 고쳤습니다', { 0: base.title });
      }
    } else {
      saved = specFromNode(tmp, { title, maker: o.maker.trim() || undefined });
      updateLibSpecs([...libSpecs, saved]);
      msg = tr('\'{0}\'을(를) 장비 라이브러리에 등록했습니다', { 0: title });
    }
    const msgs = [msg];
    if (o.place && view === 'diagram') {
      const box = canvasRef.current?.getBoundingClientRect();
      const c = box ? screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 0, y: 0 };
      const node = { ...instantiate(specToTemplate(saved), `n-${Date.now().toString(36)}`, Math.round((c.x - 90) / 10) * 10, Math.round((c.y - 40) / 10) * 10, { ...newDevicePatch(), pageId: currentPage }), selected: true };
      setNodes((ns) => [...ns.map((n) => (n.selected ? { ...n, selected: false } : n)), node]);
      setEdges((es) => es.map((x) => (x.selected ? { ...x, selected: false } : x)));
      msgs.push(tr('도면에 놓음'));
    }
    setDialog(null);
    notify(msgs.join(' · '));
  };
  const equipmentCategories = useMemo(() => [...new Set([...userTemplates.map((t) => t.defaults.category), ...[...specLatest.values()].map((x) => x.data.category ?? ''), ...nodes.map((n) => n.data.category)].filter((c) => c && c !== USER_CATEGORY))], [userTemplates, specLatest, nodes]);

  const deleteUserTemplate = (key: string) => {
    const id = specIdOfKey(key);
    if (id) {
      const x = specLatest.get(id);
      const used = nodes.filter((n) => n.data.spec?.id === id).length;
      if (x && confirm(tr('\'{0}\'을(를) 장비 라이브러리에서 지울까요?{1}\n단종된 기종이면 지우지 말고 라이브러리 창에서 "단종"으로 바꾸는 편이 낫습니다.', { 0: x.title, 1: used ? tr('\n이 도면의 장비 {0}대는 도면에 든 규격 사본으로 계속 연결됩니다.', { 0: used }) : tr('\n(이미 배치한 장비는 그대로 남습니다)') }))) {
        updateLibSpecs(libSpecs.filter((s) => s.id !== id));
      }
      return;
    }
    const t = userTemplates.find((x) => x.key === key);
    if (t && confirm(tr('\'{0}\' 템플릿을 삭제할까요?\n(이미 배치한 장비는 그대로 남습니다)', { 0: t.defaults.name }))) {
      updateUserTemplates(userTemplates.filter((x) => x.key !== key));
    }
  };

  const importTemplates = async () => {
    const f = await openJsonFile(tr('장비 템플릿 가져오기'));
    if (!f) return;
    try {
      const incoming = parseTemplateFile(f.content);
      updateUserTemplates(mergeTemplates(userTemplates, incoming));
      notify(tr('장비 템플릿 {0}개를 가져왔습니다', { 0: incoming.length }));
    } catch (err) {
      alert(tr('가져오기 실패: {0}', { 0: (err as Error).message }));
    }
  };

  const exportTemplates = async () => {
    if (userTemplates.length === 0) return notify(tr('내보낼 내 장비 템플릿이 없습니다'));
    const saved = await saveJson(tr('장비템플릿.json'), templatesToFile(userTemplates));
    if (saved) notify(tr('장비 템플릿 {0}개를 내보냈습니다', { 0: userTemplates.length }));
  };
  return { copyToUser, updateLibSpecs, registerSpec, publishSpec, unlinkSpec, openSpecApply, updateUserTemplates, saveAsTemplate, saveEquipment, equipmentCategories, deleteUserTemplate, importTemplates, exportTemplates };
}
