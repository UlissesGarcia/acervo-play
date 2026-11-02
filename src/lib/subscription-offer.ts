// Monetary values are stored in centavos; the campaign price is authoritative.
export const subscriptionOffer = {
  monthlyAmountCents: 1990,
  referenceMonthlyAmountCents: 3990,
  advertisedDiscountPercent: 50,
  familyProfiles: 3,
  planChangesEnabled: false,
  paymentMethods: ["credit_card_recurring", "pix_automatic"] as const,
};

export function formatOfferAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}
