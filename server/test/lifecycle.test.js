import test from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { api } from './request.js'
import Project from '../src/models/Project.js'
import Claim from '../src/models/Claim.js'
import User from '../src/models/User.js'

const [root, id, owner, other, missing] = Array.from('abcde', c => c.repeat(24))
const path = '/projects/' + id
const cookie = sub => 'session=' + jwt.sign({ sub }, process.env.JWT_SECRET, { expiresIn: 60 })
const notes = { stuckAt: ' Parser ', nextSteps: ' Add tests ' }
const post = (code, action, body = {}, actor = owner) =>
  api(code, path + '/' + action, { body, cookie: cookie(actor) })

function setup(t) {
  const db = {
    project: { _id: id, root, parent: root, owner, generation: 2, status: 'active' },
    claims: ['pending', 'pending', 'withdrawn', 'accepted'].map(status => ({ project: id, status })),
  }
  db.claims.push({ project: missing, status: 'pending' })
  const mock = (model, key, fn) => t.mock.method(model, key, fn)
  mock(User, 'findById', _id => ({ _id }))
  mock(Project, 'findById', (key, fields, { session = db } = {}) => {
    if (key === root) return { _id: root, root }
    return key === id ? { ...session.project } : null
  })
  mock(Project, 'populate', rows => rows.map(row => ({
    ...row, owner: row.owner ? { _id: owner, name: 'Lee', email: 'private@example.org' } : null,
  })))
  mock(Project.db, 'transaction', async fn => {
    if (db.lateClaim) db.claims.push({ project: id, status: 'pending' })
    const session = structuredClone(db)
    const result = await fn(session)
    Object.assign(db, session)
    return result
  })
  mock(Project, 'findOneAndUpdate', (filter, update, { session = db }) => {
    assert.equal(filter._id, id)
    assert.equal(filter.owner, owner)
    if (filter.status !== session.project.status) return null
    Object.assign(session.project, update.$set)
    return { ...session.project }
  })
  mock(Claim, 'updateMany', (filter, update, { session }) => {
    assert.notEqual(session, db)
    for (const row of session.claims) {
      if (row.project === filter.project && row.status === filter.status) Object.assign(row, update.$set)
    }
    if (session.abort) throw new Error('forced rollback')
  })
  return db
}

test('public history is ordered, root scoped and excludes private fields', async t => {
  const db = setup(t)
  t.mock.method(Project, 'find', filter => ({
    sort({ generation }) {
      const rows = [db.project, { _id: missing, root: missing, generation: 1 },
        { _id: root, root, generation: 1, status: 'passed_on' }]
      return rows.filter(row => row.root === filter.root)
        .sort((a, b) => generation * (a.generation - b.generation))
    },
  }))
  for (const key of [root, id]) {
    const { data } = await api(200, '/projects/' + key + '/lineage')
    assert.deepEqual(data.lineage, [
      { _id: root, generation: 1, status: 'passed_on', owner: null },
      { _id: id, generation: 2, status: 'active', owner: { name: 'Lee' } },
    ])
  }
  await api(400, '/projects/bad/lineage')
  await api(404, '/projects/' + missing + '/lineage')
})

test('only owners can perform legal transitions and terminal chapters stay locked', async t => {
  const db = setup(t)
  for (const [action, from, to] of [
    ['release', 'active', 'open'], ['unlist', 'open', 'active'], ['complete', 'active', 'completed'],
  ]) {
    const body = action === 'release' ? notes : {}
    db.project.status = from
    await api(401, path + '/' + action, { body })
    await post(403, action, body, other)
    for (const status of ['active', 'open', 'passed_on', 'completed']) {
      db.project.status = status
      const before = { ...db.project }
      await post(status === from ? 200 : 409, action, body)
      if (status === from) before.status = to
      if (status === from && action === 'release') Object.assign(before, { stuckAt: 'Parser', nextSteps: 'Add tests' })
      assert.deepEqual(db.project, before)
    }
  }
  for (const status of ['passed_on', 'completed']) {
    db.project.status = status
    for (const method of ['PATCH', 'DELETE']) await api(409, path, { method, cookie: cookie(owner) })
  }
})

test('release validates both notes and rejects protected fields', async t => {
  setup(t)
  for (const extra of [{ stuckAt: ' ' }, { nextSteps: '' }, { nextSteps: 'x'.repeat(1501) }, { owner: other }, { root: id }])
    await post(400, 'release', { ...notes, ...extra })
})

test('unlist rolls back on failure and declines only pending requests including a late submission', async t => {
  const db = setup(t)
  db.project.status = 'open'
  db.abort = true
  const before = structuredClone(db)
  await post(500, 'unlist')
  assert.deepEqual(db, before)
  db.abort = false
  db.lateClaim = true
  await post(200, 'unlist')
  db.lateClaim = false
  assert.equal(db.project.status, 'active')
  assert.deepEqual(db.claims.map(c => c.status), ['declined', 'declined', 'withdrawn', 'accepted', 'pending', 'declined'])
  await post(409, 'claims', { message: 'I can maintain this project.' }, other)
})

test('adoption wins before unlisting and stale completion fails', async t => {
  const db = setup(t)
  db.project.status = 'open'
  Project.db.transaction.mock.mockImplementation(fn => {
    db.project.status = 'passed_on'
    return fn(db)
  })
  await post(409, 'unlist')
  assert.equal(db.project.status, 'passed_on')
  db.project.status = 'active'
  Project.findOneAndUpdate.mock.mockImplementation(() => null)
  await post(409, 'complete')
})
