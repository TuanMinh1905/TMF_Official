import { config } from '../config/env.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gui email xac nhan don hang (gia lap bang console.log trong Baseline V1).
 * Co do tre co the cau hinh qua ORDER_PROCESS_DELAY_MS de mo phong tac vu ngoai.
 * Co the dat SIMULATE_EMAIL_ERROR=true de tai hien loi SMTP sap trong bai test.
 */
export async function sendOrderConfirmationEmail(order) {
  const delayMs =
    process.env.ORDER_PROCESS_DELAY_MS !== undefined
      ? parseInt(process.env.ORDER_PROCESS_DELAY_MS, 10)
      : config.orderProcessDelayMs;

  if (Number.isFinite(delayMs) && delayMs > 0) {
    await sleep(delayMs);
  }

  if (process.env.SIMULATE_EMAIL_ERROR === 'true') {
    throw new Error('SMTP connection timeout (503 Service Unavailable)');
  }

  const formattedAmount = new Intl.NumberFormat('vi-VN').format(order.totalAmount || 0);
  const itemList = (order.items || [])
    .map(
      (item) =>
        `  - ${item.name} (Size ${item.size}) x${item.qty} — ${new Intl.NumberFormat('vi-VN').format(
          (item.price || 0) * (item.qty || 1),
        )}d`,
    )
    .join('\n');

  console.log('\n========================================');
  console.log('[Email Service] GUI EMAIL XAC NHAN DON HANG');
  console.log('========================================');
  console.log(`Den:       ${order.customerEmail}`);
  console.log(`Khach:     ${order.customerName}`);
  console.log(`Don hang:  ${order.orderNumber}`);
  console.log(`San pham:\n${itemList}`);
  console.log(`Tong tien: ${formattedAmount}d`);
  console.log('========================================\n');

  return { sent: true, sentAt: new Date() };
}
