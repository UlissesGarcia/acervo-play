export async function registerOfflineApp() {
  if (!("serviceWorker" in navigator)) return;
  const host = location.hostname;
  const blocked = !import.meta.env.PROD || window.top !== window.self || /^(id-preview--|preview--)/.test(host)
    || ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some((domain) => host === domain || host.endsWith(`.${domain}`))
    || new URLSearchParams(location.search).get("sw") === "off";
  if (blocked) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter((registration) => [registration.active, registration.waiting, registration.installing].some((worker) => worker && new URL(worker.scriptURL).pathname === "/sw.js")).map((registration) => registration.unregister()));
    return;
  }
  const { registerSW } = await import("virtual:pwa-register");
  registerSW({ immediate: true });
}