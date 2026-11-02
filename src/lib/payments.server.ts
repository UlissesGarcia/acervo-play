export type PaymentEnvironment = "sandbox" | "live";

export async function paymentApi(environment: PaymentEnvironment, path: string, init?: RequestInit) {
  const key = process.env[environment === "sandbox" ? "PADDLE_SANDBOX_API_KEY" : "PADDLE_LIVE_API_KEY"];
  const projectKey = process.env["LOVABLE_API_KEY"];
  if (!key || !projectKey) throw new Error("Pagamentos não configurados");
  const response = await fetch(`https://connector-gateway.lovable.dev/paddle${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Connection-Api-Key": key, "Lovable-API-Key": projectKey, ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Payment provider [${response.status}]: ${body}`);
    throw new Error(`Falha no pagamento (${response.status})`);
  }
  return response.json();
}

export async function tokenHash(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyPaymentSignature(body: string, signature: string | null, secret: string, now = Date.now()) {
  const parts = signature?.split(";").map(part => part.trim().split("=")) ?? [];
  const timestamp = parts.find(([key]) => key === "ts")?.[1];
  const hashes = parts.filter(([key]) => key === "h1").map(([, value]) => value);
  if (!timestamp || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}:${body}`));
  const expected = Array.from(new Uint8Array(mac), b => b.toString(16).padStart(2,"0")).join("");
  return hashes.some(hash => {
    if (hash?.length !== expected.length) return false;
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ hash.charCodeAt(i);
    return difference === 0;
  });
}