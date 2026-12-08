import mongoose from 'mongoose';

const mockupShareSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  owner: { type: String, required: true, index: true },
  name: { type: String, required: true },
  image: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export default mongoose.model('MockupShare', mockupShareSchema);
