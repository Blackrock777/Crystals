// Per-client rate limits for the API, to protect the server and any API key at a public demo.
//
// With trustProxy, the immediate ingress must append the trusted address at the right edge.
// An invalid or absent address falls back to the socket, like a direct connection.
import { isIP } from 'node:net';

export function createLimiter({ trustProxy = false, now = Date.now } = {}) {
  const windows = new Map();
  const clientIp = req => {
    const header = trustProxy ? String(req.headers?.['x-forwarded-for'] || '') : '';
    const forwarded = header.slice(header.lastIndexOf(',') + 1).trim();
    return isIP(forwarded) ? forwarded : req.socket?.remoteAddress || '';
  };
  // Fixed window: `limit` requests per `ms` for each (bucket, client) pair.
  function allowed(ip, bucket, limit, ms = 10 * 60_000) {
    const key = bucket + '|' + ip, t = now();
    const w = windows.get(key);
    if (!w || t - w.start > ms) { windows.set(key, { start: t, count: 1 }); return true; }
    return ++w.count <= limit;
  }
  return { allowed, clientIp };
}
