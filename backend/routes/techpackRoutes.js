import express from 'express';
import { createMyTechpack, getMyTechpacks, updateMyTechpack } from '../controllers/techpackController.js';
import { protect, requireFundraiser } from '../middleware/auth.js';

const router = express.Router();

router.get('/my', protect, requireFundraiser, getMyTechpacks);
router.post('/', protect, requireFundraiser, createMyTechpack);
router.patch('/:id', protect, requireFundraiser, updateMyTechpack);

export default router;
