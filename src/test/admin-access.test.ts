import { describe, expect, it, vi } from "vitest";
import { filterUserAccesses, sortUserAccesses } from "@/lib/admin-access";

const { listUsers, rpc, select } = vi.hoisted(() => ({ listUsers: vi.fn(), rpc: vi.fn(), select: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ middleware: () => ({ handler: (fn: unknown) => fn, inputValidator: () => ({ handler: (fn: unknown) => fn }) }) }) }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { auth: { admin: { listUsers } } } }));
import { getUserAccesses } from "@/lib/admin.functions";

const rows = [
  { id: "family", name: "Ana", email: "ana@example.test", family: true, lastSignInAt: "2026-10-18T03:00:00Z" },
  { id: "owner", name: "Bruno", email: "bruno@example.test", family: false, lastSignInAt: "2026-10-17T03:00:00Z" },
  { id: "never", name: "Carlos", email: "carlos@example.test", family: false, lastSignInAt: null },
];
const run = getUserAccesses as unknown as (args: unknown) => Promise<typeof rows>;
const context = { userId: "admin", supabase: { rpc, from: () => ({ select }) } };

describe("admin user access", () => {
  it("denies non-admin access before reading privileged accounts", async () => {
    listUsers.mockClear();
    rpc.mockResolvedValue({ data: false });
    await expect(run({ context })).rejects.toThrow("Apenas administradores");
    expect(listUsers).not.toHaveBeenCalled();
  });
  it("returns the actual last login per profile, including family and never-signed-in accounts", async () => {
    rpc.mockResolvedValue({ data: true });
    select.mockResolvedValue({ data: rows.map((row) => ({ ...row, owner_id: row.family ? "owner" : null })), error: null });
    listUsers.mockResolvedValue({ data: { users: rows.filter((row) => row.lastSignInAt).map((row) => ({ id: row.id, last_sign_in_at: row.lastSignInAt, private_field: "must not be returned" })) }, error: null });
    expect(await run({ context })).toEqual(rows);
    expect(rpc).toHaveBeenCalledWith("has_role", { _user_id: "admin", _role: "admin" });
  });
  it("orders most recent logins first and never-signed-in profiles last", () => {
    expect(sortUserAccesses([rows[2], rows[1], rows[0]]).map((row) => row.id)).toEqual(["family", "owner", "never"]);
  });
  it("filters login records by name, email and never-signed-in status", () => {
    expect(filterUserAccesses(rows, " ANA ", "todos").map((row) => row.id)).toEqual(["family"]);
    expect(filterUserAccesses(rows, "bruno@example", "acessaram").map((row) => row.id)).toEqual(["owner"]);
    expect(filterUserAccesses(rows, "", "nunca").map((row) => row.id)).toEqual(["never"]);
  });
});