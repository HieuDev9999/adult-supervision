import { round } from './money.js';

/** Apply the best discount to an order. */
export function applyDiscount(order, codes) {
  const best = codes.filter((c) => c.min <= order.total).sort((a, b) => b.percent - a.percent)[0];
  if (!best) return order;
  return { ...order, discount: best.code, total: round(order.total * (1 - best.percent / 100)) };
}
