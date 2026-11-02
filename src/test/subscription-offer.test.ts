import { describe, expect, it } from "vitest";
import * as offerModule from "@/lib/subscription-offer";
import { subscriptionOffer } from "@/lib/subscription-offer";

describe("Subscription campaign", () => {
  it("charges R$ 19.90 monthly", () => {
    expect(subscriptionOffer.monthlyAmountCents).toBe(1990);
  });
  it("retains the requested 50 percent campaign", () => {
    expect(subscriptionOffer.advertisedDiscountPercent).toBe(50);
  });
  it("offers recurring credit card and Pix Automático rather than manual Pix", () => {
    expect(subscriptionOffer.paymentMethods).toEqual(["credit_card_recurring", "pix_automatic"]);
  });
  it("includes three family profiles", () => {
    expect(subscriptionOffer.familyProfiles).toBe(3);
  });
  it("does not offer upgrades or downgrades", () => {
    expect(subscriptionOffer.planChangesEnabled).toBe(false);
  });
  it("keeps no commitment period, total amount, cancellation or renewal terms", () => {
    expect(Object.keys(subscriptionOffer)).toEqual([
      "monthlyAmountCents",
      "referenceMonthlyAmountCents",
      "advertisedDiscountPercent",
      "familyProfiles",
      "planChangesEnabled",
      "paymentMethods",
    ]);
    expect("subscriptionOfferTotalCents" in offerModule).toBe(false);
  });
});
