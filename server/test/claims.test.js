import test from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { api } from './request.js'
import Claim from '../src/models/Claim.js'
import Project from '../src/models/Project.js'
import User from '../src/models/User.js'

const [owner, adopter, other, project, id, sibling, child] =
  Array.from('abcdef1', c => c.repeat(24))
const cookie = sub => 'session=' + jwt.sign({ sub }, process.env.JWT_SECRET, { expiresIn: 60 })
const path = '/projects/' + project + '/claims'
const action = (status, actor, verb, key = id) =>
  api(status, '/claims/' + key + '/' + verb, { cookie: cookie(actor), method: 'POST' })
const message = 'I can maintain the project.'
const original = { _id: project, owner, status: 'open', title: 'Board', root: owner,
  generation: 2, techStack: ['JS'], repoUrl: 'https://example.org' }

test('pending uniqueness and message boundaries', async () => {
  assert.ok(Claim.schema.indexes().some(([keys, options]) =>
    keys.project === 1 && keys.claimant === 1 && options.unique &&
    options.partialFilterExpression?.status === 'pending'))
  for (const n of [19, 20, 500, 501]) {
    const row = new Claim({ project, claimant: adopter, message: ' ' + 'a'.repeat(n) + ' ' })
    assert.equal(row.status, 'pending')
    assert.equal(row.message.length, n)
    if (n === 19 || n === 501) await assert.rejects(row.validate())
    else await row.validate()
  }
})

function fixture(t) {
  const db = { projects: [structuredClone(original)], claims: [
    { _id: id, project, claimant: adopter, status: 'pending', message },
    { _id: sibling, project, claimant: other, status: 'pending', message },
  ] }
  const matches = filter => row => Object.entries(filter).every(([key, value]) =>
    value?.$in ? value.$in.includes(row[key]) : row[key] === value)
  const mock = (obj, key, fn) => t.mock.method(obj, key, fn)
  mock(User, 'findById', _id => ({ _id }))
  mock(User, 'find', () => [owner, adopter, other].map(_id => ({
    _id, name: _id, email: _id + '@example.org', passwordHash: 'secret',
  })))
  mock(Project.db, 'transaction', async fn => {
    const session = structuredClone(db)
    const result = await fn(session)
    Object.assign(db, session)
    return result
  })
  for (const [model, key] of [[Claim, 'claims'], [Project, 'projects']]) {
    mock(model, 'findById', (_id, fields, { session = db } = {}) =>
      session[key].find(row => row._id === _id))
    mock(model, 'find', filter => db[key].filter(matches(filter)))
    mock(model, 'findOneAndUpdate', (filter, update, { session = db }) => {
      if (model === Project || update.$set?.status === 'accepted') assert.notEqual(session, db)
      const row = session[key].find(matches(filter))
      return row && Object.assign(row, update.$set)
    })
    mock(model, 'create', ([data], { session }) => {
      if (model === Claim && session.claims.some(matches({
        claimant: data.claimant, project, status: 'pending',
      }))) throw Object.assign(new Error(), { code: 11000 })
      const row = { _id: child, status: 'pending', ...data }
      session[key].push(row)
      return [row]
    })
  }
  mock(Claim, 'updateMany', (filter, update, { session }) => {
    session.claims.filter(matches(filter)).forEach(row => Object.assign(row, update.$set))
  })
  return db
}

test('authentication, validation, duplicate protection and resubmission', async t => {
  const db = fixture(t)
  const post = (status, who, body = { message }) => api(status, path, { cookie: cookie(who), body })
  await api(401, path, { body: { message } })
  await api(401, '/me/claims')
  await api(400, '/projects/bad/claims', { cookie: cookie(owner) })
  await api(403, path, { cookie: cookie(other) })
  await post(400, adopter, { message: 'short' })
  await post(400, adopter, { message, status: 'accepted' })
  await post(403, owner)
  await post(409, adopter)
  await action(403, other, 'accept')
  await action(403, adopter, 'decline')
  await action(403, owner, 'withdraw')
  await action(200, adopter, 'withdraw')
  await action(409, adopter, 'withdraw')
  await action(409, owner, 'accept')
  await post(201, adopter)
  await action(200, owner, 'decline', sibling)
  await action(409, other, 'withdraw', sibling)
  await post(201, other)
  db.projects[0].status = 'active'
  await post(409, adopter)
})

test('one successor, final siblings and private contacts', async t => {
  const db = fixture(t)
  const list = async (who, url = '/me/claims') =>
    JSON.stringify((await api(200, url, { cookie: cookie(who) })).data)
  assert.doesNotMatch(await list(owner, path), /@|secret/)
  await action(200, owner, 'accept')
  await action(409, owner, 'accept')
  await action(409, owner, 'accept', sibling)
  await action(409, owner, 'decline')
  assert.equal(db.projects.length, 2)
  assert.equal(db.projects[0].status, 'passed_on')
  assert.deepEqual(db.projects[1], { ...original, _id: child, owner: adopter,
    parent: project, generation: 3, status: 'active' })
  assert.deepEqual(db.claims.map(c => c.status), ['accepted', 'declined'])
  assert.ok((await list(owner, path)).includes(adopter + '@'))
  assert.ok((await list(adopter)).includes(owner + '@'))
  assert.ok((await list(adopter)).includes(child))
  assert.doesNotMatch(await list(other), /@|secret/)
})

for (const [model, method] of [[Project, 'create'], [Claim, 'updateMany']]) {
  test('abort all changes on failure at ' + method, async t => {
    const db = fixture(t)
    const before = structuredClone(db)
    model[method].mock.mockImplementation(() => { throw new Error('abort') })
    await action(500, owner, 'accept')
    assert.deepEqual(db, before)
  })
}

test('retry against a competing committed transfer returns conflict', async t => {
  const db = fixture(t)
  Project.db.transaction.mock.mockImplementation(async fn => {
    await fn(structuredClone(db))
    db.projects[0].status = 'passed_on'
    db.projects.push({ _id: child, parent: project })
    await fn(structuredClone(db))
  })
  await action(409, owner, 'accept')
  assert.equal(db.projects.length, 2)
})
