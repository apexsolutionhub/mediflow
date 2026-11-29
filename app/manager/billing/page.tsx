"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, CircleX, HandCoins, Printer, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  SectionCard,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { money, type Encounter, type ForgivenAmount, type PaymentRule } from "@/lib/clinic";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { printClinic } from "@/lib/print-clinic";
import { printRefundReceipt } from "@/lib/checkout-print";

type Refund = {
  id: number;
  amount: string | number;
  reason: string;
  rule_name?: string;
  processed_by_name?: string;
  patient_name?: string;
  encounter_number?: string;
  created_at: string;
};

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : "");
const tone = (s: string) =>
  s === "approved" || s === "applied" ? "green" : s === "declined" ? "red" : "orange";

function Approvals() {
  const [rows, setRows] = useState<ForgivenAmount[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const { data } = await api.get("/clinic/payments/forgiveness/");
    setRows(results<ForgivenAmount>(data));
  }, []);
  usePageRefresh(() => load());
  useEffect(() => {
    void load().catch(() => toast.error("Could not load forgiven amounts"));
  }, [load]);

  const decide = async (row: ForgivenAmount, decision: "approve" | "decline") => {
    setBusy(row.id);
    try {
      await api.post("/clinic/payments/forgiveness/", { id: row.id, decision, note: notes[row.id] ?? "" });
      toast.success(decision === "approve" ? "Approved. Reception can take the payment." : "Declined");
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the decision"));
    } finally {
      setBusy(null);
    }
  };

  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard
        kicker="Waiting for you"
        title={`Pending forgiven amounts (${pending.length})`}
        description="Reception cannot take the payment until you approve. A declined amount must be changed first."
      >
        {pending.length === 0 ? (
          <EmptyState title="Nothing waiting" hint="New requests from reception show up here." />
        ) : (
          <div className="space-y-3">
            {pending.map((row) => (
              <QueueItem key={row.id}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-heading font-semibold text-primary">{row.patient_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Visit {row.encounter_number} · due now {money(row.amount_due ?? 0)} ETB
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800">
                      {money(row.amount)} ETB
                    </span>
                  </div>
                  <p className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
                    <span className="font-medium">Reason:</span> {row.reason}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Asked by {row.requested_by_name || "reception"} · {when(row.created_at)}
                  </p>
                  <Input
                    value={notes[row.id] ?? ""}
                    onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))}
                    placeholder="Note to reception (optional)"
                    className="h-10 rounded-xl"
                  />
                  <div className="flex gap-2">
                    <Button className={ctaButtonClass} disabled={busy === row.id} onClick={() => void decide(row, "approve")}>
                      <BadgeCheck className="size-4" /> Approve
                    </Button>
                    <Button variant="outline" disabled={busy === row.id} onClick={() => void decide(row, "decline")}>
                      <CircleX className="size-4" /> Decline
                    </Button>
                  </div>
                </div>
              </QueueItem>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard kicker="History" title="Decided" description="Approved, declined and already used forgiven amounts.">
        {decided.length === 0 ? (
          <EmptyState title="No history yet" hint="Decisions will be listed here." />
        ) : (
          <div className="space-y-3">
            {decided.map((row) => (
              <QueueItem key={row.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading font-semibold text-primary">
                      {row.patient_name} · {money(row.amount)} ETB
                    </p>
                    <p className="text-sm text-muted-foreground">{row.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      Asked by {row.requested_by_name || "—"}
                      {row.decided_by_name ? ` · decided by ${row.decided_by_name}` : ""} · {when(row.decided_at || row.created_at)}
                    </p>
                  </div>
                  <StatusPill tone={tone(row.status)}>{row.status}</StatusPill>
                </div>
              </QueueItem>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function Refunds() {
  const [visits, setVisits] = useState<Encounter[]>([]);
  const [rules, setRules] = useState<PaymentRule[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [visit, setVisit] = useState("");
  const [rule, setRule] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [v, r, f] = await Promise.all([
      api.get("/clinic/encounters/", { params: { page_size: 100 } }),
      api.get("/clinic/payment-rules/?kind=refund"),
      api.get("/clinic/payments/refund/"),
    ]);
    setVisits(results<Encounter>(v.data));
    setRules(results<PaymentRule>(r.data));
    setRefunds(results<Refund>(f.data));
  }, []);
  usePageRefresh(() => load());
  useEffect(() => {
    void load().catch(() => toast.error("Could not load refunds"));
  }, [load]);

  const paidOf = (e: Encounter) =>
    (e.payments ?? []).reduce((t, p) => t + Number(p.amount), 0) -
    (e.refunds ?? []).reduce((t, r) => t + Number(r.amount), 0);
  const selected = visits.find((v) => String(v.id) === visit);
  // The refund rule chosen at registration is offered first.
  useEffect(() => {
    const preset = visits.find((v) => String(v.id) === visit)?.refund_rule;
    setRule(preset ? String(preset) : "");
  }, [visit, visits]);
  const options = useMemo(
    () =>
      visits
        .filter((v) => paidOf(v) > 0)
        .map((v) => ({ value: String(v.id), label: `${v.patient.full_name} · ${v.number} · paid ${money(paidOf(v))} ETB` })),
    [visits],
  );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!visit) return toast.error("Choose the visit to refund");
    if (!rule && (!amount || Number(amount) <= 0)) return toast.error("Enter the refund amount");
    if (!rule && !reason.trim()) return toast.error("Give a reason for the refund");
    setSaving(true);
    try {
      const { data: made } = await api.post<Refund>("/clinic/payments/refund/", {
        encounter: Number(visit),
        ...(rule ? { rule: Number(rule), reason } : { amount, reason }),
      });
      const before = selected ? paidOf(selected) : undefined;
      toast.success("Refund recorded. It is deducted from revenue.", {
        action: {
          label: "Print receipt",
          onClick: () => printRefundReceipt(made, { mrn: selected?.patient.mrn, paidBefore: before }, printClinic()),
        },
        duration: 12000,
      });
      setVisit("");
      setRule("");
      setAmount("");
      setReason("");
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not give the refund"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard
        kicker="Manager only"
        title="Give a refund"
        description="Pick the visit, then either a refund rule or an amount with a reason. Refunds come off revenue in every report."
      >
        <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
          <Combobox value={visit} onValueChange={setVisit} options={options} placeholder="Choose a visit that has paid" className="h-11" />
          {selected ? (
            <p className="rounded-xl bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              Paid so far, less refunds: <span className="font-semibold text-primary">{money(paidOf(selected))} ETB</span>
            </p>
          ) : null}
          <Combobox
            value={rule}
            onValueChange={setRule}
            options={[{ value: "", label: "No rule, enter an amount" }, ...rules.map((r) => ({ value: String(r.id), label: `${r.name} · ${Number(r.percent)}%` }))]}
            placeholder="Refund rule (optional)"
            className="h-11"
          />
          {!rule ? (
            <Input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount to refund (ETB)" className="h-11 rounded-xl" />
          ) : null}
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={rule ? "Reason (the rule's reason is used if empty)" : "Reason for the refund"} className="rounded-xl" />
          <SubmitButton className={ctaButtonClass} loading={saving} loadingLabel="Saving…">
            <RotateCcw className="size-4" /> Give refund
          </SubmitButton>
        </form>
      </SectionCard>

      <SectionCard kicker="Ledger" title={`Refunds given (${refunds.length})`} description="Who gave each refund, when and why.">
        {refunds.length === 0 ? (
          <EmptyState title="No refunds yet" hint="Refunds you give are listed here." />
        ) : (
          <div className="space-y-3">
            {refunds.map((r) => (
              <QueueItem key={r.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading font-semibold text-primary">{r.patient_name} · {r.encounter_number}</p>
                    <p className="text-sm text-muted-foreground">{r.reason}{r.rule_name ? ` (rule: ${r.rule_name})` : ""}</p>
                    <p className="text-xs text-muted-foreground">By {r.processed_by_name || "—"} · {when(r.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700">− {money(r.amount)} ETB</span>
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => printRefundReceipt(r, { mrn: visits.find((v) => v.number === r.encounter_number)?.patient.mrn }, printClinic())}>
                      <Printer className="size-4" /> Receipt
                    </Button>
                  </div>
                </div>
              </QueueItem>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

export default function ManagerBillingPage() {
  const [tab, setTab] = useState<"approvals" | "refunds">("approvals");
  return (
    <ClinicShell
      title="Approvals & refunds"
      subtitle="Approve forgiven amounts so reception can take payment, and give refunds."
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-6">
        <TabsList className="h-11 rounded-xl">
          <TabsTrigger value="approvals" className="gap-2 px-4"><HandCoins className="size-4" /> Forgiven amounts</TabsTrigger>
          <TabsTrigger value="refunds" className="gap-2 px-4"><RotateCcw className="size-4" /> Refunds</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "approvals" ? <Approvals /> : <Refunds />}
    </ClinicShell>
  );
}
