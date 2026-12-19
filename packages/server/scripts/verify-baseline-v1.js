import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { config } from '../src/config/env.js';
import authRoutes from '../src/routes/authRoutes.js';
import productRoutes from '../src/routes/productRoutes.js';
import cartRoutes from '../src/routes/cartRoutes.js';
import orderRoutes from '../src/routes/orderRoutes.js';
import statsRoutes from '../src/routes/statsRoutes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import User from '../src/models/User.js';
import Order from '../src/models/Order.js';
import Cart from '../src/models/Cart.js';
import Product from '../src/models/Product.js';

const PORT = 5097;
const BASE_URL = `http://localhost:${PORT}`;
const TEST_EMAIL = `verify-v1-${Date.now()}@tmf.local`;
const TEST_SESSION = `verify_session_${Date.now()}`;

function createApp() {
  const app = express();
  app.use(express.json());
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      message: 'TMF API hoat dong',
      mode: config.enableAsyncInfra ? 'async-infra' : 'baseline-v1',
      sandbox: config.sandboxMode,
      crons: null,
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/stats', statsRoutes);
  app.use(errorHandler);
  return app;
}

async function reqJson(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function run() {
  console.log('========================================================================');
  console.log('  KIEM CHUNG END-TO-END BASELINE V1 (THUAN MONGODB, KHONG CAN REDIS)');
  console.log('========================================================================\n');

  await mongoose.connect(config.mongoUri);
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(PORT, () => resolve(s));
  });

  let createdProductId = null;
  let createdOrderId = null;
  let testProduct = null;
  let initialStockM = 0;

  try {
    // 1. Health check -> baseline-v1
    const health = await reqJson('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.mode, 'baseline-v1');
    console.log(`[PASS 1/8] GET /api/health -> mode="${health.json.mode}"`);

    // 2. Auth that: register -> login -> me -> update profile
    const reg = await reqJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test User V1', email: TEST_EMAIL, password: 'password123' }),
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.data.token);

    const loginRes = await reqJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: TEST_EMAIL, password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.json.data.token;

    const meRes = await reqJson('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.data.email, TEST_EMAIL);

    const profRes = await reqJson('/api/auth/profile', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: 'Test User Updated',
        phone: '0901234567',
        address: { city: 'TP.HCM', ward: 'Ben Nghe', address: '123 Le Loi' },
      }),
    });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.json.data.name, 'Test User Updated');
    assert.equal(profRes.json.data.address.city, 'TP.HCM');
    console.log('[PASS 2/8] Auth that (register -> login -> me -> update profile) OK');

    // 3. Products & Stock theo size
    const prodRes = await reqJson('/api/products');
    assert.equal(prodRes.status, 200);
    assert.ok(prodRes.json.data.length >= 8);
    testProduct = prodRes.json.data.find((p) => p.stock && Number(p.stock.M) >= 2);
    assert.ok(testProduct, 'Can it nhat 1 san pham co stock.M >= 2');
    initialStockM = Number(testProduct.stock.M);
    assert.ok(testProduct.totalStock > 0);
    console.log(`[PASS 3/8] Products & Stock OK ("${testProduct.name}" | Size M = ${initialStockM}, total = ${testProduct.totalStock})`);

    // 4. Cart DB + chan vuot ton kho
    const addOk = await reqJson('/api/cart', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: TEST_SESSION,
        productId: testProduct._id,
        size: 'M',
        color: testProduct.color,
        qty: 2,
      }),
    });
    assert.equal(addOk.status, 200);
    assert.equal(addOk.json.data.items.length, 1);

    const addOverflow = await reqJson('/api/cart', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: TEST_SESSION,
        productId: testProduct._id,
        size: 'M',
        qty: 9999,
      }),
    });
    assert.equal(addOverflow.status, 400);
    console.log(`[PASS 4/8] Cart DB & chan vuot ton kho OK (400: "${addOverflow.json.message}")`);

    // 5. Checkout dong bo hoan chinh voi coupon FORM10
    const orderRes = await reqJson('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        sessionId: TEST_SESSION,
        customerName: 'Test User Updated',
        customerEmail: TEST_EMAIL,
        customerPhone: '0901234567',
        shippingAddress: { city: 'TP.HCM', ward: 'Ben Nghe', address: '123 Le Loi', note: 'Test V1' },
        paymentMethod: 'COD',
        couponCode: 'FORM10',
      }),
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.json.data;
    createdOrderId = order._id;

    const expectedSubtotal = testProduct.price * 2;
    const expectedShipping = expectedSubtotal >= 699000 ? 0 : 30000;
    const expectedDiscount = Math.round(expectedSubtotal * 0.1);
    const expectedTotal = Math.max(0, expectedSubtotal + expectedShipping - expectedDiscount);

    assert.equal(order.status, 'completed');
    assert.equal(order.emailSent, true);
    assert.equal(order.subtotal, expectedSubtotal);
    assert.equal(order.shippingFee, expectedShipping);
    assert.equal(order.discount, expectedDiscount);
    assert.equal(order.totalAmount, expectedTotal);

    const afterOrderProduct = await Product.findById(testProduct._id);
    assert.equal(Number(afterOrderProduct.stock.get('M')), initialStockM - 2);

    const afterCart = await Cart.findOne({ sessionId: TEST_SESSION });
    assert.equal(afterCart, null);
    console.log(`[PASS 5/8] Checkout dong bo OK (#${order.orderNumber} | status="completed" | emailSent=true | kho M: ${initialStockM} -> ${initialStockM - 2} | cart da xoa)`);

    // 6. Huy don & hoan kho
    const cancelRes = await reqJson(`/api/orders/${createdOrderId}/cancel`, {
      method: 'PATCH',
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.data.status, 'cancelled');

    const restockedProduct = await Product.findById(testProduct._id);
    assert.equal(Number(restockedProduct.stock.get('M')), initialStockM);
    console.log(`[PASS 6/8] Huy don & hoan kho OK (status="cancelled" | kho M: ${initialStockM - 2} -> ${initialStockM})`);

    // 7. Admin CRUD san pham
    const createProd = await reqJson('/api/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Ao Test Baseline V1',
        type: 'Áo thun',
        shape: 'tee',
        color: '#AAB59B',
        price: 199000,
        sizes: ['S', 'M', 'L'],
        stock: { S: 5, M: 7, L: 3 },
      }),
    });
    assert.equal(createProd.status, 201);
    createdProductId = createProd.json.data._id;
    assert.equal(createProd.json.data.totalStock, 15);

    const updateProd = await reqJson(`/api/products/${createdProductId}`, {
      method: 'PUT',
      body: JSON.stringify({
        price: 219000,
        stock: { S: 10, M: 10, L: 10 },
      }),
    });
    assert.equal(updateProd.status, 200);
    assert.equal(updateProd.json.data.price, 219000);
    assert.equal(updateProd.json.data.totalStock, 30);

    const deleteProd = await reqJson(`/api/products/${createdProductId}`, {
      method: 'DELETE',
    });
    assert.equal(deleteProd.status, 200);
    createdProductId = null;
    console.log('[PASS 7/8] Admin CRUD san pham (POST -> PUT -> DELETE) OK');

    // 8. Dashboard stats
    const statsRes = await reqJson('/api/stats/dashboard');
    assert.equal(statsRes.status, 200);
    assert.ok('shipping' in statsRes.json.data.ordersByStatus);
    assert.ok(statsRes.json.data.totalProducts >= 8);
    console.log('[PASS 8/8] GET /api/stats/dashboard OK');

    console.log('\n>>> TAT CA 8/8 TEST BASELINE V1 DEU PASS! KHONG CO LOI REDIS! <<<');
  } finally {
    if (createdOrderId) await Order.findByIdAndDelete(createdOrderId);
    if (createdProductId) await Product.findByIdAndDelete(createdProductId);
    await User.deleteOne({ email: TEST_EMAIL });
    await Cart.deleteMany({ sessionId: TEST_SESSION });
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('[FAIL] verify-baseline-v1:', err);
  process.exit(1);
});

