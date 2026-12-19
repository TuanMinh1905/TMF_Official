import Cart from '../models/Cart.js';
import Order from '../models/Order.js';
import Outbox from '../models/Outbox.js';
import Product from '../models/Product.js';
import { config } from '../config/env.js';
import { sendOrderConfirmationEmail } from '../services/emailService.js';

const VALID_STATUSES = ['pending', 'processing', 'shipping', 'completed', 'cancelled'];

function getAvailableStock(product, size) {
  if (!product?.stock) return 0;
  if (typeof product.stock.get === 'function') {
    return Math.max(0, Number(product.stock.get(size)) || 0);
  }
  return Math.max(0, Number(product.stock[size]) || 0);
}

async function restockOrderItems(order) {
  for (const item of order.items || []) {
    if (!item.productId || !item.size) continue;
    const product = await Product.findById(item.productId);
    if (!product) continue;

    const currentStock = getAvailableStock(product, item.size);
    const qty = Math.max(0, Number(item.qty) || 0);
    product.stock.set(item.size, currentStock + qty);
    product.markModified('stock');
    await product.save();
  }
}

export async function createOrder(req, res, next) {
  try {
    const {
      sessionId,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      paymentMethod = 'COD',
      couponCode = '',
      items: bodyItems,
    } = req.body;

    const cleanName = String(customerName || '').trim();
    const cleanEmail = String(customerEmail || '').trim().toLowerCase();
    const cleanPhone = String(customerPhone || '').trim();

    if (!cleanName || !cleanEmail || !cleanPhone) {
      return res.status(400).json({
        success: false,
        message: 'Vui long nhap day du ho ten, email va so dien thoai',
      });
    }

    let sourceItems = [];
    let cartToDelete = null;
    if (sessionId) {
      const cart = await Cart.findOne({ sessionId });
      if (cart && cart.items.length > 0) {
        sourceItems = cart.items;
        cartToDelete = sessionId;
      }
    }

    if (sourceItems.length === 0 && Array.isArray(bodyItems) && bodyItems.length > 0) {
      sourceItems = bodyItems;
    }

    if (sourceItems.length === 0) {
      return res.status(400).json({ success: false, message: 'Gio hang trong' });
    }

    // Tai san pham that tu MongoDB va kiem tra ton kho (gom theo productId + size)
    const productCache = new Map();
    const requiredByKey = new Map();
    const orderItems = [];

    for (const rawItem of sourceItems) {
      const productId = rawItem.productId?.toString();
      const size = String(rawItem.size || '').trim();
      const qty = Math.floor(Number(rawItem.qty) || 0);

      if (!productId || !size || qty <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Du lieu san pham trong don hang khong hop le',
        });
      }

      let product = productCache.get(productId);
      if (!product) {
        product = await Product.findById(productId);
        if (!product) {
          return res.status(404).json({
            success: false,
            message: `San pham ${rawItem.name || productId} khong ton tai`,
          });
        }
        productCache.set(productId, product);
      }

      const key = `${productId}::${size}`;
      const nextRequired = (requiredByKey.get(key) || 0) + qty;
      const available = getAvailableStock(product, size);
      if (nextRequired > available) {
        return res.status(400).json({
          success: false,
          message: `San pham ${product.name} (Size ${size}) chi con ${available} san pham`,
        });
      }
      requiredByKey.set(key, nextRequired);

      orderItems.push({
        productId: product._id,
        name: product.name,
        size,
        color: rawItem.color || product.color,
        shape: rawItem.shape || product.shape,
        qty,
        price: product.price,
      });
    }

    // Tinh tien chuan tren server
    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const shippingFee = subtotal >= 699000 ? 0 : 30000;
    const normalizedCoupon = String(couponCode || '').trim().toUpperCase();
    const discount = normalizedCoupon === 'FORM10' ? Math.round(subtotal * 0.1) : 0;
    const totalAmount = Math.max(0, subtotal + shippingFee - discount);

    // Tru ton kho tren tung Product
    for (const [key, qtyToDeduct] of requiredByKey.entries()) {
      const [productId, size] = key.split('::');
      const product = productCache.get(productId);
      const available = getAvailableStock(product, size);
      product.stock.set(size, Math.max(0, available - qtyToDeduct));
      product.markModified('stock');
      await product.save();
    }

    const orderNumber = 'TMF-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const validPayment = paymentMethod === 'transfer' ? 'transfer' : 'COD';

    const order = await Order.create({
      orderNumber,
      userId: req.user?.userId || null,
      items: orderItems,
      customerName: cleanName,
      customerEmail: cleanEmail,
      customerPhone: cleanPhone,
      shippingAddress: {
        city: String(shippingAddress?.city || '').trim(),
        ward: String(shippingAddress?.ward || '').trim(),
        address: String(shippingAddress?.address || '').trim(),
        note: String(shippingAddress?.note || '').trim(),
      },
      paymentMethod: validPayment,
      couponCode: discount > 0 ? normalizedCoupon : '',
      subtotal,
      shippingFee,
      discount,
      totalAmount,
      status: 'pending',
    });

    if (!config.enableAsyncInfra) {
      // Baseline V1: xu ly don hang dong bo tron ven trong API (chua dung Redis/Queue/Worker)
      order.status = 'processing';
      await order.save();

      const mailRes = await sendOrderConfirmationEmail(order);
      order.status = 'completed';
      order.emailSent = mailRes.sent;
      order.emailSentAt = mailRes.sentAt;
      await order.save();
    } else {
      // Che do nang cao: ghi Outbox + day job vao BullMQ queue
      await Outbox.create({
        eventType: 'ORDER_CREATED',
        payload: { orderId: order._id, orderNumber, customerEmail: cleanEmail, totalAmount },
      });

      try {
        const { orderQueue } = await import('../queues/orderQueue.js');
        await orderQueue.add('process-order', { orderId: order._id.toString() });
        console.log(`[API] Da day job vao queue cho don ${orderNumber}`);
      } catch (queueErr) {
        console.warn(`[API] Khong the day job vao queue: ${queueErr.message}`);
      }
    }

    if (cartToDelete) {
      await Cart.findOneAndDelete({ sessionId: cartToDelete });
    }

    res.status(201).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

export async function getOrders(req, res, next) {
  try {
    const { email, userId, status } = req.query;
    const filter = {};
    if (email) filter.customerEmail = String(email).trim().toLowerCase();
    if (userId) filter.userId = userId;
    if (status && VALID_STATUSES.includes(status)) filter.status = status;

    const orders = await Order.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

export async function getOrder(req, res, next) {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Khong tim thay don hang' });
    }
    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Trang thai khong hop le. Chi chap nhan: ${VALID_STATUSES.join(', ')}`,
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Khong tim thay don hang' });
    }

    const prevStatus = order.status;
    order.status = status;
    await order.save();

    if (status === 'cancelled' && prevStatus !== 'cancelled') {
      await restockOrderItems(order);
    }

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

export async function cancelOrder(req, res, next) {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Khong tim thay don hang' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Don hang nay da duoc huy truoc do' });
    }
    if (order.status === 'shipping') {
      return res.status(400).json({ success: false, message: 'Don dang giao khong the huy' });
    }

    order.status = 'cancelled';
    await order.save();
    await restockOrderItems(order);

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}
