import { Router } from 'express'
import { z } from 'zod'
import Project from '../models/Project.js'
import { projectSchema } from '../validation/project.js'

const router = Router()
const projectId = z.string().regex(/^[a-fA-F0-9]{24}$/)

router.post('/', async (req, res) => {
  const result = projectSchema.safeParse(req.body)
  if (!result.success) {
    const { fieldErrors, formErrors } = z.flattenError(result.error)
    const message = formErrors[0] ?? 'Check the highlighted fields.'
    return res.status(400).json({ error: { message, fields: fieldErrors } })
  }
  const project = await Project.create(result.data)
  res.status(201).json({ project })
})

router.get('/', async (req, res) => {
  const projects = await Project.find({ status: 'open' }).sort({ createdAt: -1 })
  res.json({ projects })
})

router.get('/:id', async (req, res) => {
  if (!projectId.safeParse(req.params.id).success) {
    const message = 'Invalid project ID.'
    return res.status(400).json({ error: { message, fields: { id: [message] } } })
  }
  const project = await Project.findById(req.params.id)
  if (!project) {
    return res.status(404).json({ error: { message: 'Project not found.', fields: {} } })
  }
  res.json({ project })
})

export default router
