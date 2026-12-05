/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 환경설정 → 백업 (v1.31, 데스크톱)
 * 보관함 자동 백업 켜기·폴더·남길 개수·간격, 지금 백업, 백업에서 되살리기
 */
import { useCallback, useEffect, useState } from 'react';
import { desktop, type AutoBackupConfig, type BackupStatus } from '../lib/fileio';
import { BACKUP_HOURS } from '../lib/settings';
import { locale, tr } from '../i18n';

interface Props {
  config: AutoBackupConfig;
  onChange: (cfg: AutoBackupConfig) => void;
  /** 백업에서 되살리기 (저장 안 한 도면 확인 → 되살리기 → 화면 다시 불러오기는 App 이) */
  onRestore: () => void;
}

const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString(locale()) : '');
/** YYYYMMDD-HHMMSS → 이 PC 표기 */
const fmtStamp = (s: string) => {
  const m = s.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).toLocaleString(locale()) : s;
};

export default function BackupPanel({ config: c, onChange, onRestore }: Props) {
  const api = desktop?.backup;
  const [st, setSt] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = useCallback(() => {
    api?.status(c).then(setSt).catch(() => {});
  }, [api, c]);
  useEffect(refresh, [refresh]);
  if (!api) return <p className="muted">{tr('자동 백업은 데스크톱 프로그램에서 사용할 수 있습니다.')}</p>;

  const set = (patch: Partial<AutoBackupConfig>) => onChange({ ...c, ...patch });
  const pick = async () => {
    const p = await api.pickFolder(c.folder || st?.folder);
    if (p) set({ folder: p });
  };
  const now = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.now(c);
      setSt(r);
      setMsg({ ok: true, text: tr('백업했습니다: {0}', { 0: r.file.split(/[\\/]/).pop() ?? r.file }) });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') });
      refresh();
    } finally {
      setBusy(false);
    }
  };
  const total = st?.files.reduce((n, f) => n + f.size, 0) ?? 0;
  const isDefault = !c.folder;

  return (
    <div className="settings__general backup">
      <section>
        <h3>{tr('보관함 자동 백업')}</h3>
        <label className="check">
          <input type="checkbox" checked={c.enabled} onChange={(e) => set({ enabled: e.target.checked })} />{' '}
          <span>
            {tr('자동 백업 켜기')}
            <br />
            <small>{tr('도면 보관함이 바뀌었을 때만 백업합니다: 프로그램을 켠 뒤, 실행 중 정한 간격마다, 끌 때.')}</small>
          </span>
        </label>
        <label className="field">
          <span>{tr('실행 중 백업 간격')}</span>
          <select value={c.everyHours} onChange={(e) => set({ everyHours: Number(e.target.value) })} disabled={!c.enabled}>
            {BACKUP_HOURS.map((h) => (
              <option key={h} value={h}>{h === 0 ? tr('켤 때·끌 때만') : tr('{0}시간마다', { 0: h })}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{tr('남길 자동 백업 수')}</span>
          <input type="number" min={1} max={100} value={c.keep} onChange={(e) => set({ keep: Math.min(100, Math.max(1, Math.round(Number(e.target.value) || 1))) })} disabled={!c.enabled} />
        </label>
        <p className="hint hint--after">{tr('오래된 자동 백업부터 지웁니다. 직접 만든 백업과 되살리기 전에 남긴 파일은 지우지 않습니다.')}</p>
      </section>

      <section>
        <h3>{tr('백업 폴더')}</h3>
        <code className="settings__path" data-testid="backup-folder">{st?.folder ?? '…'}</code>
        <div className="backup__acts">
          <button className="btn btn--sm" onClick={pick}>{tr('폴더 바꾸기…')}</button>
          {!isDefault && <button className="btn btn--sm btn--ghost" onClick={() => set({ folder: '' })}>{tr('기본 폴더로')}</button>}
          <button className="btn btn--sm btn--ghost" onClick={() => api.openFolder(c)}>{tr('폴더 열기')}</button>
        </div>
        {isDefault && <p className="hint hint--after backup__warn">{tr('기본 폴더는 이 PC 안에 있어 PC가 고장 나면 함께 잃습니다. USB나 NAS(공유 폴더)를 고르면 더 안전합니다.')}</p>}
      </section>

      <section>
        <h3>{tr('상태')}</h3>
        <p className="backup__state" data-testid="backup-last">
          {st?.lastAt ? tr('마지막 백업: {0}', { 0: fmtTime(st.lastAt) }) : tr('아직 자동 백업이 없습니다.')}
        </p>
        {st?.lastError && !msg && (!st.lastAt || (st.lastErrorAt ?? '') > st.lastAt) && (
          <p className="backup__error" role="alert">{tr('마지막 실패: {0} — {1}', { 0: fmtTime(st.lastErrorAt), 1: st.lastError })}</p>
        )}
        <p className="muted">
          {st ? (st.files.length ? tr('이 폴더의 자동 백업 {0}개 · {1}', { 0: st.files.length, 1: fmtSize(total) }) : tr('이 폴더에 자동 백업이 없습니다.')) : ''}
        </p>
        {!!st?.files.length && (
          <ul className="backup__list">
            {st.files.slice(0, 5).map((f) => (
              <li key={f.name}>
                <span>{fmtStamp(f.stamp)}</span>
                <span className="muted">{fmtSize(f.size)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="backup__acts">
          <button className="btn btn--sm btn--primary" disabled={busy} onClick={now}>{busy ? tr('백업 중…') : tr('지금 백업')}</button>
          <button className="btn btn--sm" onClick={onRestore}>{tr('백업에서 되살리기…')}</button>
        </div>
        {msg && <p className={msg.ok ? 'backup__ok' : 'backup__error'} role="status">{msg.text}</p>}
        <p className="hint hint--after">{tr('백업 파일(.db) 하나에 도면 보관함 전체(모든 버전)와 장비 라이브러리·커넥터·환경설정이 들어 있습니다.')}</p>
      </section>
    </div>
  );
}
