import mongoose from 'mongoose';
import Techpack from '../models/Techpack.js';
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
    if (!isDatabaseConnected(mongoose)) {
      return res.status(201).json(inMemoryDB.techpacks.create(payload));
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
    if (!isDatabaseConnected(mongoose)) {
      techpack = inMemoryDB.techpacks.findOne({ _id: req.params.id });
      if (!techpack) return res.status(404).json({ message: 'Tech pack not found.' });
      if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
      return res.json(inMemoryDB.techpacks.update(req.params.id, updates));
    }
    techpack = await Techpack.findById(req.params.id);
    if (!techpack) return res.status(404).json({ message: 'Tech pack not found.' });
    if (!isOwner(techpack, req.user._id)) return res.status(403).json({ message: 'Not authorized.' });
    Object.assign(techpack, updates);
    await techpack.save();
    res.json(techpack);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
