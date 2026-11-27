import express from 'express';
import {
  registerUser,
  loginUser,
  getCurrentUser,
  updateLanguage,
  getWorkersList,
  updateWorkerPortfolio,
  updateWorkerKyc
} from '../controllers/authController.js';

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/me', getCurrentUser);
router.post('/language', updateLanguage);
router.get('/workers', getWorkersList);
router.post('/worker/portfolio', updateWorkerPortfolio);
router.post('/worker/kyc', updateWorkerKyc);

export default router;
