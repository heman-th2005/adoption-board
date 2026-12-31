import mongoose from 'mongoose'

const { Schema } = mongoose
const schema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  claimant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, required: true, trim: true, minlength: 20, maxlength: 500 },
  status: {
    type: String, required: true, default: 'pending',
    enum: ['pending', 'accepted', 'declined', 'withdrawn'],
  },
}, { timestamps: true })

schema.index({ project: 1, claimant: 1 }, {
  unique: true, partialFilterExpression: { status: 'pending' },
})

export default mongoose.model('Claim', schema)
