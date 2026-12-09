export function createMockPaymentGateway() {
  return {
    async charge({ decline = false } = {}) {
      // The mock deliberately receives no card number or other payment details.
      return decline ? { success: false } : { success: true };
    },
    async refund({ amountCents }) {
      if (!Number.isSafeInteger(amountCents) || amountCents < 0) throw new TypeError('Refund amount must be whole cents');
      return { success: true, refundedCents: amountCents };
    },
  };
}
