import { describe, it, expect } from 'vitest';
import { flagOrders, computeOrderStats } from '../../../src/jun/order-flags.js';
import type { JunOrderSummary } from '../../../src/schemas/jun-orders.js';

const baseOrder = (over: Partial<JunOrderSummary>): JunOrderSummary => ({
  id: 'gid://shopify/Order/1',
  name: '#1001',
  createdAt: new Date().toISOString(),
  financialStatus: 'PAID',
  fulfillmentStatus: 'UNFULFILLED',
  totalAmount: '100.00',
  currencyCode: 'USD',
  customerEmail: 'a@example.com',
  customerName: 'Test',
  lineItemTitles: ['Work A'],
  shippingCountry: 'IL',
  riskLevel: 'LOW',
  ...over,
});

describe('flagOrders [Epic 15]', () => {
  it('flags high value orders', () => {
    const flags = flagOrders([baseOrder({ totalAmount: '600.00' })]);
    expect(flags.some((f) => f.code === 'HIGH_VALUE')).toBe(true);
  });

  it('flags international shipping', () => {
    const flags = flagOrders([baseOrder({ shippingCountry: 'DE' })]);
    expect(flags.some((f) => f.code === 'INTERNATIONAL')).toBe(true);
  });

  it('flags aging unfulfilled orders', () => {
    const old = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const flags = flagOrders([baseOrder({ createdAt: old })]);
    expect(flags.some((f) => f.code === 'UNFULFILLED_AGING')).toBe(true);
  });
});

describe('computeOrderStats [Epic 15]', () => {
  it('counts new and revenue', () => {
    const now = new Date().toISOString();
    const weekAgo = new Date(Date.now() - 8 * 86_400_000).toISOString();
    const stats = computeOrderStats([
      baseOrder({ createdAt: now, totalAmount: '200.00' }),
      baseOrder({ id: '2', name: '#1002', createdAt: weekAgo, financialStatus: 'PENDING' }),
    ]);
    expect(stats.newLast24h).toBe(1);
    expect(stats.revenueLast7d).toBe(200);
  });
});
