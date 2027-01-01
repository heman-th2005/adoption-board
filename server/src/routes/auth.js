import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import User from '../models/User.js'
import { requireAuth, signingKey } from '../middleware/requireAuth.js'
import { loginSchema, registerSchema } from '../validation/auth.js'

const router = Router()
const cookieOptions = () => ({
  path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
})

function profile({ _id, name, email, college, githubUrl }) {
  return { user: { _id, name, email, college, githubUrl } }
}

function startSession(res, user) {
  const token = jwt.sign({}, signingKey(), { algorithm: 'HS256', subject: user.id, expiresIn: '7d' })
  res.cookie('session', token, { ...cookieOptions(), maxAge: 7 * 86400000 })
  res.json(profile(user))
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const { fieldErrors: fields, formErrors } = z.flattenError(result.error)
      return res.status(400).json({ error: { message: formErrors[0] ?? 'Check the highlighted fields.', fields } })
    }
    req.body = result.data
    next()
  }
}

function authLimit(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { message: 'Too many attempts. Please try again later.', fields: {} } },
  })
}

router.post('/register', authLimit(5), validate(registerSchema), async (req, res) => {
  const { password, ...details } = req.body
  const passwordHash = await bcrypt.hash(password, 12)
  try {
    const user = await User.create({ ...details, passwordHash })
    startSession(res.status(201), user)
  } catch (error) {
    if (error.code !== 11000) throw error
    const message = 'This email is already registered.'
    res.status(409).json({ error: { message, fields: { email: [message] } } })
  }
})

router.post('/login', authLimit(10), validate(loginSchema), async (req, res) => {
  const { email, password } = req.body
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !await bcrypt.compare(password, user.passwordHash)) {
    return res.status(401).json({ error: { message: 'Invalid email or password.', fields: {} } })
  }
  startSession(res, user)
})

router.post('/logout', (req, res) => {
  res.clearCookie('session', cookieOptions()).json({ ok: true })
})

router.get('/me', requireAuth, (req, res) => res.json(profile(req.user)))

export default router
