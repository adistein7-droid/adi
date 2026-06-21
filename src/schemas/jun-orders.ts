/** Jun order read model — Admin API summary rows (read-only). [Epic 15] */

export interface JunOrderSummary {
  id: string;
  name: string;
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  totalAmount: string;
  currencyCode: string;
  customerEmail: string | null;
  customerName: string | null;
  lineItemTitles: string[];
  shippingCountry: string | null;
  riskLevel: string | null;
}

export type JunOrderFlagSeverity = 'info' | 'warn' | 'urgent';

export interface JunOrderFlag {
  orderName: string;
  orderId: string;
  code: string;
  severity: JunOrderFlagSeverity;
  message: string;
}

export interface JunOrderStats {
  totalOrders: number;
  newLast24h: number;
  unfulfilled: number;
  revenueLast7d: number;
  currencyCode: string;
}
