"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import { toast } from "sonner";

import { PatientDetailView } from "@/components/manager/PatientDetailView";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, SectionCard } from "@/components/ui-chrome";
import { api } from "@/lib/api";
import { money } from "@/lib/clinic";
import { tenderLabel } from "@/lib/checkout-print";
import { cn } from "@/lib/utils";

type Visit = {
  encounter: number;
  number: string;
  status: string;
  registered_at: string;
  checked_out_at: string | null;
  total_paid: number | string;
  refunded: number | string;
  methods: string[];
  referred_from: string;
};

type PatientRow = {
  patient_id: number;
  mrn: string;
  patient_name: string;
  visit_count: number;
  total_paid: number | string;
  registered_at: string;
  visits: Visit[];
};

type VisitRow = Visit & { patient_id: number; mrn: string; patient_name: string };

type Page =
  | { mode: "patients"; count: number; page: number; page_size: number; results: PatientRow[] }
  | { mode: "visits"; count: number; page: number; page_size: number; results: VisitRow[] };

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString([], { dateStyle: "medium" }) : "—");
const methodsText = (m: string[]) => (m.length ? m.map(tenderLabel).join(" + ") : "—");

function PatientName({ id, name, onOpen }: { id: number; name: string; onOpen: (id: number) => void }) {
  return (
    <HoverCard openDelay={350} closeDelay={120}>
      <HoverCardTrigger asChild>
        <button type="button" onClick={() => onOpen(id)} className="max-w-full truncate text-left font-medium text-primary underline-offset-2 hover:underline">
          {name}
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="right" align="start" className="max-h-[70vh] w-[26rem] max-w-[90vw] overflow-y-auto p-3">
        <PatientDetailView patientId={id} />
      </HoverCardContent>
    </HoverCard>
  );
}

/** Every patient since the start of the system, ten rows a page. Shown at the bottom of Overview and Reports. */
export function PatientHistoryTable() {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([{ value: "", label: "All patients" }]);
  const [patient, setPatient] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [sheetId, setSheetId] = useState<number | null>(null);

  useEffect(() => {
    void api
      .get<{ id: number; mrn: string; name: string }[]>("/clinic/patient-history/options/")
      .then(({ data: rows }) =>
        setOptions([{ value: "", label: "All patients" }, ...rows.map((r) => ({ value: String(r.id), label: `${r.name} · ${r.mrn}` }))]),
      )
      .catch(() => undefined);
  }, []);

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
      const { data: body } = await api.get<Page>("/clinic/patient-history/", {
        params: { q: query || undefined, patient: patient || undefined, page },
      });
      setData(body);
      setOpen(new Set());
    } catch {
      toast.error("Could not load the patient history");
    } finally {
      setLoading(false);
    }
  }, [query, patient, page]);
  usePageRefresh(() => load());

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1;

  const cells = (mrn: string, name: ReactNode, paid: number | string, method: string, registered: string, checkout: ReactNode) => (
    <>
      <TableCell className="truncate font-mono text-xs">{mrn}</TableCell>
      <TableCell className="min-w-0">{name}</TableCell>
      <TableCell className="text-right font-semibold tabular-nums">{money(paid)}</TableCell>
      <TableCell className="hidden truncate text-xs sm:table-cell">{method}</TableCell>
      <TableCell className="hidden truncate text-xs md:table-cell">{registered}</TableCell>
      <TableCell className="truncate text-xs">{checkout}</TableCell>
    </>
  );

  return (
    <SectionCard
      className="mt-6"
      kicker="Records"
      title="Patient history"
      description="Every patient since the system started. Hover a name for the full record; patients with several visits can be expanded."
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, MRN or phone" className="h-10 rounded-xl pl-9" />
        </div>
        <div className="w-full sm:w-64">
          <Combobox
            value={patient}
            onValueChange={(v) => {
              setPatient(v);
              setPage(1);
            }}
            options={options}
            placeholder="All patients"
            className="h-10"
          />
        </div>
      </div>

      {!data || (data.results.length === 0 && !loading) ? (
        <EmptyState title={loading ? "Loading…" : "No patients found"} hint="Try another search or choose All patients." icon={<Users className="size-5" />} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-primary/10">
          <Table className="table-fixed">
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="w-[17%] sm:w-[13%]">MRN</TableHead>
                <TableHead className="w-[33%] sm:w-[26%]">Patient</TableHead>
                <TableHead className="w-[22%] text-right sm:w-[14%]">Paid (ETB)</TableHead>
                <TableHead className="hidden w-[15%] sm:table-cell">Method</TableHead>
                <TableHead className="hidden w-[16%] md:table-cell">Registered</TableHead>
                <TableHead className="w-[28%] sm:w-[16%]">Checked out</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={cn(loading && "opacity-60")}>
              {data.mode === "visits"
                ? data.results.map((v) => (
                    <TableRow key={v.encounter} className="hover:bg-primary/5">
                      {cells(v.mrn, <PatientName id={v.patient_id} name={v.patient_name} onOpen={setSheetId} />, v.total_paid, methodsText(v.methods), day(v.registered_at), v.checked_out_at ? day(v.checked_out_at) : "In clinic")}
                    </TableRow>
                  ))
                : data.results.map((p) => {
                    const many = p.visit_count > 1;
                    const single = p.visits[0];
                    return (
                      <Fragment key={p.patient_id}>
                        <TableRow className="hover:bg-primary/5">
                          {cells(
                            p.mrn,
                            <div className="flex min-w-0 items-center gap-1.5">
                              {many ? (
                                <button type="button" aria-label={open.has(p.patient_id) ? "Collapse visits" : "Expand visits"} onClick={() => toggle(p.patient_id)} className="rounded p-0.5 text-muted-foreground hover:bg-primary/10">
                                  <ChevronDown className={cn("size-4 transition-transform", !open.has(p.patient_id) && "-rotate-90")} />
                                </button>
                              ) : null}
                              <PatientName id={p.patient_id} name={p.patient_name} onOpen={setSheetId} />
                              {many ? <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">{p.visit_count} visits</span> : null}
                            </div>,
                            p.total_paid,
                            many ? "—" : single ? methodsText(single.methods) : "—",
                            day(p.registered_at),
                            many ? "—" : single ? (single.checked_out_at ? day(single.checked_out_at) : "In clinic") : "No visits",
                          )}
                        </TableRow>
                        {many && open.has(p.patient_id)
                          ? p.visits.map((v) => (
                              <TableRow key={v.encounter} className="bg-slate-50/70 hover:bg-primary/5">
                                {cells("", <span className="pl-6 text-xs text-muted-foreground">Visit {v.number}</span>, v.total_paid, methodsText(v.methods), day(v.registered_at), v.checked_out_at ? day(v.checked_out_at) : "In clinic")}
                              </TableRow>
                            ))
                          : null}
                      </Fragment>
                    );
                  })}
            </TableBody>
          </Table>
        </div>
      )}

      {data ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            {data.count} {data.mode === "visits" ? "visit" : "patient"}
            {data.count === 1 ? "" : "s"} · 10 per page
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4" /> Previous
            </Button>
            <span className="tabular-nums">
              Page {page} of {pages}
            </span>
            <Button size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <Sheet open={sheetId != null} onOpenChange={(o) => !o && setSheetId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Patient record</SheetTitle>
            <SheetDescription>Chart, results, pharmacy, referrals, follow-ups and payments.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">{sheetId != null ? <PatientDetailView patientId={sheetId} /> : null}</div>
        </SheetContent>
      </Sheet>
    </SectionCard>
  );
}
