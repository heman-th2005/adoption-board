import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from './request.js'

test('security headers cover success and error responses', async () => {
  for (const { headers } of [await api(200, '/auth/logout', { body: {} }), await api(404, '/missing')]) {
    assert.equal(headers['x-powered-by'], undefined)
    assert.equal(headers['x-content-type-options'], 'nosniff')
    assert.ok(headers['content-security-policy'])
    assert.equal(headers['cache-control'], 'private, no-store')
  }
})

test('auth endpoints have independent IP limits and return JSON with retry guidance', async () => {
  for (const [path, limit] of [['/auth/login', 10], ['/auth/register', 5]]) {
    for (let i = 0; i < limit; i++) await api(400, path, { body: {} })
    const { headers, data } = await api(429, path, { body: {} })
    assert.ok(Number(headers['retry-after']) > 0)
    assert.deepEqual(data.error.fields, {})
    await api(200, '/auth/logout', { body: {} })
  }
})
