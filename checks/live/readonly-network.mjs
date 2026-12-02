import http from 'node:http';
import net from 'node:net';

// HTTPS stays end-to-end: this proxy only tunnels TLS bytes and never records them.
export function allowedTunnel(authority) {
  return /^(?:life\.modua\.co\.kr|media\.modua\.co\.kr):443$/i.test(authority);
}
export async function createReadOnlyProxy() {
  const sockets = new Set();
  const counts = { allowedTunnels: 0, deniedTunnels: 0, deniedPlainHttp: 0 };
  const server = http.createServer((_request, response) => {
    counts.deniedPlainHttp++;
    response.writeHead(403, { Connection: 'close' });
    response.end();
  });
  const track = socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); return socket; };
  server.on('connection', track);
  server.on('connect', (request, client, head) => {
    if (!allowedTunnel(request.url)) {
      counts.deniedTunnels++;
      client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const host = request.url.slice(0, -4).toLowerCase();
    const upstream = track(net.connect({ host, port: 443 }));
    upstream.setTimeout(30000, () => upstream.destroy());
    upstream.once('connect', () => {
      counts.allowedTunnels++;
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(client); client.pipe(upstream);
    });
    upstream.on('error', () => client.destroy());
    client.on('error', () => upstream.destroy());
    client.on('close', () => upstream.destroy());
    upstream.on('close', () => client.destroy());
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    server: 'http://127.0.0.1:' + server.address().port,
    snapshot: () => ({ ...counts }),
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}
