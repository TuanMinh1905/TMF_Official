import { Router } from 'express';
import {
  createOrder,
  getOrders,
  getOrder,
  updateOrderStatus,
  cancelOrder,
} from '../controllers/orderController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.get('/', optionalAuth, getOrders);
router.post('/', optionalAuth, createOrder);
router.get('/:id', getOrder);
router.patch('/:id/status', updateOrderStatus);
router.patch('/:id/cancel', cancelOrder);

export default router;
