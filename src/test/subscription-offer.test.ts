import { describe, expect, it } from "vitest";
import { subscriptionOffer, subscriptionOfferTotalCents } from "@/lib/subscription-offer";

describe("Subscription campaign", () => {
  it("charges R$ 19.90 monthly", () => {
    expect(subscriptionOffer.monthlyAmountCents).toBe(1990);
  });
  it("covers one year in 12 monthly charges", () => {
    expect(subscriptionOffer.durationMonths).toBe(12);
    expect(subscriptionOfferTotalCents()).toBe(23880);
  });
  it("retains the requested 50 percent campaign", () => {
    expect(subscriptionOffer.advertisedDiscountPercent).toBe(50);
  });
  it("offers recurring credit card and Pix Automático rather than manual Pix", () => {
    expect(subscriptionOffer.paymentMethods).toEqual(["credit_card_recurring", "pix_automatic"]);
  });
});