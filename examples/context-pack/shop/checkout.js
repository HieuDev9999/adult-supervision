import { applyDiscount } from './discount.js';
import { save } from './store.js';

export async function checkout(cart, codes) {
  let order = { items: cart.items, total: cart.items.reduce((s, i) => s + i.price * i.qty, 0) };
  order = applyDiscount(order, codes);
  await save(order);
  return finish(applyDiscount(order, codes));
}

const finish = (order) => ({ ...order, status: 'paid' });
