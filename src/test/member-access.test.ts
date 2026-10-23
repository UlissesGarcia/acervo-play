import { beforeEach, describe, expect, it, vi } from "vitest";
const { rpc, update, single } = vi.hoisted(() => ({ rpc: vi.fn(), update: vi.fn(), single: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ middleware: () => ({ handler: (fn: unknown) => fn, inputValidator: () => ({ handler: (fn: unknown) => fn }) }) }) }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { setMemberAccess } from "@/lib/admin.functions";
const run = setMemberAccess as unknown as (args: unknown) => Promise<unknown>;
const context = { userId: "admin", supabase: { rpc, from: () => ({ update }) } };
beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValueOnce({ data: true }).mockResolvedValue({ data: false });
  update.mockReturnValue({ eq: () => ({ select: () => ({ single }) }) });
  single.mockResolvedValue({ data: { id: "member" }, error: null });
});
describe("member blocking", () => {
  it("denies non-admins before changing account access", async () => {
    rpc.mockReset().mockResolvedValue({ data: false });
    await expect(run({ context, data: { id: "member", active: false } })).rejects.toThrow("Apenas administradores");
    expect(update).not.toHaveBeenCalled();
  });
  it.each([false, true])("lets an administrator set a member's active flag to %s", async (active) => {
    await run({ context, data: { id: "member", active } });
    expect(update).toHaveBeenCalledWith({ active });
  });
  it("prevents self-blocking", async () => {
    await expect(run({ context, data: { id: "admin", active: false } })).rejects.toThrow("Você não pode bloquear a si mesmo");
    expect(update).not.toHaveBeenCalled();
  });
  it("protects other administrators from blocking", async () => {
    rpc.mockReset().mockResolvedValue({ data: true });
    await expect(run({ context, data: { id: "other-admin", active: false } })).rejects.toThrow("Contas administradoras não podem ser bloqueadas");
    expect(update).not.toHaveBeenCalled();
  });
  it("reports failed access changes instead of success", async () => {
    single.mockResolvedValue({ data: null, error: { message: "denied" } });
    await expect(run({ context, data: { id: "member", active: false } })).rejects.toThrow("Não foi possível alterar o acesso");
  });
});