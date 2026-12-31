import test from 'node:test'
import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import app from '../src/app.js'
import Project from '../src/models/Project.js'
import { projectSchema } from '../src/validation/project.js'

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
  await project.validate()
  assert.equal(project.difficulty, 'beginner')
  assert.equal(project.owner, undefined)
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

test('project API with database stand-ins', async t => {
  // Exercise Express and its JSON parser entirely in memory.
  async function request(status, path = '', body) {
    const req = new IncomingMessage(new Socket())
    req.url = '/api/projects' + path
    req.method = body === undefined ? 'GET' : 'POST'
    if (body !== undefined) {
      req.headers['content-type'] = 'application/json'
      req.headers['content-length'] = String(Buffer.byteLength(body))
      req.push(Buffer.from(body))
    }
    req.complete = true
    req.push(null)
    const res = new ServerResponse(req)
    const payload = await new Promise((resolve, reject) => {
      res.end = resolve
      app(req, res, reject)
    })
    const data = JSON.parse(payload)
    assert.equal(res.statusCode, status, JSON.stringify(data))
    if (status >= 400) {
      assert.ok(data.error.message)
      assert.ok(data.error.fields)
    }
    return data
  }
  const id = '123456789012345678901234'
  const record = { _id: id, title: 'Board' }
  const create = t.mock.method(Project, 'create', () => record)
  let records = [record]
  t.mock.method(Project, 'find', filter => ({
    sort(order) {
      assert.deepEqual(filter, { status: 'open' })
      assert.deepEqual(order, { createdAt: -1 })
      return records
    },
  }))
  t.mock.method(Project, 'findById', key => key === id ? record : null)
  assert.deepEqual(await request(201, '', JSON.stringify(input)), { project: record })
  assert.deepEqual(create.mock.calls[0].arguments[0], projectSchema.parse(input))
  assert.deepEqual(await request(200), { projects: [record] })
  records = []
  assert.deepEqual(await request(200), { projects: [] })
  for (const key of ['owner', 'status', 'parent', 'root', 'generation']) {
    await request(400, '', JSON.stringify({ ...input, [key]: key === 'generation' ? 2 : id }))
  }
  assert.deepEqual(await request(200, '/' + id), { project: record })
  await request(404, '/' + '0'.repeat(24))
  await request(400, '/bad')
  await request(400, '', '{')
  await request(413, '', JSON.stringify({ title: 'x'.repeat(110000) }))
  assert.ok((await request(400, '', '{}')).error.fields.agreeToContinue)
  assert.equal(create.mock.callCount(), 1)
  create.mock.mockImplementation(() => { throw new Error('private details') })
  assert.doesNotMatch(JSON.stringify(await request(500, '', JSON.stringify(input))), /private details/)
})
