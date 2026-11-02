import { describe, expect, it } from "vitest";
import { tokenHash, verifyPaymentSignature } from "@/lib/payments.server";

describe("Payment verification", () => {
  it("rejects an unsigned payment", async () => {
    expect(await verifyPaymentSignature('{}', null, 'test-secret')).toBe(false);
  });
  it("accepts valid signatures and rejects changed payloads", async () => {
    const body = '{"event_type":"transaction.completed"}';
    const timestamp = Math.floor(Date.now()/1000);
    const key = await crypto.subtle.importKey("raw",new TextEncoder().encode("test-secret"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const mac = await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(`${timestamp}:${body}`));
    const hash = Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join("");
    expect(await verifyPaymentSignature(body,`ts=${timestamp};h1=${hash}`,"test-secret")).toBe(true);
    expect(await verifyPaymentSignature('{}',`ts=${timestamp};h1=${hash}`,"test-secret")).toBe(false);
    expect(await verifyPaymentSignature(body,`ts=${timestamp};h1=${hash}`,"test-secret",Date.now()+360000)).toBe(false);
  });
  it("stores a digest instead of a claim token", async () => {
    const digest = await tokenHash('a'.repeat(64));
    expect(digest).toHaveLength(64);
    expect(digest).not.toBe('a'.repeat(64));
    expect(digest).not.toBe(await tokenHash('b'.repeat(64)));
  });
});