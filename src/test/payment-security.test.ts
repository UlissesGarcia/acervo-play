import { describe, expect, it } from "vitest";

const SECRET = "whsec_test_secret";

async function sign(body: string, timestamp: number, secret = SECRET) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

function request(body: string, signature: string | null) {
  return new Request("https://example.org/api/public/payments/webhook?env=sandbox", {
    method: "POST",
    body,
    headers: signature ? { "stripe-signature": signature } : {},
  });
}

describe("Stripe webhook verification", () => {
  it("rejects an unsigned event", async () => {
    process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"] = SECRET;
    const { verifyWebhook } = await import("@/lib/stripe.server");
    await expect(verifyWebhook(request("{}", null), "sandbox")).rejects.toThrow();
  });
  it("accepts valid signatures and rejects changed payloads", async () => {
    process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"] = SECRET;
    const { verifyWebhook } = await import("@/lib/stripe.server");
    const body = '{"type":"checkout.session.completed","data":{"object":{}}}';
    const timestamp = Math.floor(Date.now() / 1000);
    const hash = await sign(body, timestamp);
    const event = await verifyWebhook(request(body, `t=${timestamp},v1=${hash}`), "sandbox");
    expect(event.type).toBe("checkout.session.completed");
    await expect(verifyWebhook(request("{}", `t=${timestamp},v1=${hash}`), "sandbox")).rejects.toThrow("Invalid webhook signature");
    await expect(verifyWebhook(request(body, `t=${timestamp},v1=${await sign(body, timestamp, "wrong")}`), "sandbox")).rejects.toThrow("Invalid webhook signature");
  });
  it("rejects stale timestamps", async () => {
    process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"] = SECRET;
    const { verifyWebhook } = await import("@/lib/stripe.server");
    const body = "{}";
    const timestamp = Math.floor(Date.now() / 1000) - 600;
    const hash = await sign(body, timestamp);
    await expect(verifyWebhook(request(body, `t=${timestamp},v1=${hash}`), "sandbox")).rejects.toThrow("too old");
  });
});
