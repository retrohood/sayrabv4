import mongoose from 'mongoose';

const catalogMediaSchema = new mongoose.Schema({
  sourcePath: { type: String, required: true, unique: true },
  sha256: { type: String, required: true },
  bytes: { type: Number, required: true },
  contentType: { type: String, required: true },
  cloudName: { type: String, required: true },
  publicId: { type: String, required: true },
  secureUrl: { type: String, required: true },
  assetId: String,
  version: Number,
  width: Number,
  height: Number,
}, { timestamps: true });

export default mongoose.model('CatalogMedia', catalogMediaSchema);
