import express from 'express';
import { createMyTechpack, getMyTechpacks, updateMyTechpack } from '../controllers/techpackController.js';
import { authorize, protect } from '../middleware/auth.js';
import { MANAGER_ROLES } from '../constants/index.js';

const router = express.Router();
const requireWorkspaceFundraiser = authorize(...MANAGER_ROLES);

router.get('/my', protect, requireWorkspaceFundraiser, getMyTechpacks);
router.post('/', protect, requireWorkspaceFundraiser, createMyTechpack);
router.patch('/:id', protect, requireWorkspaceFundraiser, updateMyTechpack);

export default router;
