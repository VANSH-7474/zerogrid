const http = require('node:http');
const { randomBytes } = require('node:crypto');
const rooms = new Map();
const TTL = 600000;
const token = () => randomBytes(24).toString('hex');
const reply = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data))
};
const fail = (res, status, error) => reply(res, status, { error });
setInterval(() => { for (const [code, room] of rooms) if (Date.now() - room.created > TTL) rooms.delete(code) }, 30000).unref();
async function body(req) {
    let data = '';
    for await (const chunk of req) {
        data += chunk;
        if (data.length > 100000) throw Error('too large')
    } return data ? JSON.parse(data) : {}
}
async function signal(req, res) {
    try {
        const path = new URL(req.url, 'http://localhost').pathname;
        if (req.method === 'GET' && path === '/api/health') return reply(res, 200, { ok: true });
        if (req.method === 'POST' && path === '/api/rooms') {
            const { code } = await body(req);
            if (!/^[0-9]{6}$/.test(code)) return fail(res, 400, 'Invalid code');
            if (rooms.has(code)) return fail(res, 409, 'Code in use; try again');
            const sender = token();
            rooms.set(code, { sender, receiver: null, offer: null, answer: null, created: Date.now() });
            return reply(res, 201, { token: sender })
        } const match = path.match(/^\/api\/rooms\/([0-9]{6})(?:\/(join|signal))?$/);
        if (!match) return fail(res, 404, 'Not found');
        const [, code, action] = match;
        const room = rooms.get(code);
        if (!room || Date.now() - room.created > TTL) {
            rooms.delete(code);
            return fail(res, 404, 'Room not found or expired')
        } if (req.method === 'POST' && action === 'join') {
            if (room.receiver) return fail(res, 409, 'Room already has a receiver');
            room.receiver = token();
            return reply(res, 200, { token: room.receiver })
        } const auth = req.headers['x-room-token'];
        const role = auth === room.sender ? 'sender' : auth && auth === room.receiver ? 'receiver' : null;
        if (!role) return fail(res, 403, 'Invalid room token');
        if (req.method === 'GET' && action === 'signal') return reply(res, 200, { signal: role === 'sender' ? room.answer : room.offer });
        if (req.method === 'POST' && action === 'signal') {
            const { signal } = await body(req);
            const expected = role === 'sender' ? 'offer' : 'answer';
            if (!signal || signal.type !== expected || typeof signal.sdp !== 'string' || signal.sdp.length > 90000) return fail(res, 400, 'Invalid signal');
            room[expected] = signal;
            return reply(res, 200, { ok: true })
        }
        if (req.method === 'DELETE' && !action) {
            rooms.delete(code);
            return reply(res, 200, { ok: true })
        } return fail(res, 404, 'Not found')
    } catch (error) { return fail(res, 400, 'Invalid request') }
}
signal.rooms = rooms
module.exports = signal
if (require.main === module) http.createServer(signal).listen(3001, '127.0.0.1', () => console.log('ZeroGrid signaling on http://127.0.0.1:3001'));