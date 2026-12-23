import { Worker } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import Order from '../models/Order.js';
import { sendOrderConfirmationEmail } from '../services/emailService.js';

// Email Worker — xu ly email tu queue "email-notification"
// Tai su dung sendOrderConfirmationEmail de dong nhat hanh vi voi Baseline V1
export async function processEmailJob(job) {
  const { orderId, orderNumber: jobOrderNumber } = job.data || {};
  const attempt = (job.attemptsMade || 0) + 1;

  let order = null;
  if (orderId) {
    order = await Order.findById(orderId);
    if (!order) {
      throw new Error(`Khong tim thay order: ${orderId}`);
    }
  }

  const targetOrder = order || job.data;
  const label = targetOrder?.orderNumber || jobOrderNumber || orderId || job.id;

  // Idempotent: bo qua neu don da duoc ghi nhan gui email thanh cong
  if (order?.emailSent) {
    const sentAtIso = order.emailSentAt ? new Date(order.emailSentAt).toISOString() : 'unknown';
    console.log(`[Email Worker] ${label} job=${job.id} attempt=${attempt} SKIP (da gui email luc ${sentAtIso})`);
    return {
      email: order.customerEmail,
      orderNumber: order.orderNumber,
      sent: true,
      sentAt: order.emailSentAt,
      skipped: true,
      emailMs: 0,
    };
  }

  const startMs = Date.now();
  console.log(`[Email Worker] ${label} job=${job.id} attempt=${attempt} START (${new Date(startMs).toISOString()})`);

  // Goi chung emailService (ho tro ORDER_PROCESS_DELAY_MS va SIMULATE_EMAIL_ERROR)
  // Neu nem loi, BullMQ se tu dong bat loi va retry theo cau hinh emailQueue
  const mail = await sendOrderConfirmationEmail(targetOrder);
  const emailMs = Date.now() - startMs;

  if (order) {
    order.emailSent = mail.sent;
    order.emailSentAt = mail.sentAt;
    await order.save();
  }

  console.log(`[Email Worker] ${label} job=${job.id} attempt=${attempt} DONE (${new Date().toISOString()}) emailMs=${emailMs}`);

  return {
    email: targetOrder.customerEmail,
    orderNumber: targetOrder.orderNumber,
    sent: mail.sent,
    sentAt: mail.sentAt,
    emailMs,
  };
}

const emailWorker = new Worker(
  'email-notification',
  processEmailJob,
  {
    connection: redisConnection,
    concurrency: 3, // Email co the gui song song (khong can thu tu)
  },
);

emailWorker.on('completed', (job, result) => {
  if (result?.skipped) {
    console.log(`[Email Worker] Bo qua email da gui — Don ${result.orderNumber}`);
    return;
  }
  console.log(`[Email Worker] Da gui email cho ${result.email} — Don ${result.orderNumber} (${result.emailMs}ms)`);
});

emailWorker.on('failed', (job, err) => {
  const maxAttempts = job?.opts?.attempts ?? '?';
  console.error(`[Email Worker] That bai (lan ${job?.attemptsMade ?? '?'}/${maxAttempts}): ${err.message}`);
});

export default emailWorker;

