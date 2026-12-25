import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { registerDownloadAccess } from '../server/download-access.js';

for (const key of ['', 'test-only']) {
  test(key ? 'download key protects both API paths and file delivery' : 'missing configuration locks downloads', async () => {
    const app = express();
    app.use(express.json());
    registerDownloadAccess(app, key);
    app.use((_req, res) => res.sendStatus(204));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const base = 'http://127.0.0.1:' + address.port + '/api/';
      const login = (value: string) => fetch(base + 'download-access', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: value }),
      });
      assert.equal((await fetch(base + 'health')).status, 204);
      assert.equal((await login('bad')).status, key ? 401 : 503);
      const response = await login(key);
      assert.equal(response.status, key ? 200 : 503);
      const header = response.headers.get('set-cookie') || '';
      if (key) {
        assert.match(header, /HttpOnly/);
        assert.match(header, /SameSite=Strict/);
        assert.ok(!header.includes(key));
      }
      const cookie = header.split(';')[0];
      for (const prefix of ['media', 'youtube']) {
        for (const suffix of ['', '/info', '/files/id']) {
          const url = base + prefix + suffix;
          const method = suffix === '/files/id' ? 'GET' : 'POST';
          assert.equal((await fetch(url, { method })).status, 401);
          assert.equal((await fetch(url, { method, headers: { cookie: cookie + 'a' } })).status, 401);
          assert.equal((await fetch(url, { method, headers: { cookie } })).status, key ? 204 : 401);
        }
      }
      const logout = await fetch(base + 'download-access', { method: 'DELETE' });
      assert.match(logout.headers.get('set-cookie') || '', /Expires=Thu, 01 Jan 1970/);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
}
