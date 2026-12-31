import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../middleware/requireAuth.js'
import { accept, close, listClaims, submit } from '../services/claims.js'

const router = Router()
const request = z.strictObject({ message: z.string().trim().min(20).max(500) })
const empty = z.strictObject({})
const objectId = z.string().regex(/^[a-f\d]{24}$/i)

function endpoint(handler, schema = empty) {
  return [...requireAuth, async (req, res) => {
    const fail = (status, message, fields = {}) => res.status(status).json({ error: { message, fields } })
    if (req.params.id && !objectId.safeParse(req.params.id).success) return fail(400, 'Invalid ID.')
    const result = schema.safeParse(req.body === undefined ? {} : req.body)
    if (!result.success || Object.keys(req.query).length) {
      return fail(400, 'Invalid request.', result.success ? {} : z.flattenError(result.error).fieldErrors)
    }
    try {
      const data = await handler(req.user._id, req.params.id, result.data)
      res.status(schema === request ? 201 : 200).json(data)
    } catch (error) {
      if (error.claimError) return fail(error.status, error.message)
      if (error.code === 112) return fail(409, 'Concurrent change. Refresh and try again.')
      throw error
    }
  }]
}

router.post('/projects/:id/claims', endpoint(async (actor, id, body) => {
  const claim = await submit(id, actor, body.message)
  return { claim: { _id: claim._id, status: claim.status } }
}, request))
router.get('/projects/:id/claims', endpoint(async (actor, id) => ({ claims: await listClaims(actor, id) })))
router.get('/me/claims', endpoint(async actor => ({ claims: await listClaims(actor) })))
router.post('/claims/:id/accept', endpoint(async (actor, id) => ({
  status: 'accepted', chapterId: await accept(id, actor),
})))
for (const action of ['decline', 'withdraw']) {
  router.post('/claims/:id/' + action, endpoint(async (actor, id) => ({
    status: (await close(id, actor, action)).status,
  })))
}

export default router
