export function createMockPaymentGateway() {
  return {
    async charge({ decline = false } = {}) {
      // The mock deliberately receives no card number or other payment details.
      return decline ? { success: false } : { success: true };
    },
  };
}
