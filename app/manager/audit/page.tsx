"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ScrollText, Search } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, SectionCard, StatTile, StatusPill } from "@/components/ui-chrome";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Row = {
  id: number;
  when: string;
  actor_name: string;
  actor_username: string;
  actor_role: string;
  action: string;
  entity: string;
  entity_id: string;
  summary: string;
  details?: { method?: string; path?: string; fields?: Record<string, string> } & Record<string, unknown>;
};

type Page = { count: number; page: number; page_size: number; results: Row[]; roles: string[]; actions: string[] };

const ACTION_TONE: Record<string, "green" | "navy" | "red" | "orange" | "muted"> = {
  create: "green",
  update: "navy",
  delete: "red",
  login: "muted",
};
const tone = (a: string) => ACTION_TONE[a] ?? "orange";
const label = (s: string) => s.replace(/[_-]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const stamp = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export default function ManagerAuditPage() {
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [action, setAction] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: body } = await api.get<Page>("/user/audit/", {
        params: { q: query || undefined, role: role || undefined, action: action || undefined, page },
      });
      setData(body);
    } catch {
      toast.error("Could not load the audit log");
    } finally {
      setLoading(false);
    }
  }, [query, role, action, page]);
  usePageRefresh(() => load());

  useEffect(() => {
    void load();
  }, [load]);

  const show = async (row: Row) => {
    setOpen(row);
    setDetail(null);
    try {
      const { data: full } = await api.get<Row>(`/user/audit/${row.id}/`);
      setDetail(full);
    } catch {
      toast.error("Could not load the details");
    }
  };

  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1;
  const fields = Object.entries(detail?.details?.fields ?? {});

  return (
    <ClinicShell title="Audit log" subtitle="Who did what, and when. Entries are written by the system and can't be changed.">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Entries" value={data?.count ?? "—"} tone="navy" />
        <StatTile label="People roles" value={data?.roles.length ?? "—"} tone="green" />
        <StatTile label="Kinds of action" value={data?.actions.length ?? "—"} tone="orange" />
      </div>

      <SectionCard kicker="Trail" title="Activity" description="Newest first, ten per page. Click an entry for every detail.">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search person, action or record" className="h-10 rounded-xl pl-9" />
          </div>
          <div className="w-full sm:w-44">
            <Combobox
              value={role}
              onValueChange={(v) => { setRole(v); setPage(1); }}
              options={[{ value: "", label: "All roles" }, ...(data?.roles ?? []).map((r) => ({ value: r, label: label(r) }))]}
              placeholder="All roles"
              className="h-10"
            />
          </div>
          <div className="w-full sm:w-44">
            <Combobox
              value={action}
              onValueChange={(v) => { setAction(v); setPage(1); }}
              options={[{ value: "", label: "All actions" }, ...(data?.actions ?? []).map((a) => ({ value: a, label: label(a) }))]}
              placeholder="All actions"
              className="h-10"
            />
          </div>
        </div>

        {!data || (data.results.length === 0 && !loading) ? (
          <EmptyState title={loading ? "Loading…" : "Nothing logged yet"} hint="Changes made by staff will be listed here." icon={<ScrollText className="size-5" />} />
        ) : (
          <div className="overflow-hidden rounded-xl border border-primary/10">
            <Table className="table-fixed">
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[24%] sm:w-[18%]">When</TableHead>
                  <TableHead className="w-[26%] sm:w-[20%]">Who</TableHead>
                  <TableHead className="hidden w-[14%] sm:table-cell">Role</TableHead>
                  <TableHead className="w-[20%] sm:w-[14%]">Action</TableHead>
                  <TableHead className="w-[30%] sm:w-[34%]">What</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={cn(loading && "opacity-60")}>
                {data.results.map((r) => (
                  <TableRow key={r.id} className="cursor-pointer hover:bg-primary/5" onClick={() => void show(r)}>
                    <TableCell className="truncate text-xs">{stamp(r.when)}</TableCell>
                    <TableCell className="truncate font-medium">{r.actor_name || "—"}</TableCell>
                    <TableCell className="hidden truncate text-xs capitalize sm:table-cell">{r.actor_role || "—"}</TableCell>
                    <TableCell><StatusPill tone={tone(r.action)}>{label(r.action)}</StatusPill></TableCell>
                    <TableCell className="truncate text-sm text-muted-foreground">{r.summary || r.entity}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {data ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{data.count} entr{data.count === 1 ? "y" : "ies"} · 10 per page</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="size-4" /> Previous
              </Button>
              <span className="tabular-nums">Page {page} of {pages}</span>
              <Button size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
                Next <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </SectionCard>

      <Sheet open={Boolean(open)} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{open?.summary || "Audit entry"}</SheetTitle>
            <SheetDescription>{open ? stamp(open.when) : ""}</SheetDescription>
          </SheetHeader>
          {open ? (
            <div className="space-y-4 px-4 pb-6 text-sm">
              <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
                {[
                  ["Person", open.actor_name || "—"],
                  ["Login", open.actor_username || "—"],
                  ["Role", open.actor_role || "—"],
                  ["Action", label(open.action)],
                  ["Record", open.entity ? `${open.entity}${open.entity_id ? ` #${open.entity_id}` : ""}` : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="col-span-3 grid grid-cols-3 gap-3">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="col-span-2 font-medium break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              {detail ? (
                <>
                  {detail.details?.path ? (
                    <p className="rounded-xl bg-muted/50 px-3 py-2 font-mono text-xs break-all">
                      {detail.details.method} {detail.details.path}
                    </p>
                  ) : null}
                  <div>
                    <p className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Fields sent</p>
                    {fields.length === 0 ? (
                      <p className="text-muted-foreground">No fields were recorded.</p>
                    ) : (
                      <div className="divide-y divide-primary/8 rounded-xl border border-primary/10">
                        {fields.map(([k, v]) => (
                          <div key={k} className="grid grid-cols-3 gap-3 px-3 py-2">
                            <span className="text-muted-foreground">{k}</span>
                            <span className="col-span-2 break-words">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">Loading details…</p>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </ClinicShell>
  );
}
