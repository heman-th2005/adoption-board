import { z } from 'zod'

export const difficulties = ['beginner', 'intermediate', 'advanced']

export function isWebUrl(value) {
  try {
    return /^https?:\/\//i.test(value) && ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

const link = z.string().trim().refine(isWebUrl, 'Enter an HTTP or HTTPS URL')
const notes = z.string().trim().max(1500)

const searchTerm = z.string().trim().min(1).max(160).optional()
export const browseSchema = z.strictObject({
  q: searchTerm,
  tech: searchTerm,
  status: z.enum(['open', 'active', 'passed_on', 'completed']).default('open'),
  page: z.string().regex(/^[1-9]\d*$/).transform(Number)
    .refine(page => Number.isSafeInteger((page - 1) * 10), 'Invalid page').default(1),
})

export const releaseSchema = z.strictObject({
  stuckAt: notes.min(1),
  nextSteps: notes.min(1),
})

const editable = z.strictObject({
  title: z.string().trim().min(3).max(80),
  summary: z.string().trim().min(1).max(160),
  description: z.string().trim().max(3000).optional(),
  worksNow: notes.optional(),
  stuckAt: notes.min(1),
  nextSteps: notes.optional(),
  techStack: z.array(z.string().trim().min(1)).max(10).optional(),
  repoUrl: link,
  demoUrl: z.preprocess(value => typeof value === 'string' && !value.trim() ? undefined : value, link.optional()),
  difficulty: z.enum(difficulties).optional(),
})

export const patchSchema = editable.partial().refine(data => Object.keys(data).length > 0, 'Provide a field to edit.')

export const projectSchema = editable.extend({
  agreeToContinue: z.literal(true, { error: 'Please confirm others may continue the project.' }),
}).transform(data => {
  delete data.agreeToContinue
  return data
})
