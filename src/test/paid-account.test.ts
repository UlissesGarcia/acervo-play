import { beforeEach, describe, expect, it, vi } from "vitest";
const { result, createUser, update } = vi.hoisted(() => ({ result: { data: null as unknown }, createUser: vi.fn(), update: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: () => ({ handler: (handler: unknown) => handler }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ single: async () => result }) }) }), update }), auth: { admin: { createUser } } } }));
import { registerPaidAccount } from "@/lib/payments.functions";
const run = registerPaidAccount as unknown as (args: unknown) => Promise<unknown>;
const data = { token: 'a'.repeat(64), environment: 'live', name: 'Teste', email: 'reader@example.org', password: 'password-only-for-test' };
beforeEach(() => { vi.clearAllMocks(); result.data = null; });
describe('Paid registration guards', () => {
  it('does not create accounts for unpaid orders', async () => {
    result.data = { status: 'pending' };
    await expect(run({data})).rejects.toThrow('Aguarde a confirmação');
    expect(createUser).not.toHaveBeenCalled();
  });
  it('does not reuse an already claimed payment', async () => {
    result.data = { status: 'paid', paid_until: '2099-01-01', user_id: 'existing' };
    await expect(run({data})).rejects.toThrow('já tem uma conta');
    expect(createUser).not.toHaveBeenCalled();
  });
  it('requires the payment buyer email', async () => {
    result.data = { status: 'paid', paid_until: '2099-01-01', customer_email: 'other@example.org' };
    await expect(run({data})).rejects.toThrow('mesmo e-mail');
    expect(createUser).not.toHaveBeenCalled();
  });
  it('rejects expired paid periods', async () => {
    result.data = { status: 'paid', paid_until: '2020-01-01', customer_email: data.email };
    await expect(run({data})).rejects.toThrow('Aguarde a confirmação');
    expect(createUser).not.toHaveBeenCalled();
  });
});