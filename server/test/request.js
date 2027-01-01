import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { randomBytes } from 'node:crypto'
import app from '../src/app.js'

process.env.JWT_SECRET = randomBytes(32).toString('hex')

export async function api(status, path, { body, cookie, ip = '127.0.0.1', method = body === undefined ? 'GET' : 'POST' } = {}) {
  const req = new IncomingMessage(new Socket())
  Object.defineProperty(req.socket, 'remoteAddress', { value: ip })
  req.url = '/api' + path
  req.method = method
  if (cookie) req.headers.cookie = cookie
  if (body !== undefined) {
    const bytes = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
    req.headers['content-type'] = 'application/json'
    req.headers['content-length'] = String(bytes.length)
    req.push(bytes)
  }
  req.complete = true
  req.push(null)
  const res = new ServerResponse(req)
  const payload = await new Promise((resolve, reject) => {
    res.end = resolve
    app(req, res, reject)
  })
  assert.equal(res.statusCode, status, path)
  const data = JSON.parse(payload)
  if (status >= 400) {
    assert.ok(data.error.message)
    assert.ok(data.error.fields)
  }
  const header = [res.getHeader('set-cookie')].flat()[0]
  return { data, header, headers: res.getHeaders(), cookie: header?.split(';')[0] }
}
