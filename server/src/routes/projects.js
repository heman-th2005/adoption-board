import { Router } from 'express'
import { z } from 'zod'
import Project from '../models/Project.js'
import Claim from '../models/Claim.js'
import { optionalAuth, requireAuth } from '../middleware/requireAuth.js'
import { browseSchema, projectSchema, patchSchema, releaseSchema } from '../validation/project.js'

const router = Router()
const projectId = z.string().regex(/^[a-fA-F0-9]{24}$/)

const editable = ['open', 'active']

function permissions(project, user) {
  const owner = project.owner?._id ?? project.owner
  const mine = Boolean(user && owner && String(owner) === String(user._id))
  const canEdit = mine && editable.includes(project.status)
  const canDelete = canEdit && project.parent === null && project.generation === 1 &&
    String(project.root) === String(project._id)
  return { mine, canEdit, canDelete }
}

async function present(rows, user) {
  const projects = await Project.populate(rows, { path: 'owner', select: 'name' })
  return projects.map(project => {
    const { canEdit, canDelete } = permissions(project, user)
    const owner = project.owner ? { name: project.owner.name } : null
    return { ...(project.toObject?.() ?? project), owner, canEdit, canDelete }
  })
}

function fail(res, status, message, fields = {}) {
  return res.status(status).json({ error: { message, fields } })
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const { fieldErrors, formErrors } = z.flattenError(result.error)
      return fail(res, 400, formErrors[0] ?? 'Check the highlighted fields.', fieldErrors)
    }
    req.body = result.data
    next()
  }
}

router.post('/', requireAuth, validate(projectSchema), async (req, res) => {
  const created = await Project.create({ ...req.body, owner: req.user._id })
  const [project] = await present([created], req.user)
  res.status(201).json({ project })
})

async function list(req, res, filter) {
  const rows = await Project.find(filter).sort({ createdAt: -1 })
  const projects = await present(rows, req.user)
  if (filter.owner && projects.length) {
    const counts = await Claim.aggregate([
      { $match: { project: { $in: projects.map(p => p._id) }, status: 'pending' } },
      { $group: { _id: '$project', count: { $sum: 1 } } },
    ])
    const totals = new Map(counts.map(row => [String(row._id), row.count]))
    for (const project of projects) project.pendingCount = totals.get(String(project._id)) ?? 0
  }
  res.json({ projects })
}

export const myProjects = [...requireAuth, (req, res) => list(req, res, { owner: req.user._id })]

function escapePattern(value) {
  return value.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&')
}

router.get('/', optionalAuth, async (req, res) => {
  const result = browseSchema.safeParse(req.query)
  if (!result.success) {
    return fail(res, 400, 'Invalid project filters.', z.flattenError(result.error).fieldErrors)
  }
  const { q, tech, status, page } = result.data
  const filter = { status }
  if (q) {
    const pattern = new RegExp(escapePattern(q), 'i')
    filter.$or = [{ title: pattern }, { summary: pattern }]
  }
  if (tech) filter.techStack = new RegExp('^' + escapePattern(tech) + '$', 'i')
  const size = 10
  const [rows, totalResults] = await Promise.all([
    Project.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    Project.countDocuments(filter),
  ])
  res.json({
    projects: await present(rows, req.user),
    pagination: { page, totalPages: Math.ceil(totalResults / size), totalResults },
  })
})

async function load(req, res, next) {
  if (!projectId.safeParse(req.params.id).success) {
    const message = 'Invalid project ID.'
    return fail(res, 400, message, { id: [message] })
  }
  req.project = await Project.findById(req.params.id)
  if (!req.project) return fail(res, 404, 'Project not found.')
  next()
}

router.get('/:id', optionalAuth, load, async (req, res) => {
  const { mine } = permissions(req.project, req.user)
  const [project] = await present([req.project], req.user)
  project.mine = mine
  const eligible = Boolean(req.user && !mine && project.status === 'open')
  project.hasPending = eligible && Boolean(await Claim.exists({
    project: project._id, claimant: req.user._id, status: 'pending',
  }))
  project.canRequest = eligible && !project.hasPending
  res.json({ project })
})

router.get('/:id/lineage', load, async (req, res) => {
  const chapters = await Project.find({ root: req.project.root }, 'generation status owner')
    .sort({ generation: 1 })
  const rows = await Project.populate(chapters, { path: 'owner', select: 'name' })
  const lineage = rows.map(({ _id, generation, status, owner }) => ({
    _id, generation, status, owner: owner ? { name: owner.name } : null,
  }))
  res.json({ lineage })
})

function transition(from, to) {
  return [
    requireAuth, load,
    (req, res, next) => {
      if (!permissions(req.project, req.user).mine) return fail(res, 403, 'Only the owner can change this project.')
      if (req.project.status !== from) return fail(res, 409, 'This chapter cannot change status that way.')
      next()
    },
    ...(to === 'open' ? [validate(releaseSchema)] : []),
    async (req, res) => {
      const filter = { _id: req.project._id, owner: req.user._id, status: from }
      const changes = to === 'open' ? { ...req.body, status: to } : { status: to }
      const save = session => Project.findOneAndUpdate(filter, { $set: changes },
        { session, returnDocument: 'after', runValidators: true })

      // Claim submission and adoption also write the chapter before committing.
      const saved = from === 'open' ? await Project.db.transaction(async session => {
        const chapter = await save(session)
        if (chapter) await Claim.updateMany({ project: chapter._id, status: 'pending' },
          { $set: { status: 'declined' } }, { session })
        return chapter
      }) : await save()
      if (!saved) return fail(res, 409, 'Project changed. Reload and try again.')
      const [project] = await present([saved], req.user)
      res.json({ project })
    },
  ]
}

router.post('/:id/release', ...transition('active', 'open'))
router.post('/:id/unlist', ...transition('open', 'active'))
router.post('/:id/complete', ...transition('active', 'completed'))

function authorize(req, res, next) {
  const { mine, canEdit, canDelete } = permissions(req.project, req.user)
  if (!mine) return fail(res, 403, 'Only the owner can change this project.')
  const deleting = req.method === 'DELETE'
  if (!(deleting ? canDelete : canEdit)) return fail(res, 409, 'This chapter cannot be changed that way.')
  // Repeat the eligibility checks in the write in case the chapter changed after load.
  const _id = req.project._id
  req.filter = { _id, owner: req.user._id, status: { $in: editable } }
  if (deleting) Object.assign(req.filter, { parent: null, generation: 1, root: _id })
  next()
}

router.patch('/:id', requireAuth, load, authorize, validate(patchSchema), async (req, res) => {
  const update = { $set: req.body }
  if ('demoUrl' in req.body && !req.body.demoUrl) {
    delete update.$set.demoUrl
    update.$unset = { demoUrl: 1 }
  }
  const saved = await Project.findOneAndUpdate(req.filter, update, { returnDocument: 'after', runValidators: true })
  if (!saved) return fail(res, 409, 'Project changed. Reload and try again.')
  const [project] = await present([saved], req.user)
  res.json({ project })
})

router.delete('/:id', requireAuth, load, authorize, async (req, res) => {
  const removed = await Project.db.transaction(async session => {
    const original = await Project.findOneAndDelete(req.filter, { session })
    if (original) await Claim.deleteMany({ project: original._id }, { session })
    return original
  })
  if (!removed) return fail(res, 409, 'Project changed. Reload and try again.')
  res.json({ ok: true })
})

export default router
