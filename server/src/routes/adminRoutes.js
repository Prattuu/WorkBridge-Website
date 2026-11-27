import express from 'express';
import { getLiveAdminDashboard, allocateWorkerToJob } from '../controllers/adminController.js';

const router = express.Router();

router.get('/live-dashboard', getLiveAdminDashboard);
router.post('/allocate', allocateWorkerToJob);

export default router;
