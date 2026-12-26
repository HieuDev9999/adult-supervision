const orders = [];
export async function save(order) { orders.push(order); }
export const all = () => orders;
