import mongoose from 'mongoose';
import Techpack from '../models/Techpack.js';
import Upload from '../models/Upload.js';
import StudioRevision from '../models/StudioRevision.js';
import { isDatabaseConnected } from '../utils/demoAuth.js';
import { inMemoryDB } from '../utils/inMemoryDB.js';
import { extractSizeChart } from '../services/geminiTechPackService.js';

const editableFields = [
  'title', 'collectionName', 'category', 'styleName', 'sku', 'barcodes', 'description',
  'previewImages', 'files', 'measurements', 'materials', 'brandSpec',
];

const pickEditableFields = (body = {}) => Object.fromEntries(
  editableFields.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]])
);

const isOwner = (techpack, userId) => String(techpack?.designer?._id || techpack?.designer || '') === String(userId);

function workflowUploadIds(value, ids = new Set()) {
  if (!value || typeof value !== 'object') return ids;
  if (typeof value.uploadId === 'string') ids.add(value.uploadId);
  for (const child of Object.values(value)) workflowUploadIds(child, ids);
  return ids;
}

async function ownsWorkflowUploads(fields, owner, connected) {
  const ids = [...workflowUploadIds(fields.brandSpec?.workflow)];
  if (!ids.length) return true;
  if (!connected) {
    const owned = new Set(inMemoryDB.uploads.find({ owner }).map((file) => String(file._id)));
    return ids.every((id) => owned.has(id));
  }
  if (!ids.every((id) => mongoose.isValidObjectId(id))) return false;
  return await Upload.countDocuments({ _id: { $in: ids }, owner }) === ids.length;
}

async function ownsMockupSource(source, owner) {
  if (!source) return true;
  const { projectId, revisionId } = source;
  return typeof projectId === 'string' && typeof revisionId === 'string' &&
    Boolean(await StudioRevision.exists({ owner, projectId, revisionId }));
}

export const getMyTechpacks = async (req, res) => {
  try {
    if (!isDatabaseConnected(mongoose)) {
      return res.json(inMemoryDB.techpacks.find({ designer: req.user._id }).filter((item) => !item.workspaceArchivedAt));
    }
    const techpacks = await Techpack.find({ designer: req.user._id, workspaceArchivedAt: { $exists: false } }).sort({ updatedAt: -1 });
    res.json(techpacks);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export async function readMySizeChart(req, res) {
  const { uploadId } = req.body || {};
  const owner = req.user._id;
  const connected = isDatabaseConnected(mongoose);
  try {
    const file = connected
      ? mongoose.isValidObjectId(uploadId) && await Upload.findOne({ _id: uploadId, owner }).select('url').lean()
      : inMemoryDB.uploads.find({ owner }).find(({ _id }) => _id === uploadId);
    if (!file) return res.status(404).json({ message: 'Size chart image not found.' });
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(file.url);
    if (!match || match[2].length > 5_600_000) return res.status(400).json({ message: 'Choose a PNG, JPEG, or WebP image up to 4 MB.' });
    const chart = await extractSizeChart({ mimeType: match[1], fileData: match[2] });
    return res.json({ chart });
  } catch {
    return res.status(503).json({ message: 'The chart reader is unavailable. Your image can be saved with manually entered measurements.' });
  }
}

export const createMyTechpack = async (req, res) => {
  try {
    const fields = pickEditableFields(req.body);
    const key = req.body?.creationKey;
    if (key !== undefined && (typeof key !== 'string' || !/^[a-f0-9-]{36}$/i.test(key))) {
      return res.status(400).json({ message: 'Invalid draft creation key.' });
    }
    if (!String(fields.title || '').trim() || !String(fields.styleName || '').trim()) {
      return res.status(400).json({ message: 'Product name and style are required.' });
    }
    const payload = {
      ...fields,
      title: String(fields.title).trim(),
      styleName: String(fields.styleName).trim(),
      designer: req.user._id,
      status: 'draft',
      version: '1.0',
    };
    const connected = isDatabaseConnected(mongoose);
    if (!await ownsWorkflowUploads(fields, req.user._id, connected)) {
      return res.status(400).json({ message: 'One of the files is unavailable in your uploads.' });
    }
    if (connected && !await ownsMockupSource(fields.brandSpec?.workflow?.mockupStudioSource, req.user._id)) {
      return res.status(400).json({ message: 'The selected Studio version is unavailable in your account.' });
    }
    if (!connected) {
      const existing = key && inMemoryDB.techpacks.find({ designer: req.user._id }).find((item) => !item.workspaceArchivedAt && item.workspaceCreationKey === key);
      return res.status(existing ? 200 : 201).json(existing || inMemoryDB.techpacks.create({
        ...payload, ...(key ? { workspaceCreationKey: key } : {}),
      }));
    }
    if (key) {
      const identity = { designer: req.user._id, workspaceCreationKey: key };
      try {
        const now = new Date();
        const draft = await Techpack.findOneAndUpdate(identity, { $setOnInsert: { ...payload, createdAt: now, updatedAt: now } }, {
          new: true, upsert: true, runValidators: true, timestamps: false,
        });
        return res.status(200).json(draft);
      } catch (error) {
        if (error.code !== 11000) throw error;
        const draft = await Techpack.findOne(identity);
        if (!draft) throw error;
        return res.status(200).json(draft);
      }
    }
    const techpack = await Techpack.create(payload);
    res.status(201).json(techpack);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const updateMyTechpack = async (req, res) => {
  try {
    const updates = pickEditableFields(req.body);
    let techpack;
    const connected = isDatabaseConnected(mongoose);
    if (!connected) {
      techpack = inMemoryDB.techpacks.findOne({ _id: req.params.id });
      if (!techpack || techpack.workspaceArchivedAt) return res.status(404).json({ message: 'Tech pack not found.' });
      if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
      if (!await ownsWorkflowUploads(updates, req.user._id, false)) {
        return res.status(400).json({ message: 'One of the files is unavailable in your uploads.' });
      }
      return res.json(inMemoryDB.techpacks.update(req.params.id, updates));
    }
    techpack = await Techpack.findOne({ _id: req.params.id, workspaceArchivedAt: { $exists: false } });
    if (!techpack) return res.status(404).json({ message: 'Tech pack not found.' });
    if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
    if (!await ownsWorkflowUploads(updates, req.user._id, true)) {
      return res.status(400).json({ message: 'One of the files is unavailable in your uploads.' });
    }
    const original = techpack.brandSpec?.workflow?.mockupStudioSource;
    const source = updates.brandSpec?.workflow?.mockupStudioSource;
    if ((source?.projectId !== original?.projectId || source?.revisionId !== original?.revisionId) &&
        !await ownsMockupSource(source, req.user._id)) {
      return res.status(400).json({ message: 'The selected Studio version is unavailable in your account.' });
    }
    const updated = await Techpack.findOneAndUpdate({
      _id: techpack._id, designer: req.user._id, workspaceArchivedAt: { $exists: false },
      ...(req.body.updatedAt ? { updatedAt: req.body.updatedAt } : {}),
    }, { $set: updates }, { new: true, runValidators: true });
    if (!updated) return res.status(409).json({ message: 'This draft changed in another session. Reopen it before saving.' });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export async function archiveMyTechpack(req, res) {
  const owner = req.user._id;
  const criteria = { _id: req.params.id, designer: owner, status: 'draft', workspaceArchivedAt: { $exists: false } };
  try {
    if (!isDatabaseConnected(mongoose)) {
      const record = inMemoryDB.techpacks.findOne({ _id: req.params.id, designer: owner });
      if (!isOwner(record, owner) || record.status !== 'draft' || record.workspaceArchivedAt) return res.status(404).json({ message: 'Draft not found.' });
      inMemoryDB.techpacks.update(req.params.id, { workspaceArchivedAt: new Date().toISOString(), workspaceCreationKey: null });
    } else {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Draft not found.' });
      const result = await Techpack.updateOne(criteria, { $set: { workspaceArchivedAt: new Date() }, $unset: { workspaceCreationKey: 1 } });
      if (!result.matchedCount) return res.status(404).json({ message: 'Draft not found.' });
    }
    return res.sendStatus(204);
  } catch {
    return res.status(503).json({ message: 'The draft could not be archived. Try again.' });
  }
}
