export interface UserAccess {
  id: string;
  name: string | null;
  email: string | null;
  family: boolean;
  lastSignInAt: string | null;
}

export function sortUserAccesses(rows: UserAccess[]) {
  return [...rows].sort((a, b) => {
    const time = (value: string | null) => value ? Date.parse(value) || 0 : 0;
    return time(b.lastSignInAt) - time(a.lastSignInAt) || (a.name ?? a.email ?? "").localeCompare(b.name ?? b.email ?? "", "pt-BR");
  });
}

export function filterUserAccesses(rows: UserAccess[], search: string, status: string) {
  const term = search.trim().toLocaleLowerCase("pt-BR");
  return rows.filter((row) => {
    const matches = `${row.name ?? ""} ${row.email ?? ""}`.toLocaleLowerCase("pt-BR").includes(term);
    return matches && (status === "todos" || (status === "acessaram" ? !!row.lastSignInAt : !row.lastSignInAt));
  });
}
export interface AdminRoleChange {
  actorId: string;
  targetId: string;
  makeAdmin: boolean;
  targetIsFamily: boolean;
  targetIsAdmin: boolean;
  adminCount: number;
}

/** Returns the reason an administrator role change must be refused, or null when allowed. */
export function adminRoleChangeError(change: AdminRoleChange): string | null {
  if (change.makeAdmin) {
    if (change.targetIsAdmin) return "Esta conta já é administradora";
    if (change.targetIsFamily) return "Perfis familiares não podem ser administradores";
    return null;
  }
  if (!change.targetIsAdmin) return "Esta conta não é administradora";
  if (change.targetId === change.actorId) return "Você não pode remover seu próprio acesso de administrador";
  if (change.adminCount <= 1) return "É preciso manter pelo menos um administrador";
  return null;
}
