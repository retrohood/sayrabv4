import express from 'express';
import mongoose from 'mongoose';
import CatalogMedia from '../models/CatalogMedia.js';
import CatalogMetadata from '../models/CatalogMetadata.js';
import { isCatalogDeliveryUrl } from '../services/cloudinaryCatalog.js';

const router = express.Router();

router.get('/metadata', async (_req, res) => {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  if (!cloudName || mongoose.connection.readyState !== 1) {
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({ message: 'The catalog is temporarily unavailable.' });
  }

  try {
    const snapshot = await CatalogMetadata.findById(cloudName, 'data -_id').lean();
    if (snapshot) {
      res.set('Cache-Control', 'public, max-age=120');
      return res.json(snapshot.data);
    }
    res.set('Cache-Control', 'no-store');
    return res.status(404).json({ message: 'The catalog has not been published.' });
  } catch {
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({ message: 'The catalog is temporarily unavailable.' });
  }
});

router.get('/', async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    res.set('Cache-Control', 'no-store');
    return res.json({ images: {} });
  }
  try {
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const rows = cloudName ? await CatalogMedia.find({ cloudName }, 'sourcePath secureUrl -_id').lean() : [];
    const images = Object.fromEntries(rows
      .filter(({ sourcePath, secureUrl }) => typeof sourcePath === 'string' && sourcePath.startsWith('/labwearos/') && isCatalogDeliveryUrl(secureUrl, cloudName))
      .map(({ sourcePath, secureUrl }) => [sourcePath, secureUrl]));
    res.set('Cache-Control', 'public, max-age=120');
    return res.json({ images });
  } catch {
    res.set('Cache-Control', 'no-store');
    return res.status(503).json({ message: 'The catalog media index is temporarily unavailable.' });
  }
});

export default router;
