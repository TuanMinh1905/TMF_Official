import dotenv from 'dotenv';
import express from 'express';
import mongoose from 'mongoose';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import Product from '../src/models/Product.js';
import Order from '../src/models/Order.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tmf';
const MAIN_PORT = 5099;
const CRASH_PORT = 5098;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ============================================================================
// CHẾ ĐỘ CHILD SERVER (--crash-server): Giả lập server crash giữa chừng ở Kịch bản 3
// ============================================================================
async function runCrashServer() {
  await mongoose.connect(MONGO_URI);

  const app = express();
  app.use(express.json());

  app.post('/api/orders-crash', async (req, res, next) => {
    try {
      const { productId, productName, price } = req.body;
      const order = await Order.create({
        orderNumber: `DEMO-ISSUE2-CRASH-${Date.now()}`,
        items: [{ productId, name: productName, size: 'M', qty: 1, price }],
        customerName: 'Khach Crash Test',
        customerEmail: 'crash-test@tmf.local',
        customerPhone: '0900000003',
        totalAmount: price,
        status: 'pending',
      });

      order.status = 'processing';
      await order.save();

      // Báo cho parent process biết đơn đang ở trạng thái processing để gửi SIGKILL
      process.stdout.write(`READY_TO_CRASH:${order._id.toString()}\n`);

      // Giả lập đang kiểm hàng & đóng gói mất 1.5s
      await sleep(1500);

      order.status = 'completed';
      await order.save();
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  });

  app.listen(CRASH_PORT, () => {
    process.stdout.write(`CRASH_SERVER_READY\n`);
  });
}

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
// CHẾ ĐỘ CHÍNH: Chạy kịch bản tái hiện lỗi của Vấn đề 2 (Không có Queue & Worker)
// ============================================================================
async function runMain() {
  const casesToRun = parseCasesToRun();
  const modeLabel = casesToRun.length === 3 ? 'TẤT CẢ 3 KỊCH BẢN (--case=1,2,3)' : `CHỈ KỊCH BẢN ${casesToRun[0]} (--case=${casesToRun[0]})`;

  console.log('========================================================================');
  console.log('  TÁI HIỆN LỖI THỰC TẾ — VẤN ĐỀ 2: KHÔNG CÓ QUEUE & WORKER (TMF)');
  console.log(`  Chế độ chạy: ${modeLabel}`);
  console.log('  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md');
  console.log('========================================================================\n');

  await mongoose.connect(MONGO_URI);
  console.log(`[DB] Đã kết nối MongoDB thật: ${MONGO_URI}`);

  const sampleProduct = await Product.findOne();
  if (!sampleProduct) {
    throw new Error('Collection products đang rỗng. Hãy chạy `npm run seed` trước.');
  }
  console.log(`[DB] Sử dụng sản phẩm mẫu thật: "${sampleProduct.name}" (${sampleProduct.price.toLocaleString('vi-VN')}đ)\n`);

  // Trạng thái theo dõi trong bộ nhớ (không có Redis Queue)
  let emailSentNoWorker = 0;
  let emailSentSync = 0;
  let cashierBusyChain = Promise.resolve();

  const app = express();
  app.use(express.json());

  // Endpoint 1: Code "TRƯỚC Giai đoạn 2" — Tạo Order pending rồi trả 201, không có Queue/Worker
  app.post('/api/orders-no-worker', async (req, res, next) => {
    try {
      const { customerName, customerEmail } = req.body;
      const order = await Order.create({
        orderNumber: `DEMO-ISSUE2-PENDING-${Date.now()}`,
        items: [{
          productId: sampleProduct._id,
          name: sampleProduct.name,
          size: 'M',
          qty: 1,
          price: sampleProduct.price,
        }],
        customerName: customerName || 'Khach Hang 1',
        customerEmail: customerEmail || 'khach1@tmf.local',
        customerPhone: '0900000001',
        totalAmount: sampleProduct.price,
        status: 'pending',
      });

      // Không đẩy queue, không có worker xử lý tiếp
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  });

  // Endpoint 2: "Thu ngân tự vào kho làm mọi thứ" — Xử lý đồng bộ tuần tự 1000ms/đơn
  app.post('/api/orders-sync', (req, res, next) => {
    const { index, customerName, customerEmail } = req.body;

    // Thu ngân chỉ có 1 người: phải đóng gói xong đơn trước mới nhận đơn sau
    cashierBusyChain = cashierBusyChain
      .then(async () => {
        const order = await Order.create({
          orderNumber: `DEMO-ISSUE2-SYNC-${String(index).padStart(2, '0')}-${Date.now()}`,
          items: [{
            productId: sampleProduct._id,
            name: sampleProduct.name,
            size: 'L',
            qty: 1,
            price: sampleProduct.price,
          }],
          customerName,
          customerEmail,
          customerPhone: '0900000002',
          totalAmount: sampleProduct.price,
          status: 'pending',
        });

        order.status = 'processing';
        await order.save();

        // Giả lập thu ngân tự vào kho lấy đồ, kiểm size & đóng gói (1000ms)
        await sleep(1000);

        order.status = 'completed';
        await order.save();

        // Giả lập thu ngân nhắn tin/gửi mail xong mới quay lại quầy
        emailSentSync += 1;

        res.status(201).json({ success: true, data: order });
      })
      .catch(next);
  });

  app.get('/api/orders/:id', async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.id);
      if (!order) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
      }
      res.json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  });

  let server;
  let crashChild = null;

  try {
    server = await new Promise((resolve) => {
      const s = app.listen(MAIN_PORT, () => resolve(s));
    });
    console.log(`[API] Server mô phỏng trạng thái TRƯỚC Giai đoạn 2 đang chạy tại http://localhost:${MAIN_PORT}\n`);

    // ------------------------------------------------------------------------
    // KỊCH BẢN 1: Không có Queue & Worker -> Đơn hàng kẹt "pending" mãi mãi
    // ------------------------------------------------------------------------
    if (casesToRun.includes(1)) {
      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 1: Không có Queue & Worker (Đơn kẹt "pending" mãi mãi)');
      console.log('------------------------------------------------------------------------');
      const t1Start = Date.now();
      const res1 = await fetch(`http://localhost:${MAIN_PORT}/api/orders-no-worker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerName: 'Nguyen Van A', customerEmail: 'vana@tmf.local' }),
      });
      const body1 = await res1.json();
      const order1 = body1.data;
      console.log(`[+${Date.now() - t1Start}ms] POST /api/orders-no-worker -> HTTP ${res1.status}`);
      console.log(`          OrderNumber: ${order1.orderNumber} | status ban đầu: "${order1.status}"`);

      for (const sec of [1, 2, 3]) {
        await sleep(1000);
        const checkRes = await fetch(`http://localhost:${MAIN_PORT}/api/orders/${order1._id}`);
        const checkBody = await checkRes.json();
        console.log(`[+${sec * 1000}ms] GET /api/orders/${order1._id} -> status: "${checkBody.data.status}" | emailSent: ${emailSentNoWorker}`);
      }
      console.log(`❌ KẾT LUẬN LỖI 1: Sau 3 giây, đơn ${order1.orderNumber} vẫn kẹt ở "pending" mãi mãi, không bao giờ chuyển "completed" và có ${emailSentNoWorker} email được gửi!\n`);
    }

    // ------------------------------------------------------------------------
    // KỊCH BẢN 2: Thu ngân tự vào kho (Xử lý đồng bộ, 10 khách đặt cùng lúc)
    // ------------------------------------------------------------------------
    if (casesToRun.includes(2)) {
      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 2: Thu ngân tự vào kho (Xử lý đồng bộ — 10 khách đặt cùng lúc)');
      console.log('------------------------------------------------------------------------');
      console.log('Đang gửi đồng loạt 10 request POST /api/orders-sync cùng 1 thời điểm (t = 0ms)...\n');

      const t2Start = Date.now();
      const requests = Array.from({ length: 10 }, (_, idx) => {
        const customerIndex = idx + 1;
        const reqStart = Date.now();
        return fetch(`http://localhost:${MAIN_PORT}/api/orders-sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            index: customerIndex,
            customerName: `Khach Hang #${customerIndex}`,
            customerEmail: `khach${customerIndex}@tmf.local`,
          }),
        }).then(async (r) => {
          const json = await r.json();
          const duration = Date.now() - reqStart;
          const line = {
            customerIndex,
            status: r.status,
            orderNumber: json.data.orderNumber,
            orderStatus: json.data.status,
            duration,
          };
          console.log(
            `  [Khách #${String(customerIndex).padStart(2, '0')}] HTTP ${line.status} | status: "${line.orderStatus}" | Thời gian chờ phản hồi: ${line.duration}ms (${(line.duration / 1000).toFixed(2)}s)`
          );
          return line;
        });
      });

      const results2 = await Promise.all(requests);
      const totalWallTime = Date.now() - t2Start;
      const durations = results2.map((r) => r.duration);
      const minMs = Math.min(...durations);
      const maxMs = Math.max(...durations);
      const avgMs = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);

      console.log('\nThống kê độ trễ API:');
      console.log(`  - Nhanh nhất (Khách #1):  ${minMs}ms (~${(minMs / 1000).toFixed(1)}s)`);
      console.log(`  - Trung bình:             ${avgMs}ms (~${(avgMs / 1000).toFixed(1)}s)`);
      console.log(`  - Chậm nhất (Khách #10):  ${maxMs}ms (~${(maxMs / 1000).toFixed(1)}s)`);
      console.log(`  - Tổng thời gian xả 10 đơn: ${totalWallTime}ms`);
      console.log(`❌ KẾT LUẬN LỖI 2: Khách #10 phải chờ ~${(maxMs / 1000).toFixed(1)}s mới nhận được xác nhận đặt hàng! Nếu 1,000 khách mua cùng lúc, khách cuối phải chờ ~1,000 giây (~16.7 phút) -> Timeout toàn tập!\n`);
    }

    // ------------------------------------------------------------------------
    // KỊCH BẢN 3: Server crash giữa chừng khi không có Queue -> Mất đơn hàng
    // ------------------------------------------------------------------------
    if (casesToRun.includes(3)) {
      console.log('------------------------------------------------------------------------');
      console.log('KỊCH BẢN 3: Server crash giữa chừng khi không có Queue (Mất đơn hàng)');
      console.log('------------------------------------------------------------------------');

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

      console.log(`[Spawn] Child API Server đang chạy tại port ${CRASH_PORT} (PID: ${crashChild.pid})`);

      // Nghe tín hiệu READY_TO_CRASH:<orderId> để bắn SIGKILL đúng lúc đang processing
      const killedPromise = new Promise((resolve) => {
        let buf = '';
        const onData = (chunk) => {
          buf += chunk.toString();
          const match = buf.match(/READY_TO_CRASH:([a-f0-9]+)/i);
          if (match) {
            crashOrderId = match[1];
            crashChild.stdout.off('data', onData);
            console.log(`[Crash Server] Đơn ${crashOrderId} vừa chuyển sang "processing" trong MongoDB...`);
            console.log(`[Crash Simulation] 💥 Gửi SIGKILL giết đột ngột server (mô phỏng mất điện / crash)!`);
            crashChild.kill('SIGKILL');
            resolve();
          }
        };
        crashChild.stdout.on('data', onData);
      });

      let clientErrorMsg = '';
      const fetchPromise = fetch(`http://localhost:${CRASH_PORT}/api/orders-crash`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: sampleProduct._id,
          productName: sampleProduct.name,
          price: sampleProduct.price,
        }),
      }).catch((err) => {
        clientErrorMsg = `${err.message}${err.cause ? ` (${err.cause.code || err.cause.message})` : ''}`;
        return null;
      });

      await Promise.all([killedPromise, fetchPromise]);
      console.log(`[Client] 💥 Request đặt hàng bị đứt giữa chừng: "${clientErrorMsg || 'Connection closed'}"`);

      console.log('[Recovery] Đợi 2 giây mô phỏng server đã khởi động lại (không có Redis Queue)...');
      await sleep(2000);

      const stuckOrder = await Order.findById(crashOrderId);
      console.log(`[DB Check] Truy vấn lại đơn hàng ${crashOrderId} trong MongoDB sau restart:`);
      console.log(`           orderNumber = "${stuckOrder.orderNumber}" | status = "${stuckOrder.status}"`);
      console.log(`❌ KẾT LUẬN LỖI 3: Không có Redis Queue giữ job -> Khi restart, không ai biết đơn ${stuckOrder.orderNumber} đang xử lý dở. Đơn bị kẹt ở "${stuckOrder.status}" VĨNH VIỄN và 0 email được gửi!\n`);
    }
  } finally {
    if (crashChild && !crashChild.killed) {
      crashChild.kill('SIGKILL');
    }
    const deleted = await Order.deleteMany({ orderNumber: /^DEMO-ISSUE2-/ });
    console.log('------------------------------------------------------------------------');
    console.log(`[Cleanup] Đã dọn dẹp ${deleted.deletedCount} đơn hàng test (prefix DEMO-ISSUE2-) khỏi MongoDB.`);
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

