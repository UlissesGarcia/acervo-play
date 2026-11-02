// Monetary values are stored in centavos; the campaign price is authoritative.
export const subscriptionOffer = {
  monthlyAmountCents: 1990,
  referenceMonthlyAmountCents: 3990,
  advertisedDiscountPercent: 50,
  durationMonths: 12,
  renewalMonthlyAmountCents: 3990,
  familyProfiles: 3,
  cancellation: "annual_commitment_review" as const,
  planChangesEnabled: false,
  paymentMethods: ["credit_card_recurring", "pix_automatic"] as const,
};

export function subscriptionOfferTotalCents() {
  return subscriptionOffer.monthlyAmountCents * subscriptionOffer.durationMonths;
}

export function formatOfferAmount(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}