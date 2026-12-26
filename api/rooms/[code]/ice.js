import { createHash, randomBytes } from 'node:crypto';
const claim = `
local sender = redis.call('HGET', KEYS[1], 'sender')
local receiver = redis.call('HGET', KEYS[1], 'receiver')
if not sender then return {'404', 'Room not found or expired'} end
if ARGV[1] == '' or (ARGV[1] ~= sender and ARGV[1] ~= receiver) then return {'403', 'Invalid room token'} end
local ice = redis.call('HGET', KEYS[1], 'ice')
if ice then return {'200', ice} end
if ARGV[1] ~= sender then return {'503', 'Relay is not ready'} end
if not redis.call('SET', KEYS[2], ARGV[2], 'NX', 'EX', 30) then return {'503', 'Relay is initializing'} end
local n = redis.call('INCR', KEYS[3])
if n == 1 then redis.call('EXPIRE', KEYS[3], 3600) end
local g = redis.call('INCR', KEYS[4])
if g == 1 then redis.call('EXPIRE', KEYS[4], 3600) end
if n > 10 or g > 100 then redis.call('DEL', KEYS[2]); return {'429', 'Relay rate limit reached'} end
return {'202', 'create'}
`;
const save = `
if redis.call('HGET', KEYS[1], 'sender') ~= ARGV[1] or redis.call('GET', KEYS[2]) ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[1], 'ice', ARGV[3]); redis.call('DEL', KEYS[2]); return 1
`;
const reply = (res, status, data) => { res.setHeader('Cache-Control', 'no-store'); return res.status(status).json(data); };
async function redis(command) {
  const response = await fetch(process.env.KV_REST_API_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(command), signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!response.ok || data.error) throw new Error('Redis unavailable');
  return data.result;
}
export default async function handler(req, res) {
  try {
    const match = new URL(req.url, 'http://localhost').pathname.match(/^\/api\/rooms\/([0-9]{6})\/ice\/?$/);
    if (req.method !== 'POST' || !match) return reply(res, 404, { error: 'Not found' });
    const domain = process.env.METERED_DOMAIN || '';
    const secret = process.env.METERED_SECRET_KEY || '';
    if (!/^[a-z0-9-]+\.metered\.live$/i.test(domain) || !secret || !process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return reply(res, 503, { error: 'Relay unavailable' });
    const token = String(req.headers['x-room-token'] || '');
    if (!/^[a-f0-9]{48}$/i.test(token)) return reply(res, 403, { error: 'Invalid room token' });
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    const ipHash = createHash('sha256').update(ip).digest('hex');
    const room = 'room:' + match[1], lock = room + ':ice-lock', nonce = randomBytes(16).toString('hex');
    const result = await redis(['EVAL', claim, '4', room, lock, 'rate:ice:' + ipHash, 'rate:ice:global', token, nonce]);
    if (!Array.isArray(result)) throw new Error('Redis unavailable');
    const status = Number(result[0]), value = result[1];
    if (status === 200) { const cached = JSON.parse(value); return reply(res, 200, { iceServers: cached.iceServers, waitMs: Math.max(0, cached.readyAt - Date.now()) }); }
    if (status !== 202) return reply(res, status, { error: value});
      const base = 'https://' + domain + '/api/v1/turn/';
    const createUrl = base + 'credential?secretKey=' + encodeURIComponent(secret);
    const created = await fetch(createUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiryInSeconds: 14400, label: 'zerogrid-room' }), signal: AbortSignal.timeout(10000) });
    const credential = await created.json();
    if (!created.ok || typeof credential.apiKey !== 'string') throw new Error('Relay unavailable');
    const listed = await fetch(base + 'credentials?apiKey=' + encodeURIComponent(credential.apiKey), { signal: AbortSignal.timeout(10000) });
    const raw = await listed.json();
    if (!listed.ok || !Array.isArray(raw)) throw new Error('Relay unavailable');
    const iceServers = raw.map(({ urls, username, credential }) => ({ urls, ...(username ? { username } : {}), ...(credential ? { credential } : {}) }));
    if (!iceServers.some(s => (Array.isArray(s.urls) ? s.urls : [s.urls]).some(u => typeof u === 'string' && /^turns?:/.test(u)))) throw new Error('Relay unavailable');
    const ice = { iceServers, readyAt: Date.now() + 130000 };
    const saved = await redis(['EVAL', save, '2', room, lock, token, nonce, JSON.stringify(ice)]);
    if (Number(saved) !== 1) return reply(res, 409, { error: 'Room expired while preparing relay' });
    return reply(res, 200, { iceServers, waitMs: 130000 });
  } catch { return reply(res, 503, { error: 'Relay unavailable; try again' }); }
}

