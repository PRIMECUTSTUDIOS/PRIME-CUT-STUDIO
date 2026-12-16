import type { PricingCategory, ProductionPackage } from './pricing';

/** Monetary calculations for fixed-price photography sessions. All amounts are
 * integer USD cents; the full confirmed quote (including any applicable tax)
 * must be the input before a payment processor is called. */
export type BookingAmounts = {
  totalCents: number;
  depositCents: number;
  balanceCents: number;
  currency: 'usd';
};

export function splitPhotographyBooking(totalCents: number): BookingAmounts {
  if (!Number.isSafeInteger(totalCents) || totalCents < 2) {
    throw new Error('INVALID_BOOKING_TOTAL');
  }
  const depositCents = Math.ceil(totalCents / 2);
  return { totalCents, depositCents, balanceCents: totalCents - depositCents, currency: 'usd' };
}

/** Select only a currently published, fixed-price photography package from a
 * server-loaded catalog. Never accept a price, deposit or service category
 * from the browser. Discounts, taxes and supplemental scope require an
 * approved total before the booking is payable. */
export function getPhotographyBookingPackage(categories: PricingCategory[], packageId: string): ProductionPackage {
  const category = categories.find(c => c.slug === 'photography' && c.published !== false);
  const item = category?.packages.find(p => p.id === packageId && !p.plus && !p.billing);
  if (!item || !Number.isFinite(item.price) || item.price <= 0) {
    throw new Error('BOOKING_PACKAGE_NOT_AVAILABLE');
  }
  return item;
}

export function publishedPhotographyBaseCents(item: ProductionPackage): number {
  const cents = Math.round(item.price * 100);
  if (!Number.isSafeInteger(cents) || cents < 2 || Math.abs(item.price * 100 - cents) > 0.000001) {
    throw new Error('INVALID_CATALOG_PRICE');
  }
  return cents;
}

/** Availability intervals must be non-overlapping. End-exclusive intervals
 * permit consecutive sessions; admins allocate setup/travel buffer explicitly. */
export function overlapsBookingInterval(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const [a, b, c, d] = [aStart, aEnd, bStart, bEnd].map(value => Date.parse(value));
  if (![a,b,c,d].every(Number.isFinite) || a >= b || c >= d) throw new Error('INVALID_BOOKING_INTERVAL');
  return a < d && c < b;
}
