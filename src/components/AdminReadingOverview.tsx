import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { getReadingOverview } from "@/lib/admin.functions";
import { readingDuration } from "@/lib/reading-activity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const readingOverviewQueryOptions = queryOptions({ queryKey: ["adminReadingOverview"], queryFn: () => getReadingOverview(), staleTime: 15_000, refetchInterval: 60_000 });
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export function AdminReadingOverview() {
  const { data, refetch, isFetching, isRefetchError } = useSuspenseQuery(readingOverviewQueryOptions);
  const [search, setSearch] = useState("");
  const [profileId, setProfileId] = useState("todos");
  const term = search.trim().toLocaleLowerCase("pt-BR");
  const profiles = data.filter((profile) => profileId === "todos" || profile.id === profileId).map((profile) => ({ ...profile, readings: profile.readings.filter((reading) => !term || [profile.name, profile.email, reading.title, reading.author].some((value) => value?.toLocaleLowerCase("pt-BR").includes(term))) })).filter((profile) => !term || profile.readings.length || [profile.name, profile.email].some((value) => value?.toLocaleLowerCase("pt-BR").includes(term)));
  return <section className="mt-6 space-y-5" aria-labelledby="readings-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="readings-heading" className="text-xl font-semibold">Leituras por perfil</h2><p className="mt-1 text-sm text-muted-foreground">Páginas visualizadas e tempo ativo registrados a partir de agora · horário de Brasília</p></div>
      <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} />Atualizar leituras</Button>
    </div>
    <div className="flex flex-wrap gap-3">
      <Input aria-label="Buscar leituras" placeholder="Buscar perfil, livro ou autor..." value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 basis-60" />
      <Select value={profileId} onValueChange={setProfileId}><SelectTrigger aria-label="Filtrar perfil de leitura" className="w-full sm:w-64"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os perfis</SelectItem>{data.map((profile) => <SelectItem key={profile.id} value={profile.id}>{profile.name || profile.email || "Sem nome"}</SelectItem>)}</SelectContent></Select>
    </div>
    {isRefetchError && <p role="alert" className="text-sm text-destructive">Não foi possível atualizar as leituras. Tente novamente.</p>}
    {!profiles.length && <p className="py-8 text-center text-muted-foreground">Nenhuma leitura encontrada.</p>}
    {profiles.map((profile) => <section key={profile.id} className="space-y-3 border-t pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="break-words font-semibold">{profile.name || "Sem nome"} <Badge variant="secondary">{profile.owner_id ? "Familiar" : "Titular"}</Badge></h3><p className="break-all text-xs text-muted-foreground">{profile.email}</p></div>
        <p className="text-sm text-muted-foreground">{profile.readings.length} livro(s) · {readingDuration(profile.readings.reduce((sum, row) => sum + row.seconds, 0))}</p>
      </div>
      {!profile.readings.length ? <p className="pb-3 text-sm text-muted-foreground">Nenhuma leitura iniciada.</p> : <Table>
        <TableHeader><TableRow><TableHead>Livro</TableHead><TableHead className="whitespace-nowrap">Página atual</TableHead><TableHead className="whitespace-nowrap">Páginas lidas</TableHead><TableHead className="whitespace-nowrap">Tempo gasto</TableHead><TableHead className="whitespace-nowrap">Última leitura</TableHead></TableRow></TableHeader>
        <TableBody>{profile.readings.map((reading) => <TableRow key={reading.bookId}>
          <TableCell className="min-w-48"><p className="font-medium">{reading.title}</p><p className="text-xs text-muted-foreground">{reading.author}</p></TableCell>
          <TableCell className="tabular-nums">{reading.page ?? "—"}{reading.totalPages ? ` / ${reading.totalPages}` : ""}{reading.page && reading.totalPages ? <progress aria-label={`Progresso de ${reading.title}`} value={reading.page} max={reading.totalPages} className="mt-2 block h-1.5 w-24 accent-primary" /> : null}</TableCell>
          <TableCell className="tabular-nums">{reading.pages || "—"}</TableCell><TableCell className="whitespace-nowrap tabular-nums">{readingDuration(reading.seconds)}</TableCell>
          <TableCell className="whitespace-nowrap text-xs">{reading.updatedAt ? dateFormat.format(new Date(reading.updatedAt)) : "—"}</TableCell>
        </TableRow>)}</TableBody>
      </Table>}
    </section>)}
  </section>;
}