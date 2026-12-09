import mongoose from 'mongoose';

const studioRevisionSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  projectId: { type: String, required: true },
  revisionId: { type: String, required: true },
  title: { type: String, required: true },
  mode: { type: String, required: true },
  time: { type: String, required: true },
  parent: String,
  prompt: String,
  paired: Boolean,
  thumbnail: String,
  content: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

studioRevisionSchema.index({ owner: 1, projectId: 1, revisionId: 1 }, { unique: true });
studioRevisionSchema.index({ owner: 1, time: -1 });

export default mongoose.model('StudioRevision', studioRevisionSchema);
