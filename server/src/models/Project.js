import mongoose from 'mongoose'
import { difficulties, isWebUrl } from '../validation/project.js'

const { Schema } = mongoose
const text = maxlength => ({ type: String, trim: true, maxlength })
const link = { type: String, trim: true, validate: isWebUrl }
const projectRef = { type: Schema.Types.ObjectId, ref: 'Project' }

const schema = new Schema({
  title: { ...text(80), required: true, minlength: 3 },
  summary: { ...text(160), required: true },
  description: text(3000),
  worksNow: text(1500),
  stuckAt: { ...text(1500), required: true },
  nextSteps: text(1500),
  techStack: {
    type: [{ type: String, trim: true, required: true }],
    validate: values => Array.isArray(values) && values.length <= 10,
  },
  repoUrl: { ...link, required: true },
  demoUrl: { ...link, set: value => typeof value === 'string' && !value.trim() ? undefined : value },
  difficulty: { type: String, enum: difficulties, default: 'beginner', required: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, default: 'open' },
  parent: { ...projectRef, default: null },
  root: { ...projectRef, required: true },
  generation: { type: Number, default: 1 },
}, { timestamps: true })

schema.pre('validate', function () {
  this.root ??= this._id
})

export default mongoose.model('Project', schema)
