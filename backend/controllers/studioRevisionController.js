import mongoose from 'mongoose';
import StudioRevision from '../models/StudioRevision.js';
import { isDatabaseConnected } from '../utils/demoAuth.js';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const image = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const isImage = (value) => typeof value === 'string' && image.test(value);
const modes = new Set(['mockup', 'cad', 'fabric', 'graphic', 'campaign']);
const brief = 'projectId revisionId title mode time parent prompt paired thumbnail -_id';

function available(req, res) {
  if (isDatabaseConnected(mongoose) && mongoose.isValidObjectId(req.user._id)) return true;
  res.status(503).json({ message: 'Account storage is unavailable. Your design can still be edited on this device.' });
  return false;
}

export async function listStudioRevisions(req, res) {
  if (!available(req, res)) return;
  try {
    const revisions = await StudioRevision.find({ owner: req.user._id }).select(brief).sort({ time: 1 }).lean();
    res.json(revisions);
  } catch {
    res.status(503).json({ message: 'Could not load saved designs. Try again.' });
  }
}

export async function getStudioRevision(req, res) {
  if (!available(req, res)) return;
  const { projectId, revisionId } = req.params;
  try {
    const revision = await StudioRevision.findOne({ owner: req.user._id, projectId, revisionId }).select(`${brief} content`).lean();
    if (!revision) return res.status(404).json({ message: 'Design version not found.' });
    res.json(revision);
  } catch {
    res.status(503).json({ message: 'Could not open this saved design. Try again.' });
  }
}

export async function saveStudioRevision(req, res) {
  if (!available(req, res)) return;
  const { projectId, revisionId } = req.params;
  const { title, mode, time, parent, prompt, paired, thumbnail, content } = req.body || {};
  const { image: preview, baseImage, layers = [], specs = [], spin } = content || {};
  const validLayers = Array.isArray(layers) && layers.length <= 32 && layers.every((layer) =>
    uuid.test(layer?.id) && typeof layer.name === 'string' && layer.name.length <= 240 && isImage(layer.image) &&
    [layer.x, layer.y, layer.width].every((value) => Number.isFinite(value) && value >= 0 && value <= 1) &&
    Number.isFinite(layer.rotation) && typeof layer.hidden === 'boolean');
  if (!uuid.test(projectId) || !uuid.test(revisionId) || (parent && !uuid.test(parent)) ||
      typeof title !== 'string' || !title.trim() || title.length > 160 || !modes.has(mode) ||
      typeof time !== 'string' || !Number.isFinite(Date.parse(time)) || typeof prompt !== 'string' || prompt.length > 3000 ||
      typeof paired !== 'boolean' || !isImage(thumbnail) || thumbnail.length > 150_000 ||
      !isImage(preview) || (baseImage && !isImage(baseImage)) || !validLayers || (layers.length && !baseImage) ||
      !Array.isArray(specs) || specs.length > 100 || (spin && (!Array.isArray(spin) || spin.length !== 8 || !spin.every(isImage)))) {
    return res.status(400).json({ message: 'The design version contains invalid images or layer data.' });
  }
  const identity = { owner: req.user._id, projectId, revisionId };
  const record = {
    title, mode, time: new Date(time).toISOString(), parent, prompt, paired, thumbnail,
    content: { image: preview, baseImage, layers, specs, spin },
  };
  try {
    await StudioRevision.updateOne(identity, { $setOnInsert: record }, { upsert: true, timestamps: { updatedAt: false } });
    res.sendStatus(204);
  } catch (error) {
    if (error.code === 11000 && await StudioRevision.exists(identity).catch(() => false)) return res.sendStatus(204);
    res.status(503).json({ message: 'The design version could not be saved. Try again.' });
  }
}
