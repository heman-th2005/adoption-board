import Claim from '../models/Claim.js'
import Project from '../models/Project.js'
import User from '../models/User.js'

function reject(status, message) {
  throw Object.assign(new Error(message), { status, claimError: true })
}

function conflict() {
  reject(409, 'The project or request has changed. Refresh and try again.')
}

async function getProject(id, session) {
  const project = await Project.findById(id, null, { session })
  if (!project) reject(404, 'Project not found.')
  return project
}

function requireOwner(project, actor) {
  if (String(project.owner) !== String(actor)) reject(403, 'Only the project owner can do that.')
}

export async function submit(project, claimant, message) {
  try {
    return await Project.db.transaction(async session => {
      const current = await getProject(project, session)
      if (String(current.owner) === String(claimant)) reject(403, 'You cannot request your own project.')
      if (current.status !== 'open') conflict()
      // Share a write with acceptance and deletion so a stale snapshot cannot insert a late claim.
      const locked = await Project.findOneAndUpdate(
        { _id: current._id, status: 'open', owner: current.owner },
        { $inc: { __v: 1 } }, { session, timestamps: false })
      if (!locked) conflict()
      const [claim] = await Claim.create([{ project, claimant, message }], { session })
      return claim
    })
  } catch (error) {
    if (error.code === 11000) reject(409, 'You already have a pending request.')
    throw error
  }
}

async function getClaim(id, session) {
  const claim = await Claim.findById(id, null, { session })
  if (!claim) reject(404, 'Request not found.')
  return claim
}

async function finalize(claim, status, session) {
  const saved = await Claim.findOneAndUpdate(
    { _id: claim._id, project: claim.project, claimant: claim.claimant, status: 'pending' },
    { $set: { status } }, { session, returnDocument: 'after' })
  if (!saved) conflict()
  return saved
}

export async function close(id, actor, action) {
  const claim = await getClaim(id)
  if (action === 'withdraw') {
    if (String(claim.claimant) !== String(actor)) reject(403, 'Only the requester can withdraw.')
    return finalize(claim, 'withdrawn')
  }
  requireOwner(await getProject(claim.project), actor)
  return finalize(claim, 'declined')
}

const details = ['title', 'summary', 'description', 'worksNow', 'stuckAt', 'nextSteps',
  'techStack', 'repoUrl', 'demoUrl', 'difficulty']

export function accept(id, actor) {
  return Project.db.transaction(async session => {
    const claim = await getClaim(id, session)
    const project = await getProject(claim.project, session)
    requireOwner(project, actor)
    if (project.status !== 'open' || claim.status !== 'pending' ||
        String(actor) === String(claim.claimant)) conflict()

    const changed = await Project.findOneAndUpdate(
      { _id: project._id, owner: actor, status: 'open' },
      { $set: { status: 'passed_on' } }, { session })
    if (!changed) conflict()
    await finalize(claim, 'accepted', session)
    const copy = {}
    for (const key of details) if (project[key] !== undefined) copy[key] = project[key]
    const [chapter] = await Project.create([{
      ...copy, owner: claim.claimant, status: 'active', root: project.root,
      parent: project._id, generation: project.generation + 1,
    }], { session })
    await Claim.updateMany({ project: project._id, status: 'pending' },
      { $set: { status: 'declined' } }, { session })
    return chapter._id
  })
}

export async function listClaims(actor, projectId) {
  const incoming = Boolean(projectId)
  const project = incoming && await getProject(projectId)
  if (incoming) requireOwner(project, actor)
  const claims = await Claim.find(incoming ? { project: project._id } : { claimant: actor },
    null, { sort: { createdAt: -1 } })
  if (!claims.length) return []
  const projects = incoming ? [project] : await Project.find(
    { _id: { $in: claims.map(c => c.project) } }, 'owner title')
  const byId = rows => new Map(rows.map(row => [String(row._id), row]))
  const parents = byId(projects)
  const contacts = await User.find({ _id: { $in: incoming
    ? claims.map(c => c.claimant) : projects.map(p => p.owner) } }, 'name email')
  const users = byId(contacts)
  const accepted = claims.filter(c => c.status === 'accepted').map(c => c.project)
  const children = accepted.length ? await Project.find({ parent: { $in: accepted } }, 'parent') : []
  const links = new Map(children.map(c => [String(c.parent), c._id]))
  return claims.map(c => {
    const parent = parents.get(String(c.project))
    const contact = users.get(String(incoming ? c.claimant : parent?.owner))
    const row = { _id: c._id, project: c.project, title: parent?.title,
      name: contact?.name, message: c.message, status: c.status, createdAt: c.createdAt }
    if (c.status === 'accepted') {
      row.email = contact?.email
      row.chapterId = links.get(String(c.project))
    }
    return row
  })
}
