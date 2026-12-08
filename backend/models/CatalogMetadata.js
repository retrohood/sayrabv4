import mongoose from 'mongoose';

const catalogMetadataSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

export default mongoose.model('CatalogMetadata', catalogMetadataSchema);
