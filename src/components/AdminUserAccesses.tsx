import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { getUserAccesses } from "@/lib/admin.functions";
import { filterUserAccesses } from "@/lib/admin-access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const userAccessQueryOptions = queryOptions({
  queryKey: ["adminUserAccesses"],
  queryFn: () => getUserAccesses(),
  staleTime: 30_000,
  refetchInterval: 60_000,
});

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

export function AdminUserAccesses() {
  const { data, refetch, isFetching, isRefetchError } = useSuspenseQuery(userAccessQueryOptions);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("todos");
  const rows = filterUserAccesses(data, search, status);
  const accessed = data.filter((row) => row.lastSignInAt).length;
  return (
    <section className="mt-6 space-y-5" aria-labelledby="access-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="access-heading" className="text-xl font-semibold">Últimos acessos</h2><p className="mt-1 text-sm text-muted-foreground">Último login · horário de Brasília</p></div>
        <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />Atualizar</Button>
      </div>
      <dl className="grid grid-cols-3 gap-3 border-y py-4">
        {[{ label: "Usuários", count: data.length }, { label: "Já acessaram", count: accessed }, { label: "Nunca acessaram", count: data.length - accessed }].map(({ label, count }) => (
          <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{count}</dd></div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-3">
        <Input aria-label="Buscar usuários nos acessos" placeholder="Buscar por nome ou e-mail..." value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 basis-60" />
        <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-full sm:w-48" aria-label="Filtrar acessos"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os usuários</SelectItem><SelectItem value="acessaram">Já acessaram</SelectItem><SelectItem value="nunca">Nunca acessaram</SelectItem></SelectContent></Select>
      </div>
      {isRefetchError && <p role="alert" className="text-sm text-destructive">Não foi possível atualizar os acessos. Tente novamente.</p>}
      <Table>
        <TableHeader><TableRow><TableHead>Usuário</TableHead><TableHead>Perfil</TableHead><TableHead className="whitespace-nowrap">Último login</TableHead></TableRow></TableHeader>
        <TableBody>{rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="min-w-40"><p className="break-words font-medium">{row.name || "Sem nome"}</p><p className="break-all text-xs text-muted-foreground">{row.email}</p></TableCell>
            <TableCell><Badge variant="secondary">{row.family ? "Familiar" : "Titular"}</Badge></TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">{row.lastSignInAt ? <time dateTime={row.lastSignInAt}>{dateFormat.format(new Date(row.lastSignInAt))}</time> : <span className="text-muted-foreground">Nunca acessou</span>}</TableCell>
          </TableRow>
        ))}{!rows.length && <TableRow><TableCell colSpan={3} className="py-10 text-center text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>}</TableBody>
      </Table>
    </section>
  );
}