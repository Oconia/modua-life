import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import { allowedTunnel, createReadOnlyProxy } from './readonly-network.mjs';

test('only the two exact HTTPS tunnel authorities are accepted', () => {
  for (const authority of ['life.modua.co.kr:443', 'media.modua.co.kr:443']) assert.equal(allowedTunnel(authority), true);
  for (const authority of ['life.modua.co.kr:80', 'life.modua.co.kr:444', 'life.modua.co.kr', 'life.modua.co.kr.evil.invalid:443', '127.0.0.1:443', 'evil.invalid:443', 'user@life.modua.co.kr:443']) assert.equal(allowedTunnel(authority), false);
});
test('loopback proxy rejects an outside tunnel and plain HTTP without dialing upstream', async () => {
  const proxy = await createReadOnlyProxy();
  try {
    const address = new URL(proxy.server);
    const connectStatus = await new Promise((resolve, reject) => {
      const req = http.request({ host: address.hostname, port: address.port, method: 'CONNECT', path: 'outside.invalid:443' });
      req.on('connect', (response, socket) => { socket.destroy(); resolve(response.statusCode); });
      req.on('error', reject); req.end();
    });
    assert.equal(connectStatus, 403);
    const plainStatus = await new Promise((resolve, reject) => {
      const req = http.get(proxy.server + '/', response => { response.resume(); resolve(response.statusCode); });
      req.on('error', reject);
    });
    assert.equal(plainStatus, 403);
    assert.deepEqual(proxy.snapshot(), { allowedTunnels: 0, deniedTunnels: 1, deniedPlainHttp: 1 });
  } finally { await proxy.close(); }
});
