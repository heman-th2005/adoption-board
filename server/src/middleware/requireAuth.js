import jwt from 'jsonwebtoken'
import User from '../models/User.js'

export function signingKey() {
  const secret = process.env.JWT_SECRET
  if (!secret?.trim()) throw new Error('JWT_SECRET is required.')
  return secret
}

export async function optionalAuth(req, res, next) {
  const token = req.cookies.session
  if (!token) return next()
  const secret = signingKey()
  let claims
  try {
    claims = jwt.verify(token, secret, { algorithms: ['HS256'] })
  } catch {
    return next()
  }
  if (typeof claims.sub === 'string' && /^[a-f0-9]{24}$/i.test(claims.sub) && Number.isFinite(claims.exp)) {
    req.user = await User.findById(claims.sub)
  }
  next()
}

export const requireAuth = [optionalAuth, (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: { message: 'Please log in.', fields: {} } })
  next()
}]
