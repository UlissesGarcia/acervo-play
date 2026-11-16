import { describe, expect, it } from "vitest";
import { adminRoleChangeError } from "@/lib/admin-access";

const base = { actorId: "me", targetId: "other", targetIsFamily: false, targetIsAdmin: false, adminCount: 2 };

describe("administrator role changes", () => {
  it("lets an administrator promote a subscriber account", () => {
    expect(adminRoleChangeError({ ...base, makeAdmin: true })).toBeNull();
  });
  it("refuses to promote family profiles", () => {
    expect(adminRoleChangeError({ ...base, makeAdmin: true, targetIsFamily: true })).toBe("Perfis familiares não podem ser administradores");
  });
  it("lets an administrator remove another administrator", () => {
    expect(adminRoleChangeError({ ...base, makeAdmin: false, targetIsAdmin: true })).toBeNull();
  });
  it("refuses removing your own administrator access", () => {
    expect(adminRoleChangeError({ ...base, makeAdmin: false, targetId: "me", targetIsAdmin: true })).toBe("Você não pode remover seu próprio acesso de administrador");
  });
  it("always keeps at least one administrator", () => {
    expect(adminRoleChangeError({ ...base, makeAdmin: false, targetIsAdmin: true, adminCount: 1 })).toBe("É preciso manter pelo menos um administrador");
  });
});
