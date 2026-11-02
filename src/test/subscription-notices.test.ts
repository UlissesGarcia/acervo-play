import { describe, expect, it } from "vitest";
import { expiryNotice } from "@/lib/subscription-notices";

describe("subscription expiry notices", () => {
  const now = Date.parse("2026-10-16T12:00:00Z");
  const at = (days: number) => new Date(now + days * 86_400_000).toISOString();
  it("starts exactly seven days before expiry", () => {
    expect(expiryNotice(at(7), true, now)?.days).toBe(7);
    expect(expiryNotice(at(7.01), true, now)).toBeNull();
  });
  it("keeps the warning available until expiry", () => {
    expect(expiryNotice(at(0.1), true, now)?.days).toBe(1);
    expect(expiryNotice(at(3), true, now)?.body).toContain("3 dias");
    expect(expiryNotice(at(3), true, now)?.body).not.toMatch(/renov/i);
  });
  it("does not warn for lifetime, blocked, expired or invalid accounts", () => {
    expect(expiryNotice(null, true, now)).toBeNull();
    expect(expiryNotice(at(3), false, now)).toBeNull();
    expect(expiryNotice(at(0), true, now)).toBeNull();
    expect(expiryNotice(at(-1), true, now)).toBeNull();
    expect(expiryNotice("invalid", true, now)).toBeNull();
  });
});