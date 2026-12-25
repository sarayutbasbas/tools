import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound, LockKeyhole, Settings, X } from 'lucide-react';
import { readApiJson } from './api-response';

const endpoint = '/api/download-access';

export function useDownloadAccess() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const initial = revision.current;
    fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(response => readApiJson<{ authorized: boolean }>(response))
      .then(data => { if (revision.current === initial) setAuthorized(data.authorized); })
      .catch(() => { if (!controller.signal.aborted && revision.current === initial) setAuthorized(false); });
    return () => controller.abort();
  }, []);

  function open() {
    setError('');
    dialog.current?.showModal();
  }

  async function update(key?: string) {
    revision.current++;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, key === undefined ? { method: 'DELETE' } : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
      });
      const data = await readApiJson<{ authorized: boolean }>(response);
      setAuthorized(data.authorized);
      dialog.current?.close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ตรวจสอบคีย์ไม่สำเร็จ');
    } finally { setBusy(false); }
  }

  const button = <button className="theme-toggle access-settings" onClick={open} aria-label="ตั้งค่าคีย์ดาวน์โหลด" title="ตั้งค่าคีย์ดาวน์โหลด">
    <Settings size={19} /><span>ตั้งค่า</span>{authorized && <Check size={15} aria-label="ยืนยันแล้ว" />}
  </button>;
  const modal = <dialog className="access-dialog" ref={dialog} aria-labelledby="access-title"
    onClose={event => event.currentTarget.querySelector('form')?.reset()}>
    <div className="access-heading"><h2 id="access-title">ตั้งค่าการดาวน์โหลด</h2>
      <button className="clear-button" aria-label="ปิด" onClick={() => dialog.current?.close()}><X size={18} /></button>
    </div>
    {authorized ? <>
      <p>ยืนยันคีย์แล้ว เบราว์เซอร์นี้ดาวน์โหลดวิดีโอและเพลงได้</p>
      <button className="replace-button" disabled={busy} onClick={() => void update()}>ล้างสิทธิ์ในเบราว์เซอร์นี้</button>
    </> : <form onSubmit={event => {
      event.preventDefault();
      void update(String(new FormData(event.currentTarget).get('key') || ''));
    }}>
      <label htmlFor="download-key">คีย์ดาวน์โหลด</label>
      <div className="url-input"><KeyRound size={18} /><input id="download-key" name="key" type="password"
        autoComplete="off" required maxLength={256} placeholder="ใส่คีย์ที่ได้รับอนุญาต" /></div>
      <p>จำสิทธิ์ในเบราว์เซอร์นี้ 30 วัน</p>
      <button className="primary-button" disabled={busy}>{busy ? 'กำลังตรวจสอบ…' : 'ยืนยันคีย์'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </dialog>;
  const locked = <section className="tool-panel access-locked">
    <LockKeyhole size={34} /><h1>ปลดล็อกการดาวน์โหลด</h1>
    <p>ใส่คีย์ในตั้งค่าก่อนดาวน์โหลดวิดีโอหรือเพลง</p>
    <button className="primary-button" disabled={authorized === null} onClick={open}>
      <KeyRound size={18} />{authorized === null ? 'กำลังตรวจสอบสิทธิ์…' : 'ตั้งค่าคีย์ดาวน์โหลด'}
    </button>
  </section>;
  return { authorized, button, modal, locked, expire: () => setAuthorized(false) };
}
