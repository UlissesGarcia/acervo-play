import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SubscriptionNotifications } from "@/components/SubscriptionNotifications";

const { getNotice } = vi.hoisted(() => ({ getNotice: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => getNotice }));
vi.mock("@/lib/notifications.functions", () => ({ getSubscriptionNotice: vi.fn() }));
vi.mock("@/components/NewBookNotifications", () => ({ useNewBookNotifications: () => ({ data: [] }), NewBookNotifications: () => null }));

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

function mount(expiresAt: string | null) {
  getNotice.mockResolvedValue({ userId: "test-profile", active: true, expiresAt });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><SubscriptionNotifications /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Notificações" }));
}

describe("notification bell", () => {
  it("shows an expiring profile's warning and marks it read", async () => {
    const expiresAt = new Date(Date.now() + 6 * 86_400_000).toISOString();
    mount(expiresAt);
    expect(await screen.findByText("Sua assinatura está perto de vencer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Marcar como lida" }));
    expect(localStorage.getItem("estante-notifications:test-profile:read")).toBe(expiresAt);
  });
  it("does not invent an expiry for a lifetime profile", async () => {
    mount(null);
    expect(await screen.findByText("Nenhum aviso de vencimento no momento.")).toBeInTheDocument();
  });
  it("handles a denied browser permission without throwing", async () => {
    vi.stubGlobal("Notification", { permission: "denied", requestPermission: vi.fn().mockResolvedValue("denied") });
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: vi.fn() } });
    mount(null);
    await screen.findByText("Nenhum aviso de vencimento no momento.");
    fireEvent.click(screen.getByRole("button", { name: "Ativar no aparelho" }));
    await waitFor(() => expect(screen.getByText(/Permita notificações nas configurações/)).toBeInTheDocument());
  });
});