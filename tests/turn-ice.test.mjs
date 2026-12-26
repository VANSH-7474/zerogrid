import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/rooms/[code]/ice.js'
Object.assign(process.env, { METERED_DOMAIN: 'test.metered.live', METERED_SECRET_KEY: 'fixture', KV_REST_API_URL: 'https://redis.invalid', KV_REST_API_TOKEN: 'fixture' })
const token = 'a'.repeat(48)
const response = value => ({ ok: true, json: async () => value })
async function call(roomToken) {
  const res = { setHeader() {}, status(code) { this.code = code; return this }, json(body) { this.body = body; return this } }
  await handler({ url: '/api/rooms/123456/ice', method: 'POST', headers: { 'x-room-token': roomToken } }, res)
  return res
}
test('rejects malformed token before fetch', async () => {
  globalThis.fetch = () => { throw new Error('unexpected fetch') }
  assert.equal((await call('bad')).code, 403)
})
test('returns cached relay with remaining wait', async () => {
  const iceServers = [{ urls: 'turn:relay.example:3478', username: 'u', credential: 'p' }]
  globalThis.fetch = async () => response({ result: ['200', JSON.stringify({ iceServers, readyAt: Date.now() + 5000 })] })
  const res = await call(token)
  assert.equal(res.code, 200)
  assert.deepEqual(res.body.iceServers, iceServers)
  assert.ok(res.body.waitMs > 0 && res.body.waitMs <= 5000)
})
test('creates relay and returns temporary TURN details', async () => {
  const calls = []
  const answers = [{ result: ['202', 'create'] }, { apiKey: 'credential-fixture' }, [{ urls: 'turn:relay.example:3478', username: 'u', credential: 'p' }], { result: 1 }]
  globalThis.fetch = async (url, opts) => { calls.push({ url, opts }); return response(answers[calls.length - 1]) }
  const res = await call(token)
  assert.equal(res.code, 200)
  assert.equal(res.body.waitMs, 130000)
  assert.equal(res.body.iceServers[0].urls, 'turn:relay.example:3478')
  assert.equal(calls.length, 4)
  assert.equal(JSON.parse(calls[1].opts.body).expiryInSeconds, 14400)
  assert.equal(JSON.stringify(res.body).includes('credential-fixture'), false)
})
test('propagates room authorization failure', async () => {
  globalThis.fetch = async () => response({ result: ['403', 'Invalid room token'] })
  assert.equal((await call(token)).code, 403)
})
test('fails closed when no TURN URL is returned', async () => {
  let i = 0
  const answers = [{ result: ['202', 'create'] }, { apiKey: 'key' }, [{ urls: 'stun:example' }]]
  globalThis.fetch = async () => response(answers[i++])
  assert.equal((await call(token)).code, 503)
})
