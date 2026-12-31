const MINOR_PER_LIRA = 100;

const toMinor = (name, lira) => {
  const minor = Math.round(lira * MINOR_PER_LIRA);
  if (!Number.isFinite(lira) || minor <= 0 || minor / MINOR_PER_LIRA !== lira) {
    throw new RangeError(`${name} must be a positive TL amount with at most two decimals: ${lira}`);
  }
  return minor;
};

/** Derives every amount used by the flow from a payment and a refund, both in TL. */
export const createAmounts = ({ payment, refund }) => {
  const paymentMinor = toMinor('payment', payment);
  const refundMinor = toMinor('refund', refund);
  if (refundMinor > paymentMinor) throw new RangeError(`refund (${refund}) cannot exceed payment (${payment})`);

  return Object.freeze({
    payment,
    refund,
    remaining: (paymentMinor - refundMinor) / MINOR_PER_LIRA,
    refundMinor,
    isFullRefund: refundMinor === paymentMinor
  });
};

/** The single definition of the simulated amounts, in TL. Change them only here. */
export const AMOUNTS = createAmounts({ payment: 1000, refund: 400 });

export const formatTl = lira => `${lira.toLocaleString('tr-TR', {
  minimumFractionDigits: Number.isInteger(lira) ? 0 : 2,
  maximumFractionDigits: 2
})} TL`;

export const refundedPaymentState = amounts => (amounts.isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED');
