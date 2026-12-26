import { randomBytes, createHash } from 'node:crypto'
const script = `
local n = redis.call('INCR', KEYS[2])
if n == 1 then redis.call('EXPIRE', KEYS[2], 60) end
if n > 240 then return {'429', 'Too many requests'} end
local op, token, sig, sigtype = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
if op == 'create' then
    if redis.call('EXISTS', KEYS[1]) == 1 then return {'409', 'Code in use; try again'} end
    redis.call('HSET', KEYS[1], 'sender', token)
    redis.call('EXPIRE', KEYS[1], 600)
    return {'201', token}
end
if op == 'join' then
    local j = redis.call('INCR', KEYS[3])
    if j == 1 then redis.call('EXPIRE', KEYS[3], 60) end
    if j > 10 then return {'429', 'Too many join attempts'} end
    if redis.call('EXISTS', KEYS[1]) == 0 then return {'404', 'Room not found or expired'} end
    if redis.call('HEXISTS', KEYS[1], 'receiver') == 1 then return {'409', 'Room already has a receiver'} end
    redis.call('HSET', KEYS[1], 'receiver', token)
    return {'200', token}
end
if redis.call('EXISTS', KEYS[1]) == 0 then return {'404', 'Room not found or expired'} end
local role
if token ~= '' and token == redis.call('HGET', KEYS[1], 'sender') then role = 'sender'
elseif token ~= '' and token == redis.call('HGET', KEYS[1], 'receiver') then role = 'receiver'
else return {'403', 'Invalid room token'} end
if op == 'get' then
    local field = role == 'sender' and 'answer' or 'offer'
    return {'200', redis.call('HGET', KEYS[1], field) or ''}
end
if op == 'signal' then
    local expected = role == 'sender' and 'offer' or 'answer'
    if sigtype ~= expected then return {'400', 'Invalid signal'} end
    redis.call('HSET', KEYS[1], expected, sig)
    return {'200', 'ok'}
end
if op == 'delete' then redis.call('DEL', KEYS[1]); return {'200', 'ok'} end
return {'404', 'Not found'}
`
const reply = (res, status, data) => { res.setHeader('Cache-Control', 'no-store'); return res.status(status).json(data); };
export default async function handler(req, res) {
    try {
        const path = new URL(req.url, 'http://localhost').pathname;
        if (req.method === 'GET' && path === '/api/health') return reply(res, 200, { ok: true });
        const match = path.match(/^\/api\/rooms\/([0-9]{6})(?:\/(join|signal))?\/?$/);
        let op, code;
        if (req.method === 'POST' && path === '/api/rooms') op = 'create';
        else if (match && req.method === 'POST' && match[2] === 'join') op = 'join';
        else if (match && req.method === 'GET' && match[2] === 'signal') op = 'get';
        else if (match && req.method === 'POST' && match[2] === 'signal') op = 'signal';
        else if (match && req.method === 'DELETE' && !match[2]) op = 'delete';
        else return reply(res, 404, { error: 'Not found' });
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        if (JSON.stringify(body).length > 100000) return reply(res, 400, { error: 'Invalid request' });
        code = op === 'create' ? body.code : match[1];
        if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) return reply(res, 400, { error: 'Invalid code' });
        const signal = body.signal;
        if (op === 'signal' && (!signal || !['offer', 'answer'].includes(signal.type) || typeof signal.sdp !== 'string' || signal.sdp.length > 90000)) return reply(res, 400, { error: 'Invalid signal' });
        const token = op === 'create' || op === 'join' ? randomBytes(24).toString('hex') : String(req.headers['x-room-token'] || '');
        const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
        const ipHash = createHash('sha256').update(ip).digest('hex');
        const url = process.env.KV_REST_API_URL;
        const secret = process.env.KV_REST_API_TOKEN;
        if (!url || !secret) return reply(res, 503, { error: 'Signaling unavailable' });
        const command = ['EVAL', script, '3', 'room:' + code, 'rate:' + ipHash, 'join:' + ipHash];
        command.push(op, token, signal ? JSON.stringify(signal) : '', signal?.type || '');
        const headers = { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' };
        const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(command) });
        const result = await response.json();
        if (!response.ok || result.error || !Array.isArray(result.result)) return reply(res, 503, { error: 'Signaling unavailable' });
        const [statusText, value] = result.result;
        const status = Number(statusText);
        if (status >= 400) return reply(res, status, { error: value });
        if (op === 'create' || op === 'join') return reply(res, status, { token: value });
        if (op === 'get') return reply(res, status, { signal: value ? JSON.parse(value) : null });
        return reply(res, status, { ok: true });

    } catch { return reply(res, 500, { error: 'Signaling unavailable' }); }
}