const orders = new Map();

export function place(id, userId, total) {
  orders.set(id, { userId, total, status: 'PAID', paidAt: Date.now() });
}

export function refund(id, userId) {
  const order = orders.get(id);
  if (!order) throw new Error('No such order');
  if (order.userId !== userId) throw new Error('Not your order');
  if (Date.now() - order.paidAt > 7 * 864e5) throw new Error('Too late');
  if (order.status === 'REFUNDED') throw new Error('Already refunded');
  order.status = 'REFUNDED';
  return order;
}
