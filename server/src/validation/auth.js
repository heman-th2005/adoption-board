import { z } from 'zod'
import { isWebUrl } from './project.js'

export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string()
    .refine(value => [...value].length >= 8, 'Use at least 8 characters.')
    .refine(value => Buffer.byteLength(value) <= 72, 'Use at most 72 UTF-8 bytes.'),
})

export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(60),
  college: z.string().trim().optional(),
  githubUrl: z.string().trim().refine(isWebUrl, 'Enter an HTTP or HTTPS URL.').optional(),
})
