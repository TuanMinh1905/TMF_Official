import express from 'express';
import mongoose from 'mongoose';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../src/config/env.js';
import Product from '../src/models/Product.js';
import Order from '../src/models/Order.js';
import orderRoutes from '../src/routes/orderRoutes.js';
import { createOrder } from '../src/controllers/orderController.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const MAIN_PORT = 5099;
const CRASH_PORT = 5098;
const TEST_EMAIL_PREFIX = 'repro-v1-';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseCasesToRun() {
  const caseFlag = process.argv.find((arg) => arg.startsWith('--case='));
  if (!caseFlag) return [1, 2, 3];

  const value = caseFlag.split('=')[1];
  if (!['1', '2', '3'].includes(value)) {
    console.error(`[Error] Tham so --case="${value}" khong hop le. Chi ho tro --case=1, --case=2, --case=3.`);
    process.exit(1);
  }
  return [Number(value)];
}

// ============================================================================
// CHE DO CHILD SERVER (--crash-server): Chay POST /api/orders THAT cua Baseline V1
// ============================================================================
async function runCrashServer() {
  process.env.ENABLE_ASYNC_INFRA = 'false';
  process.env.ORDER_PROCESS_DELAY_MS = '1500';
  process.env.SIMULATE_EMAIL_ERROR = 'false';

  await mongoose.connect(config.mongoUri);

  const app = express();
  app.use(express.json());
  app.use('/api/orders', orderRoutes);
  app.use(errorHandler);

  let signaled = false;
  const watcher = setInterval(async () => {
    if (signaled) return;
    const processingOrder = await Order.findOne({
      customerEmail: `${TEST_EMAIL_PREFIX}crash@tmf.local`,
      status: 'processing',
    }).sort({ createdAt: -1 });
    if (processingOrder) {
      signaled = true;
      clearInterval(watcher);
      process.stdout.write(`READY_TO_CRASH:${processingOrder._id.toString()}\n`);
    }
  }, 15);

  app.listen(CRASH_PORT, () => {
    process.stdout.write('CRASH_SERVER_READY\n');
  });
}

// ============================================================================
// CHE DO CHINH: Tai hien 3 loi thuc te TREN CODE BASELINE V1 THAT (Khong Queue)
// ============================================================================
async function runMain() {
  const casesToRun = parseCasesToRun();
  const modeLabel =
    casesToRun.length === 3
      ? 'TẤT CẢ 3 KỊCH BẢN (--case=1,2,3)'
      : `CHỈ KỊCH BẢN ${casesToRun[0]} (--case=${casesToRun[0]})`;

  console.log('========================================================================');
  console.log('  TÁI HIỆN LỖI THỰC TẾ TRÊN BASELINE V1 — VẤN ĐỀ 2: QUEUE & WORKER');
  console.log(`  Chế độ chạy: ${modeLabel}`);
  console.log('  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md');
  console.log('========================================================================\n');

  await mongoose.connect(config.mongoUri);
  console.log(`[DB] Đã kết nối MongoDB thật: ${config.mongoUri}`);

  const sampleProduct = await Product.findOne({ name: 'Áo thun Boxy Cotton' }) || await Product.findOne();
  if (!sampleProduct) {
    throw new Error('Collection products dang rong. Hay chay `npm run seed` truoc.');
  }
  const testSize = 'M';
  const initialStockM = Number(sampleProduct.stock.get(testSize) || 0);
  if (initialStockM < 12) {
    throw new Error(`Ton kho size ${testSize} cua "${sampleProduct.name}" qua thap (${initialStockM}). Hay chay \`npm run seed\`.`);
  }
  console.log(`[DB] Sản phẩm mẫu thật: "${sampleProduct.name}" | Size ${testSize} tồn kho ban đầu: ${initialStockM} | Giá: ${sampleProduct.price.toLocaleString('vi-VN')}đ\n`);

  const app = express();
  app.use(express.json());

  // Route THAT cua Baseline V1
  app.use('/api/orders', orderRoutes);

  // Route mo phong 1 kenh xu ly kho/SMTP tuan tu (1000ms/don) goi TRUC TIEP createOrder THAT
  let smtpWarehouseChain = Promise.resolve();
  app.post('/api/orders-serial-channel', (req, res, next) => {
    smtpWarehouseChain = smtpWarehouseChain
      .then(() => createOrder(req, res, next))
      .catch(next);
  });

  app.use(errorHandler);

  let server;
  let crashChild = null;

  try {
    server = await new Promise((resolve) => {
      const s = app.listen(MAIN_PORT, () => resolve(s));
    });
    console.log(`[API] Server Baseline V1 thật đang chạy tại http://localhost:${MAIN_PORT} (ENABLE_ASYNC_INFRA=false)\n`);

    // ------------------------------------------------------------------------
    // KỊCH BẢN 1: 1 khách OK nhưng đông khách bị nghẽn checkout đồng bộ
    // ------------------------------------------------------------------------
    if (casesToRun.includes(1)) {
      process.env.ORDER_PROCESS_DELAY_MS = '1000';
      process.env.SIMULATE_EMAIL_ERROR = 'false';

      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 1: Nghẽn Checkout khi đông khách (Xử lý đồng bộ trong API)');
      console.log('------------------------------------------------------------------------');

      // 1A. Chay voi 1 khach binh thuong -> Chuc nang co ban chay HOAN HAO
      const tSingle = Date.now();
      const singleRes = await fetch(`http://localhost:${MAIN_PORT}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Khach Don Le',
          customerEmail: `${TEST_EMAIL_PREFIX}single@tmf.local`,
          customerPhone: '0900000001',
          shippingAddress: { city: 'TP.HCM', ward: 'Ben Nghe', address: '1 Le Loi' },
          paymentMethod: 'COD',
          items: [{ productId: sampleProduct._id, name: sampleProduct.name, size: testSize, qty: 1 }],
        }),
      });
      const singleJson = await singleRes.json();
      const singleMs = Date.now() - tSingle;
      console.log(`[1 khách] HTTP ${singleRes.status} | #${singleJson.data.orderNumber} | status: "${singleJson.data.status}" | emailSent: ${singleJson.data.emailSent} | chờ: ${singleMs}ms`);
      console.log('          -> Với 1 khách, Baseline V1 chạy hoàn chỉnh (đã trừ kho + gửi email), nhưng phải đứng chờ ~1s mới trả response!\n');

      // 1B. 10 khach dat mua cung luc qua 1 kenh kho/SMTP dong bo (1000ms/don)
      console.log('[10 khách cùng lúc] Gửi đồng loạt 10 request tại t = 0ms qua POST /api/orders-serial-channel...');
      const tStart = Date.now();
      const requests = Array.from({ length: 10 }, (_, idx) => {
        const customerIndex = idx + 1;
        const reqStart = Date.now();
        return fetch(`http://localhost:${MAIN_PORT}/api/orders-serial-channel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: `Khach Hang #${customerIndex}`,
            customerEmail: `${TEST_EMAIL_PREFIX}bulk-${customerIndex}@tmf.local`,
            customerPhone: '0900000002',
            shippingAddress: { city: 'TP.HCM', ward: 'Ben Nghe', address: `${customerIndex} Le Loi` },
            paymentMethod: 'COD',
            items: [{ productId: sampleProduct._id, name: sampleProduct.name, size: testSize, qty: 1 }],
          }),
        }).then(async (r) => {
          const json = await r.json();
          const duration = Date.now() - reqStart;
          console.log(
            `  [Khách #${String(customerIndex).padStart(2, '0')}] HTTP ${r.status} | status: "${json.data.status}" | emailSent: ${json.data.emailSent} | Thời gian chờ: ${duration}ms (${(duration / 1000).toFixed(2)}s)`,
          );
          return duration;
        });
      });

      const durations = await Promise.all(requests);
      const totalWall = Date.now() - tStart;
      const minMs = Math.min(...durations);
      const maxMs = Math.max(...durations);
      const avgMs = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);

      console.log('\nThống kê độ trễ Checkout (Baseline V1 đồng bộ):');
      console.log(`  - Nhanh nhất (Khách #1):   ${minMs}ms (~${(minMs / 1000).toFixed(1)}s)`);
      console.log(`  - Trung bình:              ${avgMs}ms (~${(avgMs / 1000).toFixed(1)}s)`);
      console.log(`  - Chậm nhất (Khách #10):   ${maxMs}ms (~${(maxMs / 1000).toFixed(1)}s)`);
      console.log(`  - Tổng thời gian xả 10 đơn: ${totalWall}ms`);
      console.log(`❌ KẾT LUẬN LỖI 2.1: Chức năng cơ bản đúng nhưng API bị nghẽn tuyến tính! Khách #10 phải chờ ~${(maxMs / 1000).toFixed(1)}s; nếu 1,000 khách mua cùng lúc, người cuối chờ ~1,000 giây (~16.7 phút) -> Timeout toàn tập!\n`);
    }

    // ------------------------------------------------------------------------
    // KỊCH BẢN 2: Lỗi dịch vụ phụ (SMTP/Email) kéo sập luôn luồng đặt hàng chính
    // ------------------------------------------------------------------------
    if (casesToRun.includes(2)) {
      process.env.ORDER_PROCESS_DELAY_MS = '50';
      process.env.SIMULATE_EMAIL_ERROR = 'true';

      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 2: Lỗi dịch vụ Email/SMTP kéo sập luôn luồng Đặt hàng (HTTP 500)');
      console.log('------------------------------------------------------------------------');
      const stockBefore = Number((await Product.findById(sampleProduct._id)).stock.get(testSize));
      const failEmail = `${TEST_EMAIL_PREFIX}smtp-fail@tmf.local`;

      const res = await fetch(`http://localhost:${MAIN_PORT}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Khach Gap Loi Email',
          customerEmail: failEmail,
          customerPhone: '0900000003',
          shippingAddress: { city: 'Ha Noi', ward: 'Trang Tien', address: '10 Pho Hue' },
          paymentMethod: 'COD',
          items: [{ productId: sampleProduct._id, name: sampleProduct.name, size: testSize, qty: 1 }],
        }),
      });
      const body = await res.json();
      const stockAfter = Number((await Product.findById(sampleProduct._id)).stock.get(testSize));
      const brokenOrder = await Order.findOne({ customerEmail: failEmail }).sort({ createdAt: -1 });

      console.log(`[Client] POST /api/orders -> HTTP ${res.status} | message: "${body.message}"`);
      console.log(`[DB Kho] Tồn kho "${sampleProduct.name}" (Size ${testSize}): ${stockBefore} -> ${stockAfter} (ĐÃ BỊ TRỪ!)`);
      console.log(`[DB Đơn] #${brokenOrder.orderNumber} | status: "${brokenOrder.status}" | emailSent: ${brokenOrder.emailSent}`);
      console.log('❌ KẾT LUẬN LỖI 2.2: Chỉ vì dịch vụ phụ (SMTP Email) lỗi tạm thời mà khách bị báo lỗi 500, trong khi tồn kho đã bị trừ và đơn bị kẹt nửa chừng ở "processing"!\n');

      process.env.SIMULATE_EMAIL_ERROR = 'false';
    }

    // ------------------------------------------------------------------------
    // KỊCH BẢN 3: Server crash giữa chừng khi đang xử lý đơn đồng bộ
    // ------------------------------------------------------------------------
    if (casesToRun.includes(3)) {
      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 3: Server crash giữa chừng khi đang xử lý đơn (Mất đơn hàng)');
      console.log('------------------------------------------------------------------------');

      const stockBefore = Number((await Product.findById(sampleProduct._id)).stock.get(testSize));
      let crashOrderId = null;

      crashChild = spawn(process.execPath, [__filename, '--crash-server'], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stderrLogs = '';
      crashChild.stderr.on('data', (chunk) => {
        stderrLogs += chunk.toString();
      });

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          crashChild.stdout.off('data', onData);
          crashChild.off('exit', onExit);
          reject(new Error(`Child server khởi động quá lâu. stderr: ${stderrLogs}`));
        }, 10000);
        let buffer = '';
        const onExit = (code) => {
          clearTimeout(timeout);
          crashChild.stdout.off('data', onData);
          reject(new Error(`Child server thoát sớm với code ${code}. stderr: ${stderrLogs}`));
        };
        const onData = (chunk) => {
          buffer += chunk.toString();
          if (buffer.includes('CRASH_SERVER_READY')) {
            clearTimeout(timeout);
            crashChild.stdout.off('data', onData);
            crashChild.off('exit', onExit);
            resolve();
          }
        };
        crashChild.stdout.on('data', onData);
        crashChild.once('exit', onExit);
      });

      console.log(`[Spawn] Child Server Baseline V1 đang chạy tại port ${CRASH_PORT} (PID: ${crashChild.pid})`);

      const killedPromise = new Promise((resolve) => {
        let buf = '';
        const onData = (chunk) => {
          buf += chunk.toString();
          const match = buf.match(/READY_TO_CRASH:([a-f0-9]+)/i);
          if (match) {
            crashOrderId = match[1];
            crashChild.stdout.off('data', onData);
            console.log(`[Crash Server] Đơn ${crashOrderId} đã trừ kho và chuyển sang "processing" (đang chờ gửi email)...`);
            console.log('[Crash Simulation] Gửi SIGKILL giết đột ngột server (mô phỏng mất điện / crash)!');
            crashChild.kill('SIGKILL');
            resolve();
          }
        };
        crashChild.stdout.on('data', onData);
      });

      let clientErrorMsg = '';
      const fetchPromise = fetch(`http://localhost:${CRASH_PORT}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Khach Crash Test',
          customerEmail: `${TEST_EMAIL_PREFIX}crash@tmf.local`,
          customerPhone: '0900000004',
          shippingAddress: { city: 'Da Nang', ward: 'Hai Chau', address: '5 Bach Dang' },
          paymentMethod: 'COD',
          items: [{ productId: sampleProduct._id, name: sampleProduct.name, size: testSize, qty: 1 }],
        }),
      }).catch((err) => {
        clientErrorMsg = `${err.message}${err.cause ? ` (${err.cause.code || err.cause.message})` : ''}`;
        return null;
      });

      await Promise.all([killedPromise, fetchPromise]);
      console.log(`[Client] Request đặt hàng bị đứt giữa chừng: "${clientErrorMsg || 'Connection closed'}"`);

      console.log('[Recovery] Đợi 2 giây mô phỏng server đã khởi động lại (không có Redis Queue)...');
      await sleep(2000);

      const stuckOrder = await Order.findById(crashOrderId);
      const stockAfter = Number((await Product.findById(sampleProduct._id)).stock.get(testSize));
      console.log(`[DB Kho] Tồn kho "${sampleProduct.name}" (Size ${testSize}): ${stockBefore} -> ${stockAfter} (ĐÃ BỊ TRỪ!)`);
      console.log(`[DB Đơn] #${stuckOrder.orderNumber} | status: "${stuckOrder.status}" | emailSent: ${stuckOrder.emailSent}`);
      console.log(`❌ KẾT LUẬN LỖI 2.3: Không có Redis Queue giữ job -> Sau restart, không ai biết đơn #${stuckOrder.orderNumber} đang gửi email dở. Đơn kẹt ở "processing" VĨNH VIỄN và tồn kho bị trừ!\n`);
    }
  } finally {
    if (crashChild && !crashChild.killed) {
      crashChild.kill('SIGKILL');
    }
    const deleted = await Order.deleteMany({ customerEmail: new RegExp(`^${TEST_EMAIL_PREFIX}`) });
    const freshProduct = await Product.findById(sampleProduct._id);
    if (freshProduct) {
      freshProduct.stock.set(testSize, initialStockM);
      freshProduct.markModified('stock');
      await freshProduct.save();
    }
    console.log('------------------------------------------------------------------------');
    console.log(`[Cleanup] Đã xóa ${deleted.deletedCount} đơn test (${TEST_EMAIL_PREFIX}*) và khôi phục tồn kho "${sampleProduct.name}" Size ${testSize} = ${initialStockM}.`);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    console.log('[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!');
    console.log('========================================================================');
  }
}

if (process.argv.includes('--crash-server')) {
  runCrashServer().catch((err) => {
    console.error('[Crash Server Error]', err);
    process.exit(1);
  });
} else {
  runMain().catch((err) => {
    console.error('[Repro Error]', err);
    process.exit(1);
  });
}
