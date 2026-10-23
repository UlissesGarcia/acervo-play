import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewBookNotifications, useNewBookNotifications } from "@/components/NewBookNotifications";
const { range, eq } = vi.hoisted(() => ({ range: vi.fn(), eq: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq }) }) } }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
const notice = { id: "new", book_id: "book", title: "Livro novo", author: "Autora", created_at: "2026-10-22T02:00:00Z", read_at: null };
describe("new book notifications", () => {
  it("queries only the current profile's inbox", async () => {
    const ordered = { order: () => ordered, range };
    eq.mockReturnValue(ordered); range.mockResolvedValue({ data: [notice], error: null });
    let count = 0;
    function Consumer() { count = useNewBookNotifications("profile-one").data?.length ?? 0; return null; }
    render(<QueryClientProvider client={new QueryClient()}><Consumer /></QueryClientProvider>);
    await waitFor(() => expect(count).toBe(1));
    expect(eq).toHaveBeenCalledWith("user_id", "profile-one");
  });
  it("delivers each new book once per profile and device", async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("Notification", { permission: "granted" });
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: vi.fn().mockResolvedValue({ showNotification }) } });
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><NewBookNotifications userId="profile-one" notices={[notice, { ...notice, id: "second", book_id: "book-two" }]} enabled /></QueryClientProvider>);
    await waitFor(() => expect(showNotification).toHaveBeenCalledTimes(2));
    expect(showNotification).toHaveBeenCalledWith("Novo livro no Acervo Digital", expect.objectContaining({ data: { bookId: "book" } }));
    view.rerender(<QueryClientProvider client={client}><NewBookNotifications userId="profile-one" notices={[{ ...notice }]} enabled /></QueryClientProvider>);
    await waitFor(() => expect(localStorage.getItem("estante-notifications:profile-one:book:new")).toBe("delivered"));
    expect(showNotification).toHaveBeenCalledTimes(2);
  });
});