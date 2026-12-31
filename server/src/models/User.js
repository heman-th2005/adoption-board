import mongoose from 'mongoose'
import { isWebUrl } from '../validation/project.js'

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  college: { type: String, trim: true },
  githubUrl: { type: String, trim: true, validate: isWebUrl },
}, { timestamps: true })

export default mongoose.model('User', schema)
