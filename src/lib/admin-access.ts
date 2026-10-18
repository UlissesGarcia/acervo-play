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