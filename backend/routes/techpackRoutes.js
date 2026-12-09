import express from 'express';
import { archiveMyTechpack, createMyTechpack, getMyTechpacks, readMySizeChart, updateMyTechpack } from '../controllers/techpackController.js';
import { authorize, protect } from '../middleware/auth.js';
import { MANAGER_ROLES } from '../constants/index.js';

const router = express.Router();
const requireWorkspaceFundraiser = authorize(...MANAGER_ROLES);

router.get('/my', protect, requireWorkspaceFundraiser, getMyTechpacks);
router.post('/size-chart/read', protect, requireWorkspaceFundraiser, readMySizeChart);
router.post('/', protect, requireWorkspaceFundraiser, createMyTechpack);
router.patch('/:id', protect, requireWorkspaceFundraiser, updateMyTechpack);
router.delete('/:id', protect, requireWorkspaceFundraiser, archiveMyTechpack);

export default router;
