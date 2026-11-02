export function paymentEnvironment(): "sandbox" | "live" {
  return import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"]?.startsWith("test_") ? "sandbox" : "live";
}

type CheckoutSdk = {
  Environment: { set: (environment: string) => void };
  Initialize: (options: { token: string }) => void;
  Checkout: { open: (options: unknown) => void };
};
let initialized: Promise<CheckoutSdk> | undefined;
export function loadCheckout() {
  if (initialized) return initialized;
  initialized = new Promise<CheckoutSdk>((resolve, reject) => {
    const token = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"];
    if (!token) { reject(new Error("Pagamento indisponível")); return; }
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = () => {
      const sdk = (window as unknown as { Paddle?: CheckoutSdk }).Paddle;
      if (!sdk) { reject(new Error("Não foi possível carregar o pagamento")); return; }
      sdk.Environment.set(paymentEnvironment() === "sandbox" ? "sandbox" : "production");
      sdk.Initialize({ token });
      resolve(sdk);
    };
    script.onerror = () => reject(new Error("Não foi possível carregar o pagamento"));
    document.head.appendChild(script);
  }).catch(error => { initialized = undefined; throw error; });
  return initialized;
}