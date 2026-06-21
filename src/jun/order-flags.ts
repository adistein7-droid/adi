import type { JunOrderFlag, JunOrderSummary } from '../schemas/jun-orders.js';

const MS_DAY = 86_400_000;
const HIGH_VALUE_THRESHOLD = 500;

export interface OrderFlagOptions {
  /** ISO country codes treated as domestic (no international flag). */
  domesticCountries?: string[];
  unfulfilledDaysWarn?: number;
}

const DEFAULT_DOMESTIC = ['IL', 'US'];

/** Rule-based flags — suggestion only; never auto-acts on orders. [Epic 15] */
export function flagOrders(
  orders: JunOrderSummary[],
  opts: OrderFlagOptions = {},
): JunOrderFlag[] {
  const domestic = new Set(opts.domesticCountries ?? DEFAULT_DOMESTIC);
  const unfulfilledDays = opts.unfulfilledDaysWarn ?? 3;
  const now = Date.now();
  const flags: JunOrderFlag[] = [];

  for (const o of orders) {
    const total = parseFloat(o.totalAmount) || 0;
    const created = new Date(o.createdAt).getTime();
    const ageDays = (now - created) / MS_DAY;

    if (total >= HIGH_VALUE_THRESHOLD) {
      flags.push({
        orderId: o.id,
        orderName: o.name,
        code: 'HIGH_VALUE',
        severity: 'info',
        message: `Order ${o.name} is ${o.currencyCode} ${o.totalAmount} — consider manual review.`,
      });
    }

    if (o.shippingCountry && !domestic.has(o.shippingCountry)) {
      flags.push({
        orderId: o.id,
        orderName: o.name,
        code: 'INTERNATIONAL',
        severity: 'warn',
        message: `Order ${o.name} ships to ${o.shippingCountry}.`,
      });
    }

    const unfulfilled =
      o.fulfillmentStatus !== 'FULFILLED' && o.fulfillmentStatus !== 'DELIVERED';
    if (unfulfilled && ageDays >= unfulfilledDays) {
      flags.push({
        orderId: o.id,
        orderName: o.name,
        code: 'UNFULFILLED_AGING',
        severity: ageDays >= 7 ? 'urgent' : 'warn',
        message: `Order ${o.name} unfulfilled for ${Math.floor(ageDays)} day(s).`,
      });
    }

    if (o.riskLevel === 'HIGH') {
      flags.push({
        orderId: o.id,
        orderName: o.name,
        code: 'HIGH_RISK',
        severity: 'urgent',
        message: `Order ${o.name} marked HIGH risk by Shopify.`,
      });
    }
  }

  return flags;
}

export function computeOrderStats(
  orders: JunOrderSummary[],
  currencyCode = 'USD',
): import('../schemas/jun-orders.js').JunOrderStats {
  const now = Date.now();
  const dayAgo = now - MS_DAY;
  const weekAgo = now - 7 * MS_DAY;

  let newLast24h = 0;
  let unfulfilled = 0;
  let revenueLast7d = 0;

  for (const o of orders) {
    const created = new Date(o.createdAt).getTime();
    if (created >= dayAgo) newLast24h++;
    if (o.fulfillmentStatus !== 'FULFILLED' && o.fulfillmentStatus !== 'DELIVERED') {
      unfulfilled++;
    }
    if (created >= weekAgo && o.financialStatus === 'PAID') {
      revenueLast7d += parseFloat(o.totalAmount) || 0;
    }
  }

  return {
    totalOrders: orders.length,
    newLast24h,
    unfulfilled,
    revenueLast7d: Math.round(revenueLast7d * 100) / 100,
    currencyCode: orders[0]?.currencyCode ?? currencyCode,
  };
}
