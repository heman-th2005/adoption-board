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

export const projectSchema = z.strictObject({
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
  agreeToContinue: z.literal(true, { error: 'Please confirm others may continue the project.' }),
}).transform(data => {
  delete data.agreeToContinue
  return data
})
