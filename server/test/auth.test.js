import test from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import User from '../src/models/User.js'
import { signingKey } from '../src/middleware/requireAuth.js'
import { registerSchema } from '../src/validation/auth.js'
import { api } from './request.js'

test('startup requires a configured signing secret', () => {
  const previous = process.env.JWT_SECRET
  try {
    delete process.env.JWT_SECRET
    assert.throws(signingKey, /JWT_SECRET/)
    process.env.JWT_SECRET = '   '
    assert.throws(signingKey, /JWT_SECRET/)
  } finally {
    process.env.JWT_SECRET = previous
  }
})

test('password boundaries count characters and UTF-8 bytes separately', () => {
  const valid = password => registerSchema.safeParse({ name: 'Ada', email: 'ada@example.org', password }).success
  assert.equal(valid('12345678'), true)
  assert.equal(valid('😀'.repeat(7)), false)
  assert.equal(valid('😀'.repeat(18)), true)
  assert.equal(valid('😀'.repeat(18) + 'a'), false)
})

test('registration, password protection and signed sessions', async t => {
  const body = { name: ' Ada ', email: ' ADA@example.org ', password: 'é'.repeat(36) }
  let user
  t.mock.method(User, 'create', async fields => {
    if (user) throw Object.assign(new Error(), { code: 11000 })
    user = new User(fields)
    await user.validate()
    return user
  })
  t.mock.method(User, 'findOne', ({ email }) => ({
    select: field => {
      assert.equal(field, '+passwordHash')
      return email === user.email ? user : null
    },
  }))
  t.mock.method(User, 'findById', id => user?.id === id ? user : null)
  const register = '/auth/register'
  let client = 2
  for (const change of [{ name: ' ' }, { name: 'a'.repeat(61) }, { email: 'bad' },
    { password: '1234567' }, { password: body.password + 'a' }, { githubUrl: 'ftp://example.org' },
    { passwordHash: 'injected' }]) {
    await api(400, register, { ip: '127.0.0.' + client++, body: { ...body, ...change } })
  }
  const previous = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previous
  })
  const result = await api(201, register, { body })
  assert.equal(user.name, 'Ada')
  assert.equal(user.email, 'ada@example.org')
  assert.equal(User.schema.path('passwordHash').options.select, false)
  assert.equal(bcrypt.getRounds(user.passwordHash), 12)
  assert.ok(await bcrypt.compare(body.password, user.passwordHash))
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=604800']) assert.ok(result.header.includes(flag))
  await api(409, register, { body: { ...body, email: user.email } })
  const credentials = { email: user.email, password: body.password }
  const login = body => api(401, '/auth/login', { body })
  assert.deepEqual((await login({ ...credentials, password: '12345678' })).data,
    (await login({ ...credentials, email: 'other@example.org' })).data)
  const signed = await api(200, '/auth/login', { body: credentials })
  const me = await api(200, '/auth/me', { cookie: signed.cookie })
  for (const { data } of [result, signed, me]) {
    assert.deepEqual(data, { user: { _id: user.id, name: 'Ada', email: user.email } })
  }
  const logout = await api(200, '/auth/logout', { method: 'POST', cookie: signed.cookie })
  assert.match(logout.header, /Expires=.*1970/)
  for (const [secret, expiresIn] of [['wrong', 60], [process.env.JWT_SECRET, -1]]) {
    const token = jwt.sign({ sub: user.id }, secret, { expiresIn })
    await api(401, '/auth/me', { cookie: 'session=' + token })
  }
  user = null
  await api(401, '/auth/me', { cookie: signed.cookie })
})
