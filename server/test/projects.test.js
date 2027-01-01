import jwt from 'jsonwebtoken'
import Claim from '../src/models/Claim.js'
import User from '../src/models/User.js'
const owner = 'a'.repeat(24)
import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from './request.js'
import Project from '../src/models/Project.js'
import { projectSchema } from '../src/validation/project.js'

test('browse validates before querying', async t => {
  const find = t.mock.method(Project, 'find', () => {})
  const count = t.mock.method(Project, 'countDocuments', () => 0)
  for (const query of ['page=0', 'page=-2', 'page=1.5', 'page=1e2', 'page=9007199254740991',
    'status=unknown', 'q=a&q=b', 'tech=', 'q=%20', 'tech[x]=a', 'extra=x', 'q=' + 'x'.repeat(161)]) {
    await api(400, '/projects?' + query)
  }
  assert.equal(find.mock.callCount() + count.mock.callCount(), 0)
})

test('browse combines literal filters and paginates tied timestamps', async t => {
  const rows = Array.from({ length: 11 }, (_, i) => ({ _id: 11 - i, createdAt: 123 }))
  let filter
  t.mock.method(Project, 'populate', items => items)
  t.mock.method(Project, 'countDocuments', query => {
    assert.deepEqual(query, filter)
    return rows.length
  })
  t.mock.method(Project, 'find', query => {
    filter = query
    return { sort(order) {
      assert.deepEqual(order, { createdAt: -1, _id: -1 })
      return { skip: n => ({ limit: size => rows.slice(n, n + size) }) }
    } }
  })
  for (const status of ['open', 'active', 'passed_on', 'completed']) {
    const path = '/projects?q=A.*&tech=C%2B%2B&status=' + status
    const first = await api(200, path)
    assert.equal(filter.status, status)
    assert.ok(filter.techStack.test('c++'))
    assert.ok(!filter.techStack.test('C++17'))
    for (const pattern of [filter.$or[0].title, filter.$or[1].summary]) {
      assert.ok(pattern.test('prefix a.*'))
      assert.ok(!pattern.test('abc'))
    }
    assert.equal(first.data.projects.length, 10)
    const { data } = await api(200, path + '&page=2')
    assert.deepEqual(data.pagination, { page: 2, totalPages: 2, totalResults: 11 })
    assert.deepEqual(data.projects.map(p => p._id), [1])
    assert.deepEqual((await api(200, path + '&page=3')).data.projects, [])
  }
  rows.length = 0
  assert.equal((await api(200, '/projects')).data.pagination.totalPages, 0)
})

const input = {
  title: '  Board  ', summary: 'Find projects', repoUrl: 'https://example.org',
  stuckAt: 'Testing', agreeToContinue: true,
}

test('trim, discard agreement and blank demo, apply storage defaults', async () => {
  const data = projectSchema.parse({ ...input, demoUrl: '  ' })
  assert.equal(data.title, 'Board')
  assert.equal(data.demoUrl, undefined)
  assert.ok(!('agreeToContinue' in data))
  const project = new Project(data)
  await assert.rejects(project.validate(), /owner/)
  project.owner = owner
  await project.validate()
  assert.equal(project.difficulty, 'beginner')
  assert.equal(String(project.owner), owner)
  assert.equal(project.status, 'open')
  assert.equal(project.generation, 1)
  assert.equal(project.parent, null)
  assert.ok(project.root.equals(project._id))
  for (const difficulty of ['beginner', 'intermediate', 'advanced']) {
    assert.equal(new Project(projectSchema.parse({ ...input, difficulty })).difficulty, difficulty)
  }
})

test('limits include the upper bound', () => {
  for (const [key, size] of Object.entries({
    title: 80, summary: 160, description: 3000, worksNow: 1500, stuckAt: 1500, nextSteps: 1500,
    techStack: 10,
  })) {
    const value = n => key === 'techStack' ? Array(n).fill('JS') : 'a'.repeat(n)
    projectSchema.parse({ ...input, [key]: value(size) })
    assert.equal(projectSchema.safeParse({ ...input, [key]: value(size + 1) }).success, false)
  }
  projectSchema.parse({ ...input, title: 'abc', demoUrl: 'http://example.org' })
})

test('reject invalid fields and protected keys', () => {
  for (const change of [
    { title: ' ab ' }, { summary: ' ' }, { stuckAt: '' }, { techStack: [1] },
    { repoUrl: 'javascript:alert(1)' }, { demoUrl: 'ftp://example.org' },
    { difficulty: 'expert' }, { difficulty: null }, { agreeToContinue: undefined },
    { agreeToContinue: false }, { agreeToContinue: 'true' },
    ...['owner','status','parent','root','generation','extra'].map(key => ({ [key]: 'x' })),
  ]) assert.equal(projectSchema.safeParse({ ...input, ...change }).success, false)
})

test('public reads, authenticated posting and chapter permissions', async t => {
  const id = '123456789012345678901234'
  const other = 'b'.repeat(24)
  const path = '/projects/' + id
  const session = sub => 'session=' + jwt.sign({ sub }, process.env.JWT_SECRET, { expiresIn: 60 })
  const cookie = session(owner)
  t.mock.method(User, 'findById', _id => ({ _id }))
  const record = { _id: id, owner, title: 'Board', status: 'open', root: id, generation: 1, parent: null }
  const create = t.mock.method(Project, 'create', () => record)
  t.mock.method(Project, 'populate', rows => rows.map(row => ({
    ...row, owner: { _id: row.owner, name: 'Ada', email: 'private', passwordHash: 'secret' },
  })))
  t.mock.method(Project, 'findById', key => key === id ? record : null)
  let filter
  let records = [record]
  t.mock.method(Project, 'countDocuments', () => records.length)
  t.mock.method(Project, 'find', query => ({
    sort(order) {
      filter = query
      if (!query.owner) {
        assert.deepEqual(order, { createdAt: -1, _id: -1 })
        return { skip: n => ({ limit: size => records.slice(n, n + size) }) }
      }
      assert.deepEqual(order, { createdAt: -1 })
      return records
    },
  }))
  const update = t.mock.method(Project, 'findOneAndUpdate', () => record)
  const remove = t.mock.method(Project, 'findOneAndDelete', () => record)
  const tx = {}
  t.mock.method(Project.db, 'transaction', fn => fn(tx))
  t.mock.method(Claim, 'aggregate', () => [{ _id: id, count: 2 }])
  const cascade = t.mock.method(Claim, 'deleteMany', () => ({}))
  await api(401, '/projects', { body: input })
  await api(401, '/me/projects')
  const { data } = await api(201, '/projects', { cookie, body: input })
  assert.deepEqual(create.mock.calls[0].arguments[0], { ...projectSchema.parse(input), owner })
  assert.deepEqual(data.project.owner, { name: 'Ada' })
  assert.equal(data.project.canDelete, true)
  const publicList = await api(200, '/projects')
  assert.deepEqual(filter, { status: 'open' })
  assert.equal(publicList.data.pagination.page, 1)
  assert.deepEqual(publicList.data.projects[0].owner, { name: 'Ada' })
  assert.equal((await api(200, path)).data.project.canEdit, false)
  assert.equal((await api(200, '/me/projects', { cookie })).data.projects[0].pendingCount, 2)
  assert.deepEqual(filter, { owner })
  records = []
  assert.deepEqual((await api(200, '/projects')).data.projects, [])
  await api(404, '/projects/' + '0'.repeat(24))
  await api(400, '/projects/bad')
  for (const body of ['{', {}]) await api(400, '/projects', { cookie, body })
  await api(413, '/projects', { cookie, body: { title: 'x'.repeat(110000) } })
  const patch = { method: 'PATCH', cookie, body: { title: 'Updated' } }
  const del = { method: 'DELETE', cookie }
  for (const key of ['owner', 'status', 'parent', 'root', 'generation', '_id']) {
    await api(400, '/projects', { cookie, body: { ...input, [key]: id } })
    await api(400, path, { ...patch, body: { title: 'Updated', [key]: id } })
  }
  await api(400, path, { ...patch, body: {} })
  for (const options of [patch, del]) {
    await api(401, path, { ...options, cookie: undefined })
    await api(403, path, { ...options, cookie: session(other) })
    for (const status of ['adopted', 'final']) {
      record.status = status
      await api(409, path, options)
    }
    record.status = 'open'
  }
  assert.equal(update.mock.callCount() + remove.mock.callCount(), 0)
  await api(200, path, patch)
  assert.equal(update.mock.calls[0].arguments[0].owner, owner)
  record.parent = other
  record.generation = 2
  record.root = other
  record.status = 'active'
  await api(200, path, patch)
  await api(409, path, del)
  Object.assign(record, { parent: null, generation: 1, root: id })
  await api(200, path, del)
  assert.deepEqual(cascade.mock.calls[0].arguments, [{ project: id }, { session: tx }])
  assert.equal(remove.mock.calls[0].arguments[1].session, tx)
  assert.deepEqual(remove.mock.calls[0].arguments[0], {
    _id: id, owner, status: { $in: ['open', 'active'] }, parent: null, generation: 1, root: id,
  })
  await api(200, path, { ...patch, body: { demoUrl: '' } })
  assert.deepEqual(update.mock.calls.at(-1).arguments[1].$unset, { demoUrl: 1 })
  update.mock.mockImplementation(() => null)
  remove.mock.mockImplementation(() => null)
  await api(409, path, patch)
  await api(409, path, del)
  assert.equal(create.mock.callCount(), 1)
  assert.equal(cascade.mock.callCount(), 1)
  create.mock.mockImplementation(() => { throw new Error('private details') })
  assert.doesNotMatch(JSON.stringify((await api(500, '/projects', { cookie, body: input })).data), /private details/)
})
