import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Express, Request } from 'express';

const lifetime = 30 * 24 * 60 * 60 * 1000;
const cookie = 'toolbox_download';
const digest = (value: string) => createHash('sha256').update(value).digest();

export function registerDownloadAccess(app: Express, configuredKey: string) {
  const key = configuredKey.trim();
  const sign = (expiry: string) => createHmac('sha256', key).update('download:' + expiry).digest('hex');
  function allowed(req: Request) {
    const token = req.headers.cookie?.split(/;\s*/).find(value => value.startsWith(cookie + '='))?.slice(cookie.length + 1);
    const match = token?.match(/^(\d{13})\.([0-9a-f]{64})$/);
    return !!key && !!match && Number(match[1]) > Date.now() &&
      timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1])));
  }
  const options = { path: '/api', httpOnly: true, sameSite: 'strict' as const,
    secure: !!process.env.RAILWAY_ENVIRONMENT_ID };
  app.get('/api/download-access', (req, res) => {
    res.json({ authorized: allowed(req) });
  });
  app.post('/api/download-access', (req, res) => {
    if (!key) return res.status(503).json({ error: 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าคีย์' });
    const input = req.body?.key;
    if (typeof input !== 'string' || !timingSafeEqual(digest(input.trim()), digest(key))) {
      return res.status(401).json({ error: 'คีย์ไม่ถูกต้อง กรุณาตรวจสอบแล้วลองอีกครั้ง' });
    }
    const expiry = String(Date.now() + lifetime);
    res.cookie(cookie, expiry + '.' + sign(expiry), { ...options, maxAge: lifetime });
    res.json({ authorized: true });
  });
  app.delete('/api/download-access', (_req, res) => {
    res.clearCookie(cookie, options).json({ authorized: false });
  });
  app.use(['/api/media', '/api/youtube'], (req, res, next) => {
    if (!allowed(req)) return res.status(401).json({ error: 'กรุณาใส่คีย์ในตั้งค่าก่อนดาวน์โหลด' });
    next();
  });
}
