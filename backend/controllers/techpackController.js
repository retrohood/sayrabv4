import mongoose from 'mongoose';
import Techpack from '../models/Techpack.js';
import Upload from '../models/Upload.js';
import { isDatabaseConnected } from '../utils/demoAuth.js';
import { inMemoryDB } from '../utils/inMemoryDB.js';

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

export const getMyTechpacks = async (req, res) => {
  try {
    if (!isDatabaseConnected(mongoose)) {
      return res.json(inMemoryDB.techpacks.find({ designer: req.user._id }));
    }
    const techpacks = await Techpack.find({ designer: req.user._id }).sort({ updatedAt: -1 });
    res.json(techpacks);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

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
    if (!connected) {
      const existing = key && inMemoryDB.techpacks.find({ designer: req.user._id }).find((item) => item.workspaceCreationKey === key);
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
      if (!techpack) return res.status(404).json({ message: 'Tech pack not found.' });
      if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
      if (!await ownsWorkflowUploads(updates, req.user._id, false)) {
        return res.status(400).json({ message: 'One of the files is unavailable in your uploads.' });
      }
      return res.json(inMemoryDB.techpacks.update(req.params.id, updates));
    }
    techpack = await Techpack.findById(req.params.id);
    if (!techpack) return res.status(404).json({ message: 'Tech pack not found.' });
    if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
    if (!await ownsWorkflowUploads(updates, req.user._id, true)) {
      return res.status(400).json({ message: 'One of the files is unavailable in your uploads.' });
    }
    Object.assign(techpack, updates);
    await techpack.save();
    res.json(techpack);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
